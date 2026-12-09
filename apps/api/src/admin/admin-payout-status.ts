export type AdminPayoutBucket =
  | 'scheduled'
  | 'overdue'
  | 'held'
  | 'no_account'
  | 'sent'
  | 'in_bank'
  | 'failed'
  | 'flagged'
  | 'amount_mismatch';

const BUCKETS = new Set<AdminPayoutBucket>([
  'scheduled',
  'overdue',
  'held',
  'no_account',
  'sent',
  'in_bank',
  'failed',
  'flagged',
  'amount_mismatch',
]);

export function normalizeAdminPayoutStatus(raw?: string | null): AdminPayoutBucket | null {
  const status = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!status) return null;
  if (status === 'overdue_or_held') return null; // multi-bucket — use parseAdminPayoutStatusFilter
  if (status === 'overdue_not_sent') return 'overdue';
  if (status === 'held_payouts_paused') return 'held';
  if (status === 'no_payout_account') return 'no_account';
  return BUCKETS.has(status as AdminPayoutBucket) ? (status as AdminPayoutBucket) : null;
}

/** Single bucket or Overview’s overdue+held combo. */
export function parseAdminPayoutStatusFilter(
  raw?: string | null,
): { buckets: AdminPayoutBucket[] } | null {
  const status = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!status) return null;
  if (status === 'overdue_or_held') return { buckets: ['overdue', 'held'] };
  if (status === 'failed_or_flagged') {
    return { buckets: ['failed', 'flagged', 'amount_mismatch'] };
  }
  const one = normalizeAdminPayoutStatus(raw);
  return one ? { buckets: [one] } : null;
}

function present(value: unknown): boolean {
  if (value == null || value === '' || value === false) return false;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  if (typeof value === 'string') {
    const t = value.trim();
    if (!t) return false;
    if (/^\d+$/.test(t)) return Number(t) > 0;
    return true;
  }
  return true;
}

function toMs(value: unknown): number | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isFinite(t) && t > 0 ? t : null;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string') {
    const t = value.trim();
    if (/^\d+$/.test(t)) {
      const n = Number(t);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    const parsed = Date.parse(t);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export function adminPayoutStatusLabel(bucket: AdminPayoutBucket): string {
  switch (bucket) {
    case 'overdue':
      return 'Overdue — not sent';
    case 'held':
      return 'Held — payouts paused';
    case 'no_account':
      return 'No payout account';
    case 'in_bank':
      return 'In bank';
    case 'flagged':
      return 'Flagged';
    case 'failed':
      return 'Failed';
    case 'amount_mismatch':
      return 'Amount mismatch';
    case 'sent':
      return 'Sent';
    case 'scheduled':
      return 'Scheduled';
    default:
      return bucket;
  }
}

/**
 * One status function for Overview attention + Payouts tab.
 *
 * Sent = Stripe transfer exists, money not yet in the host's bank.
 * In bank = transfer reached the bank (`bankArrived` or status `in_bank`).
 * Lifecycle `paid` only means the Connect transfer succeeded — that is Sent, not In bank.
 * Failed = Stripe/status failure.
 * Overdue = scheduled/pending past its send time with no Stripe failure.
 * Held = host Connect payouts paused / requirements past due (and no transfer).
 * No payout account = host has no Connect account (and no transfer).
 */
export function classifyAdminPayout(input: {
  status?: string | null;
  transferId?: string | null;
  supportFlaggedAt?: unknown;
  nextRetryAt?: unknown;
  scheduledAt?: unknown;
  pendingSince?: unknown;
  stripeFailure?: string | null;
  payoutsPaused?: boolean;
  noPayoutAccount?: boolean;
  /** True when a Connect payout.paid (bank) covers this transfer. */
  bankArrived?: boolean;
  nowMs?: number;
}): AdminPayoutBucket {
  const now = input.nowMs ?? Date.now();
  const status = String(input.status ?? '').trim().toLowerCase();
  const transfer = (input.transferId || '').trim();
  const stripeFailure = (input.stripeFailure || '').trim();

  if (status === 'support' || status === 'flagged' || present(input.supportFlaggedAt)) {
    return 'flagged';
  }
  if (status === 'failed' || stripeFailure) return 'failed';

  // Sent / In bank only when a Stripe transfer id is present (status alone is not enough).
  // Each row is exactly one of these — never both filters.
  if (transfer && (input.bankArrived === true || status === 'in_bank')) return 'in_bank';
  if (transfer) return 'sent';

  if (input.noPayoutAccount) return 'no_account';
  if (input.payoutsPaused) return 'held';

  const dueAt =
    toMs(input.nextRetryAt) || toMs(input.scheduledAt) || toMs(input.pendingSince);
  if (dueAt != null && dueAt < now) return 'overdue';

  return 'scheduled';
}

/** True when Overview "failed or flagged" should count this row. */
export function isAdminPayoutAttention(bucket: AdminPayoutBucket): boolean {
  return bucket === 'failed' || bucket === 'flagged' || bucket === 'amount_mismatch';
}

/** True when Overview "Payouts overdue or held" should count this row. */
export function isAdminPayoutOverdueOrHeld(bucket: AdminPayoutBucket): boolean {
  return bucket === 'overdue' || bucket === 'held';
}

/**
 * Cancelled / declined / no-show trips with nothing owed must not appear
 * on the Payouts tab (e.g. RYR-C0D3, RYR-1E70).
 */
export function bookingAppearsOnPayoutsTab(input: {
  bookingStatus?: string | null;
  hostPayoutStatus?: string | null;
  transferId?: string | null;
  amountCents?: number;
  supportFlaggedAt?: unknown;
  nextRetryAt?: unknown;
}): boolean {
  const bookingStatus = String(input.bookingStatus ?? '').trim().toLowerCase();
  const closed = bookingStatus === 'cancelled' || bookingStatus === 'declined' || bookingStatus === 'no_show';
  if (!closed) return true;
  const payoutStatus = String(input.hostPayoutStatus ?? '').trim().toLowerCase();
  if (['paid', 'pending', 'support', 'failed', 'sent'].includes(payoutStatus)) return true;
  if ((input.transferId || '').trim()) return true;
  if (present(input.supportFlaggedAt) || present(input.nextRetryAt)) return true;
  if ((Number(input.amountCents) || 0) > 0 && payoutStatus) return true;
  return false;
}
