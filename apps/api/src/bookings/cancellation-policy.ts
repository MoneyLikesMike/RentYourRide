import { lateCancellationKeep } from './host-earnings';

const HOUR_MS = 60 * 60 * 1000;
/** A guest cancels free when pickup is more than this many hours away (and the trip hasn't started). */
export const FREE_CANCEL_LEAD_HOURS = 24;
const DAY_MS = FREE_CANCEL_LEAD_HOURS * HOUR_MS;

const PENDING_STATUSES = new Set([
  'pending_host',
  'awaiting_verification',
  'awaiting_license',
  'awaiting_payment',
  'draft',
]);

export const DURING_TRIP_STATUSES = new Set([
  'active',
  'checkout_pending',
  'extended',
  'extension_pending',
  'extension_declined',
]);

export type CancelOutcomeKind = 'free' | 'late' | 'during_trip' | 'host_full';

/** Credit comes back for free / late / host / pending cancels — not during the trip or a no-show. */
export function shouldRefundTravelCredit(
  kind: CancelOutcomeKind | 'no_show' | null | undefined,
): boolean {
  if (!kind || kind === 'during_trip' || kind === 'no_show') return false;
  return kind === 'free' || kind === 'late' || kind === 'host_full';
}

/** Host may not cancel after the trip is underway or after their payout transfer. */
export function hostCannotCancelTrip(
  status: string,
  hostTransferId?: string | null,
): boolean {
  if (hostTransferId && String(hostTransferId).trim()) return true;
  return DURING_TRIP_STATUSES.has(status);
}

/** Why a `free` cancel is free, so emails never have to read the wording of `reason`. */
export type FreeCancelBasis = 'pending_request' | 'lead_time' | 'booking_grace';

export type CancelRefundPreview = {
  kind: CancelOutcomeKind;
  reason: string;
  /** Set when `kind` is `free`. */
  freeBasis?: FreeCancelBasis;
  /** Amount refunded to the guest's card (cents). */
  refundCents: number;
  /** Amount kept from the guest (cents). 0 when free/host. */
  keptGuestCents: number;
  /** Host transfer cents when late. */
  hostCents: number;
  keptBaseCents: number;
  feeCents: number;
  deliveryCents: number;
  /** Travel credit returned in full (dollars). */
  creditRefundDollars: number;
  days: number;
};

function moneyCents(pricing: Record<string, unknown>): number {
  const dollars = Number(
    pricing.grandTotal ??
      pricing.total ??
      pricing.guestTotal ??
      0,
  );
  if (!Number.isFinite(dollars) || dollars <= 0) return 0;
  return Math.round(dollars * 100);
}

function creditDollars(pricing: Record<string, unknown>): number {
  const n = Number(pricing.travelCreditApplied || 0);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
}

/**
 * Guest/host cancel refund preview. Pure — no Stripe.
 * `chargedCents` caps how much can be kept (never more than was charged/authorized).
 */
export function previewCancelRefund(opts: {
  status: string;
  cancelledBy: 'guest' | 'host';
  nowMs: number;
  startMs: number;
  createdAtMs: number;
  pricing: Record<string, unknown>;
  daySpan?: number;
  /** Stripe PI amount (authorized or captured). Defaults to pricing grand total. */
  chargedCents?: number;
}): CancelRefundPreview {
  const pricing = opts.pricing || {};
  const creditRefundDollars = creditDollars(pricing);
  const chargedCents =
    opts.chargedCents != null && opts.chargedCents > 0
      ? Math.round(opts.chargedCents)
      : moneyCents(pricing);

  if (opts.cancelledBy === 'host') {
    return {
      kind: 'host_full',
      reason: 'Host cancelled — full refund.',
      refundCents: chargedCents,
      keptGuestCents: 0,
      hostCents: 0,
      keptBaseCents: 0,
      feeCents: 0,
      deliveryCents: 0,
      creditRefundDollars,
      days: 0,
    };
  }

  if (PENDING_STATUSES.has(opts.status)) {
    return {
      kind: 'free',
      freeBasis: 'pending_request',
      reason: 'Pending request — cancelling is free.',
      refundCents: chargedCents,
      keptGuestCents: 0,
      hostCents: 0,
      keptBaseCents: 0,
      feeCents: 0,
      deliveryCents: 0,
      creditRefundDollars,
      days: 0,
    };
  }

  if (DURING_TRIP_STATUSES.has(opts.status)) {
    return {
      kind: 'during_trip',
      reason: 'During the trip — no refund.',
      refundCents: 0,
      keptGuestCents: chargedCents,
      hostCents: 0,
      keptBaseCents: 0,
      feeCents: 0,
      deliveryCents: 0,
      creditRefundDollars: 0,
      days: 0,
    };
  }

  const start = Number(opts.startMs);
  const created = Number(opts.createdAtMs);
  const now = Number(opts.nowMs);
  const freeByLeadTime =
    Number.isFinite(start) && start > 0 && now <= start - DAY_MS;
  const freeByGrace =
    Number.isFinite(start) &&
    Number.isFinite(created) &&
    start - created <= DAY_MS &&
    now - created <= HOUR_MS;

  if (freeByLeadTime || freeByGrace) {
    return {
      kind: 'free',
      freeBasis: freeByGrace ? 'booking_grace' : 'lead_time',
      reason: freeByGrace
        ? 'Within 1 hour of booking a trip that starts within 24 hours — free.'
        : 'More than 24 hours before pickup — free.',
      refundCents: chargedCents,
      keptGuestCents: 0,
      hostCents: 0,
      keptBaseCents: 0,
      feeCents: 0,
      deliveryCents: 0,
      creditRefundDollars,
      days: 0,
    };
  }

  const keep = lateCancellationKeep(pricing, opts.daySpan || 0);
  const keptGuestCents = Math.min(keep.guestCents, chargedCents);
  // Scale host share if we had to cap the keep.
  const scale =
    keep.guestCents > 0 ? Math.min(1, keptGuestCents / keep.guestCents) : 0;
  const hostCents = Math.max(0, Math.round(keep.hostCents * scale));
  const refundCents = Math.max(0, chargedCents - keptGuestCents);

  return {
    kind: 'late',
    reason:
      keep.days >= 2
        ? 'Less than 24 hours before pickup — one day kept (plus half delivery).'
        : 'Less than 24 hours before pickup — half the trip kept (plus half delivery).',
    refundCents,
    keptGuestCents,
    hostCents,
    keptBaseCents: Math.round(keep.keptBaseCents * scale),
    feeCents: Math.round(keep.feeCents * scale),
    deliveryCents: Math.round(keep.deliveryCents * scale),
    creditRefundDollars,
    days: keep.days,
  };
}
