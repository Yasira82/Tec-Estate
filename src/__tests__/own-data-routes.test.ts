import { ownDataRoutes } from './helpers/own-data';

const PRO = { data: { subscription: { plan: 'PRO', isActive: true, isExpired: false, status: 'ACTIVE', current_period_end: '2099-01-01T00:00:00Z' } } };
ownDataRoutes([
  { name: 'GET estate/portfolio', load: async () => (await import('@/app/api/bff/estate/portfolio/route')).GET, publicHalf: true },
  { name: 'GET estate/insights', load: async () => (await import('@/app/api/bff/estate/insights/route')).GET },
  { name: 'POST estate/property', method: 'POST', body: { payment_id: 'p1' }, load: async () => (await import('@/app/api/bff/estate/property/route')).POST },
], (url) => (url.includes('/subscriptions/') ? PRO : { data: [] }));
