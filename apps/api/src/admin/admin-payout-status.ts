export type AdminPayoutBucket = 'scheduled' | 'sent' | 'in_bank' | 'failed' | 'flagged';

const BUCKETS = new Set<AdminPayoutBucket>(['scheduled', 'sent', 'in_bank', 'failed', 'flagged']);

export function normalizeAdminPayoutStatus(raw?: string | null): AdminPayoutBucket | null {
  const status = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!status) return null;
  return BUCKETS.has(status as AdminPayoutBucket) ? (status as AdminPayoutBucket) : null;
}

function present(value: unknown): boolean {
  if (value == null || value === '' || value === false) return false;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  return true;
}

/** Map stored host-payout fields onto the admin payout tabs. */
export function classifyAdminPayout(input: {
  status?: string | null;
  transferId?: string | null;
  supportFlaggedAt?: unknown;
  nextRetryAt?: unknown;
}): AdminPayoutBucket {
  const status = String(input.status ?? '').trim().toLowerCase();
  if (status === 'support' || status === 'flagged' || present(input.supportFlaggedAt)) {
    return 'flagged';
  }
  if (status === 'failed' || present(input.nextRetryAt)) return 'failed';
  if (status === 'paid' || status === 'in_bank') return 'in_bank';
  if ((input.transferId || '').trim() || status === 'sent') return 'sent';
  return 'scheduled';
}
