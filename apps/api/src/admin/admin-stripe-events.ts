/** Plain labels + feed collapsing for admin Stripe events. */

export function plainStripeEventLabel(
  type: string,
  status?: string | null,
  payload?: Record<string, unknown> | null,
): string {
  const t = String(type || '');
  if (t === 'transfer.created' || t === 'transfer.updated') return 'Transfer sent';
  if (t === 'transfer.reversed') return 'Transfer reversed';
  if (t === 'payout.created') return 'Bank payout created';
  if (t === 'payout.paid') return 'Bank payout paid';
  if (t === 'payout.failed') return 'Bank payout failed';
  if (t === 'payout.canceled') return 'Bank payout canceled';
  if (t === 'payout.updated') {
    const st = String(status || payload?.status || '').toLowerCase();
    if (st === 'paid') return 'Bank payout paid';
    if (st === 'failed') return 'Bank payout failed';
    if (st === 'canceled' || st === 'cancelled') return 'Bank payout canceled';
    return 'Bank payout updated';
  }
  if (t === 'account.updated') {
    const pastDue = Array.isArray(payload?.pastDue) ? payload!.pastDue : [];
    if (pastDue.length) return 'Account needs info: past due';
    if (payload?.disabledReason) return 'Account restricted';
    if (payload?.payoutsEnabled === true) return 'Account payouts enabled';
    return 'Account updated';
  }
  return t.replace(/[._]/g, ' ');
}

/** Drop payout.updated when it only repeats a payout.paid for the same payout id. */
export function collapseStripeEvents<
  T extends {
    type: string;
    status?: string | null;
    createdAt?: Date | string | null;
    payload?: unknown;
  },
>(rows: T[]): T[] {
  const paidKeys = new Set<string>();
  for (const row of rows) {
    if (row.type !== 'payout.paid') continue;
    const payload = (row.payload ?? null) as { payoutId?: string } | null;
    const key = payload?.payoutId || `${row.createdAt}|${row.status || ''}`;
    paidKeys.add(key);
  }
  return rows.filter((row) => {
    if (row.type !== 'payout.updated') return true;
    const payload = (row.payload ?? null) as { payoutId?: string; status?: string } | null;
    const st = String(row.status || payload?.status || '').toLowerCase();
    if (st !== 'paid') return true;
    const key = payload?.payoutId || `${row.createdAt}|${row.status || ''}`;
    return !paidKeys.has(key);
  });
}
