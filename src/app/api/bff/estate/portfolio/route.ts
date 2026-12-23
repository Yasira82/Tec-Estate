import { NextRequest, NextResponse } from 'next/server';
import {
  PILLARS, isPropertyAsset, mapAssetToProperty, type AssetRecord,
} from '@/lib/estate/portfolio';
import { gatewayFetch } from '@/lib/gateway-fetch';
import { gatewayCredentials, verifiedSession } from '@/lib/auth/verified-session';

// GET /api/bff/estate/portfolio — the user's property portfolio (C-114 → Deployment Status → Property records).
// Estate does NOT own property records — tec-asset-service does. This BFF reads
// the caller's OWN assets from the asset-service (server-side, identity from the
// signed session — never the body, P6), keeps the property-kind ones, and maps
// them into the Estate view. Estate presents; it never mutates asset truth here.
//
// Real data end-to-end (C-135 §4): the lifecycle PILLARS are Estate's definitional
// model (shown always); the portfolio is the user's OWN data. With no session, no
// gateway, or an upstream error the source is 'unavailable' with an empty portfolio
// (honest state) — never a fabricated sample. A live read (even empty — a real user
// with no properties yet) returns source:'live'.
const GW = process.env.API_GATEWAY_URL ?? '';

const unavailable = () =>
  NextResponse.json(
    { source: 'unavailable', readOnly: true, pillars: PILLARS, portfolio: [], count: 0 },
    { headers: { 'Cache-Control': 'no-store' } },
  );

export async function GET(req: NextRequest) {
  const who = await verifiedSession(req.cookies);
  // No gateway or no session → honest unavailable (no fabricated portfolio).
  if (!GW || !who) return unavailable();

  try {
    const res = await gatewayFetch(`${GW}/api/assets/user/${encodeURIComponent(who.id)}`, {
      headers: {
        'Content-Type':  'application/json',
        'x-request-id':  crypto.randomUUID(),
        ...gatewayCredentials(who),
      },
      cache: 'no-store',
    });
    if (!res.ok) return unavailable();
    const body = await res.json().catch(() => ({}));
    const assets: AssetRecord[] = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
    const portfolio = assets.filter(isPropertyAsset).map(mapAssetToProperty);
    // A real user with no properties yet is a live, honest empty portfolio.
    return NextResponse.json(
      { source: 'live', readOnly: true, pillars: PILLARS, portfolio, count: portfolio.length },
      { headers: { 'Cache-Control': 'private, max-age=30' } },
    );
  } catch {
    return unavailable();   // upstream error → honest empty, never a fabricated portfolio
  }
}
