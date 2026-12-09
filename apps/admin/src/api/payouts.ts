import { apiFetch } from './http';
import type {
  AdminPayoutAccount,
  AdminPayoutRow,
  AdminStripeEvent,
  Paginated,
  PayoutAccountFilter,
  PayoutListQuery,
} from './types';
import { isProductionApi } from '../utils/env';

function toSearchParams(q: PayoutListQuery): string {
  const p = new URLSearchParams();
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  if (q.status) p.set('status', q.status);
  return p.toString();
}

export async function fetchPayoutAccounts(
  filter?: PayoutAccountFilter | '',
): Promise<{ data: AdminPayoutAccount[] }> {
  const p = new URLSearchParams();
  if (filter) p.set('filter', filter);
  const qs = p.toString();
  return apiFetch<{ data: AdminPayoutAccount[] }>(
    `v1/admin/payouts/accounts${qs ? `?${qs}` : ''}`,
    { method: 'GET' },
  );
}

export async function fetchPayouts(
  q: PayoutListQuery,
): Promise<Paginated<AdminPayoutRow>> {
  return apiFetch<Paginated<AdminPayoutRow>>(`v1/admin/payouts?${toSearchParams(q)}`, {
    method: 'GET',
  });
}

export async function fetchStripeEvents(
  take = 30,
): Promise<{ data: AdminStripeEvent[] }> {
  return apiFetch<{ data: AdminStripeEvent[] }>(
    `v1/admin/payouts/events?take=${take}`,
    { method: 'GET' },
  );
}

export async function createPayoutLink(userId: string): Promise<{ url: string }> {
  return apiFetch<{ url: string }>(`v1/admin/payouts/accounts/${userId}/payout-link`, {
    method: 'POST',
    json: {},
  });
}

/** Test-mode dashboard on bedev; live dashboard only when the API origin is production. */
export function stripeConnectAccountUrl(accountId: string): string {
  const mode = isProductionApi() ? '' : '/test';
  return `https://dashboard.stripe.com${mode}/connect/accounts/${encodeURIComponent(accountId)}`;
}
