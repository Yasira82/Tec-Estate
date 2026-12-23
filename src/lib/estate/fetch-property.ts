// Server-only — fetch ONE live property (by slug) from tec-asset-service for the
// property detail page. Estate never owns the record; it reads + presents it
// (C-114 → Deployment Status → Property records). Ownership isolation (P6): a
// property is returned ONLY to its owner — identity comes from the signed session,
// never the URL. Any miss (no session,
// not a property, not the caller's, gateway error) fails closed → null → 404.
import { cookies } from 'next/headers';
import { isPropertyAsset, mapAssetToProperty, type AssetRecord, type Property } from './portfolio';
import { gatewayFetch } from '@/lib/gateway-fetch';
import { gatewayCredentials, verifiedSession } from '@/lib/auth/verified-session';

const GW = process.env.API_GATEWAY_URL ?? '';

export async function fetchLiveProperty(slug: string): Promise<Property | null> {
  if (!GW || !slug) return null;

  const who = await verifiedSession(await cookies());
  if (!who) return null; // no session → fail closed

  try {
    const res = await gatewayFetch(`${GW}/api/assets/${encodeURIComponent(slug)}`, {
      headers: {
        'Content-Type':  'application/json',
        'x-request-id':  crypto.randomUUID(),
        ...gatewayCredentials(who),
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const body  = await res.json().catch(() => ({}));
    const asset = (body?.data ?? body) as AssetRecord | null;
    if (!asset) return null;

    // P6 isolation: only the owner may view it; and it must be a property.
    if (asset.ownerId !== who.id) return null;
    if (!isPropertyAsset(asset)) return null;

    return mapAssetToProperty(asset);
  } catch {
    return null;
  }
}
