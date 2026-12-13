export const PAYOUT_RETRY_MS = 24 * 60 * 60 * 1000;
export const PAYOUT_SUPPORT_AFTER_MS = 7 * PAYOUT_RETRY_MS;

/** `held`: waiting for the guest to return the ride or the booked end time (nothing is wrong). */
export type PayoutStatus = 'paid' | 'pending' | 'support' | 'held';

export type PayoutState = {
  payoutStatus: PayoutStatus | null;
  payoutPendingSince: number | null;
  nextPayoutRetryAt: number | null;
  supportFlaggedAt: number | null;
  transferId: string | null;
};

export type PayoutAttempt = PayoutState & { flaggedSupport: boolean };

/** Keep the guest charge. A failed Connect transfer stays pending and is retried daily. */
export function applyPayoutAttempt(
  previous: Partial<PayoutState> | null | undefined,
  now: number,
  transferId: string | null,
): PayoutAttempt {
  if (transferId) {
    return {
      payoutStatus: 'paid',
      payoutPendingSince: previous?.payoutPendingSince ?? null,
      nextPayoutRetryAt: null,
      supportFlaggedAt: previous?.supportFlaggedAt ?? null,
      transferId,
      flaggedSupport: false,
    };
  }
  const since = Number(previous?.payoutPendingSince) || now;
  const overdue = now - since >= PAYOUT_SUPPORT_AFTER_MS;
  const alreadyFlagged = Number(previous?.supportFlaggedAt) > 0;
  return {
    payoutStatus: overdue ? 'support' : 'pending',
    payoutPendingSince: since,
    nextPayoutRetryAt: now + PAYOUT_RETRY_MS,
    supportFlaggedAt: overdue ? (Number(previous?.supportFlaggedAt) || now) : null,
    transferId: null,
    flaggedSupport: overdue && !alreadyFlagged,
  };
}

export function payoutRetryDue(state: Partial<PayoutState> | null | undefined, now: number): boolean {
  if (!state?.payoutStatus || state.payoutStatus === 'paid') return false;
  if (state.transferId) return false;
  if (state.payoutStatus === 'held') return true; // re-checked every pass until the hold lifts
  if (state.payoutStatus !== 'pending' && state.payoutStatus !== 'support') return false;
  const next = Number(state.nextPayoutRetryAt);
  return !Number.isFinite(next) || next <= 0 || next <= now;
}
