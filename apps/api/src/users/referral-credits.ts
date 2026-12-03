export const REFERRAL_SIGNUP_BONUS_DOLLARS = 25;
export const REFERRAL_FRIEND_TRIP_BONUS_DOLLARS = 25;
/** Post-signup apply-code window for accounts with no bookings yet. */
export const REFERRAL_APPLY_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export const CREDIT_REASON = {
  REFERRAL_SIGNUP: 'referral_signup',
  REFERRAL_FRIEND_TRIP: 'referral_friend_trip_completed',
  CHECKOUT_APPLIED: 'checkout_applied',
  CHECKOUT_REFUND: 'checkout_refund',
} as const;

export type CreditReason = (typeof CREDIT_REASON)[keyof typeof CREDIT_REASON];

export function normalizeReferralCode(code: string): string {
  return code.trim().toUpperCase();
}

export function parseCreditsBalance(balance: string | number | null | undefined): number {
  const n = Number(balance ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function roundMoney(dollars: number): number {
  return Math.round(dollars * 100) / 100;
}

export type ApplyReferralEligibility = {
  applicantId: string;
  referrerId: string | null;
  alreadyReferred: boolean;
  nowMs: number;
  accountCreatedMs: number;
  hasAnyBooking: boolean;
};

export function evaluateApplyReferral(
  input: ApplyReferralEligibility,
): { ok: true } | { ok: false; message: string } {
  if (!input.referrerId) {
    return { ok: false, message: 'Invalid referral code' };
  }
  if (input.referrerId === input.applicantId) {
    return { ok: false, message: 'Invalid referral code' };
  }
  if (input.alreadyReferred) {
    return { ok: false, message: 'A referral code was already applied to this account' };
  }
  if (input.hasAnyBooking) {
    return { ok: false, message: 'Referral codes can only be used before your first trip' };
  }
  if (input.nowMs - input.accountCreatedMs > REFERRAL_APPLY_WINDOW_MS) {
    return { ok: false, message: 'Referral code is no longer valid for this account' };
  }
  return { ok: true };
}

/** Trip rental subtotal only (excludes platform trip fee / deposit / after-trip). */
export function tripSubtotalForCredit(pricing: Record<string, unknown>): number {
  const subtotal = Number(pricing.subtotal ?? 0);
  if (Number.isFinite(subtotal) && subtotal > 0) return roundMoney(subtotal);
  const discounted = Number(pricing.discountedTripSubtotal ?? 0);
  const extras =
    Number(pricing.unlimitedKmFee ?? 0) +
    Number(pricing.prepaidFuelFee ?? 0) +
    Number(pricing.prepaidCleanFee ?? 0) +
    Number(pricing.selectedDeliveryFee ?? 0);
  return roundMoney(Math.max(0, discounted + extras));
}

export function computeTravelCreditApplication(opts: {
  creditsBalance: number;
  pricing: Record<string, unknown>;
  useTravelCredit?: boolean;
  creditsToApply?: number;
}): {
  applied: number;
  pricingPatch: Record<string, unknown>;
} {
  const tripFee = Number(opts.pricing.tripFee ?? 0);
  const subtotal = tripSubtotalForCredit(opts.pricing);
  const wantsCredit =
    opts.useTravelCredit === true || (opts.creditsToApply != null && opts.creditsToApply > 0);
  if (!wantsCredit || subtotal <= 0 || opts.creditsBalance <= 0) {
    return { applied: 0, pricingPatch: {} };
  }
  const requested =
    opts.creditsToApply != null && opts.creditsToApply > 0
      ? Math.min(opts.creditsToApply, opts.creditsBalance, subtotal)
      : Math.min(opts.creditsBalance, subtotal);
  const applied = roundMoney(Math.max(0, requested));
  if (applied <= 0) {
    return { applied: 0, pricingPatch: {} };
  }
  const grandTotal = roundMoney(Math.max(0, subtotal - applied + tripFee));
  return {
    applied,
    pricingPatch: {
      travelCreditApplied: applied,
      grandTotal,
    },
  };
}

export function firstTripCompletedReferrerAward(opts: {
  guestCompletedTripCount: number;
  guestReferredByUserId: string | null;
  existingReferrerAwardForFriend: boolean;
}): { awardReferrer: boolean; referrerId: string | null; amount: number } {
  if (!opts.guestReferredByUserId) {
    return { awardReferrer: false, referrerId: null, amount: 0 };
  }
  if (opts.guestCompletedTripCount !== 1) {
    return { awardReferrer: false, referrerId: opts.guestReferredByUserId, amount: 0 };
  }
  if (opts.existingReferrerAwardForFriend) {
    return { awardReferrer: false, referrerId: opts.guestReferredByUserId, amount: 0 };
  }
  return {
    awardReferrer: true,
    referrerId: opts.guestReferredByUserId,
    amount: REFERRAL_FRIEND_TRIP_BONUS_DOLLARS,
  };
}