import { NextRequest, NextResponse } from 'next/server';
import { isPropertyAsset, mapAssetToProperty, type AssetRecord } from '@/lib/estate/portfolio';
import { computePortfolioInsights, resolveProStatus } from '@/lib/estate/insights';
import { gatewayFetch } from '@/lib/gateway-fetch';
import { gatewayCredentials, verifiedSession } from '@/lib/auth/verified-session';

// GET /api/bff/estate/insights — Estate Pro "Portfolio Insights" (C-114). An aggregate of
// the caller's OWN properties (read from asset-service — Estate never owns the record).
// Identity is the signed session token server-side — NEVER the body (P6). The
// aggregate is gated behind the caller's LIVE subscription (P5 — Estate never stores
// billing); a non-Pro gets `{ pro: false }` for a teaser. COUNTS + lifecycle status only,
// never a summed valuation (C-114 §5 — valuation is indicative, owned by Analytics).
const GW = process.env.API_GATEWAY_URL ?? '';

export async function GET(req: NextRequest) {
  const who = await verifiedSession(req.cookies);
  if (!GW || !who) return NextResponse.json({ pro: false, insights: null }, { status: 401 });

  const isPro = await resolveProStatus(who.token);
  if (!isPro) return NextResponse.json({ pro: false, insights: null }, { headers: { 'Cache-Control': 'private, max-age=15' } });

  try {
    const res = await gatewayFetch(`${GW}/api/assets/user/${encodeURIComponent(who.id)}`, {
      headers: {
        'Content-Type':  'application/json',
        'x-request-id':  crypto.randomUUID(),
        ...gatewayCredentials(who),
      },
      cache: 'no-store',
    });
    if (!res.ok) return NextResponse.json({ pro: true, insights: null });
    const body = await res.json().catch(() => ({}));
    const assets: AssetRecord[] = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
    const properties = assets.filter(isPropertyAsset).map(mapAssetToProperty);
    return NextResponse.json(
      { pro: true, insights: computePortfolioInsights(properties) },
      { headers: { 'Cache-Control': 'private, max-age=30' } },
    );
  } catch {
    return NextResponse.json({ pro: true, insights: null });   // honest — never fabricated
  }
}
