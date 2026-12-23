import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { gatewayFetch } from '@/lib/gateway-fetch';
import { gatewayCredentials, verifiedSession } from '@/lib/auth/verified-session';

// POST /api/bff/estate/property — the follow-up after the listing fee is paid.
//
// It no longer creates the property. The property travelled inside the payment
// (`estate-property:<base64>` as its product id), and tec-asset-service records it from
// the payment's own `payment.completed.v1` — the one creation path, whether or not this
// call ever arrives. This route asks asset-service to CLAIM the payment for the session
// user:
//   200  registered (now, or already)
//   202  paid, not confirmed yet — it will appear in the portfolio shortly
//   403  the payment is someone else's
//   409  the payment was for something else, or refused (e.g. underpaid)
// Identity comes from the session, never the body (P6). CSRF is enforced in middleware.
const GW = process.env.API_GATEWAY_URL ?? '';

const ClaimSchema = z.object({
  // Our payment id (Mode 2) or the one the Hub returned (Mode 1) — asset-service
  // resolves either; the receipt, not this id, is the proof.
  payment_id: z.string().min(1).max(100),
});

export async function POST(req: NextRequest) {
  if (!GW) return NextResponse.json({ error: 'Service unavailable' }, { status: 503 });
  const who = await verifiedSession(req.cookies);
  if (!who) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = ClaimSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const res = await gatewayFetch(
      `${GW}/api/assets/purchases/${encodeURIComponent(parsed.data.payment_id)}/claim`,
      {
        method:  'POST',
        cache:   'no-store',
        headers: {
          'Content-Type': 'application/json',
          'x-request-id': crypto.randomUUID(),
          ...gatewayCredentials(who),
        },
        body: JSON.stringify({ userId: who.id }),
      },
    );
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch {
    // Not lost: asset-service records the property from the payment's event.
    return NextResponse.json({ status: 'pending' }, { status: 202 });
  }
}
