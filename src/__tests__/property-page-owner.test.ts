import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gateway, KEY, nameCookie, SECRET, tokenFor } from './helpers/signed-in';
import { ACCESS_COOKIE } from '@/lib/session-refresh';

const cookies: Record<string, string> = {};
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (n: string) => (n in cookies ? { name: n, value: cookies[n]! } : undefined) }) }));

const visit = async (token: string | undefined, name: string) => {
  for (const k of Object.keys(cookies)) delete cookies[k];
  if (token) cookies[ACCESS_COOKIE] = token;
  cookies.tec_user = nameCookie(name);
};
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('API_GATEWAY_URL', 'https://gateway.example');
  vi.stubEnv('INTERNAL_SECRET', KEY);
  vi.stubEnv('JWT_SECRET', SECRET);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const property = async () => {
  const g = gateway(() => ({ data: { id: 'a', slug: 's', ownerId: 'id-alice', category: 'REAL_ESTATE', status: 'ACTIVE', metadata: { kind: 'property', name: 'Villa' } } }), []);
  vi.stubGlobal('fetch', g.fetch);
  return (await import('@/lib/estate/fetch-property')).fetchLiveProperty('s');
};

it('a property opens for the person in the session who owns it', async () => {
  await visit(await tokenFor('alice'), 'alice');
  expect(await property()).not.toBeNull();
});

it('the name cookie opens nobody\'s property', async () => {
  await visit(undefined, 'alice');
  expect(await property()).toBeNull();
  await visit(await tokenFor('mallory'), 'alice');
  expect(await property()).toBeNull();
});
