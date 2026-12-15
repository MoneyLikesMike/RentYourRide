/**
 * Host earnings rule (Michael, Oct 11 2026):
 *   host = dailyRateTotal × (1 − SERVICE_FEE_RATE) + extras + delivery
 * RYR keeps SERVICE_FEE_RATE of the daily-rate total only. The guest trip fee
 * (pricing.tripFee) stays with RYR and is never part of the base. Taxes are
 * never part of host earnings.
 *
 * Web (apps/web/src/utils/hostBookingEarnings.ts) and mobile (utils/hostBookingEarnings.js)
 * prefer the values saved on pricing and fall back to this same rule.
 */

export type ServiceFeeBase = 'discounted' | 'undiscounted';

/** Share of the daily-rate total RYR keeps when a host has no override. */
export const SERVICE_FEE_RATE = 0.25;

/**
 * Resolve the platform fee rate for a host account value.
 * Null/undefined/invalid → default 25%. Valid range is (0, 1).
 */
export function resolveServiceFeeRate(hostRate?: number | string | null): number {
  if (hostRate == null || hostRate === '') return SERVICE_FEE_RATE;
  const n = Number(hostRate);
  if (!Number.isFinite(n) || n <= 0 || n >= 1) return SERVICE_FEE_RATE;
  return n;
}

/** Daily-rate total after weekly/monthly discounts (Michael, Oct 11 2026). */
export const SERVICE_FEE_BASE: ServiceFeeBase = 'discounted';

export interface HostEarningsOptions {
  rate?: number;
  base?: ServiceFeeBase;
}

export interface HostEarnings {
  dailyRateTotalCents: number;
  serviceFeeCents: number;
  extrasTotalCents: number;
  deliveryFeeCents: number;
  /** Late extension fee, kept by the host in full. */
  lateExtensionFeeCents: number;
  hostNetCents: number;
  serviceFeeRate: number;
  serviceFeeBase: ServiceFeeBase;
}

type PricingLike = Record<string, unknown> | null | undefined;

function toCents(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function hasNumber(p: Record<string, unknown>, key: string): boolean {
  return p[key] != null && p[key] !== '' && Number.isFinite(Number(p[key]));
}

export function computeHostEarnings(
  pricing: PricingLike,
  opts: HostEarningsOptions = {},
): HostEarnings {
  const p = (pricing ?? {}) as Record<string, unknown>;
  const rate = opts.rate ?? SERVICE_FEE_RATE;
  const base = opts.base ?? SERVICE_FEE_BASE;

  const discountedCents = Math.max(0, toCents(p.discountedTripSubtotal));
  const undiscountedCents = hasNumber(p, 'baseTripSubtotal')
    ? Math.max(0, toCents(p.baseTripSubtotal))
    : discountedCents;
  const dailyRateTotalCents = base === 'undiscounted' ? undiscountedCents : discountedCents;

  const deliveryFeeCents = Math.max(0, toCents(p.selectedDeliveryFee));
  const hasExtraFields =
    hasNumber(p, 'unlimitedKmFee') || hasNumber(p, 'prepaidFuelFee') || hasNumber(p, 'prepaidCleanFee');
  const extrasTotalCents = hasExtraFields
    ? Math.max(0, toCents(p.unlimitedKmFee) + toCents(p.prepaidFuelFee) + toCents(p.prepaidCleanFee))
    : Math.max(0, toCents(p.subtotal) - discountedCents - deliveryFeeCents);

  const lateExtensionFeeCents = Math.max(0, toCents(p.lateExtensionFee));
  const serviceFeeCents = Math.round(dailyRateTotalCents * rate);
  const hostNetCents = Math.max(
    0,
    discountedCents - serviceFeeCents + extrasTotalCents + deliveryFeeCents + lateExtensionFeeCents,
  );

  return {
    dailyRateTotalCents,
    serviceFeeCents,
    extrasTotalCents,
    deliveryFeeCents,
    lateExtensionFeeCents,
    hostNetCents,
    serviceFeeRate: rate,
    serviceFeeBase: base,
  };
}

/**
 * Host earnings for saved pricing. Bookings priced under this rule carry
 * serviceFeeRate/serviceFeeBase and keep them; older bookings (whose hostReceiveTotal
 * was the full subtotal) are recomputed with the current rule.
 */
export function hostEarningsForPricing(pricing: PricingLike): HostEarnings {
  const p = (pricing ?? {}) as Record<string, unknown>;
  const savedRate = hasNumber(p, 'serviceFeeRate') ? Number(p.serviceFeeRate) : undefined;
  const savedBase =
    p.serviceFeeBase === 'discounted' || p.serviceFeeBase === 'undiscounted'
      ? (p.serviceFeeBase as ServiceFeeBase)
      : undefined;
  return computeHostEarnings(p, { rate: savedRate, base: savedBase });
}

export function hostNetCentsForPricing(pricing: PricingLike): number {
  return hostEarningsForPricing(pricing).hostNetCents;
}

/**
 * Late cancellation and a no-show keep the same amount: one day on a trip of
 * two days or more, or half the trip on a shorter one. The fee saved on the
 * booking comes off that kept day (25% when the booking has no saved rate).
 * Half of a delivery fee is kept.
 */
export function lateCancellationKeep(pricing: PricingLike, daySpan = 0) {
  const p = (pricing ?? {}) as Record<string, unknown>;
  const savedDays = Number(p.tripDays || p.days || 0);
  const days = Math.max(1, Math.round(savedDays > 0 ? savedDays : daySpan || 1));
  const subtotalCents = Math.max(0, toCents(p.discountedTripSubtotal || p.subtotal || p.baseTripSubtotal));
  const rateCents = Math.max(0, toCents(p.pricePerDay));
  const dailyCents = subtotalCents > 0 ? Math.round(subtotalCents / days) : rateCents;
  const keptBaseCents = days >= 2 ? dailyCents : Math.round((subtotalCents || rateCents) * 0.5);
  const rate = hasNumber(p, 'serviceFeeRate') ? Number(p.serviceFeeRate) : SERVICE_FEE_RATE;
  const feeCents = Math.round(keptBaseCents * rate);
  const deliveryCents = Math.round(Math.max(0, toCents(p.selectedDeliveryFee || p.deliveryFee)) / 2);
  return {
    days,
    keptBaseCents,
    feeCents,
    deliveryCents,
    guestCents: keptBaseCents + deliveryCents,
    hostCents: Math.max(0, keptBaseCents - feeCents + deliveryCents),
  };
}

export function hostNetDollarsForPricing(pricing: PricingLike): number {
  return hostNetCentsForPricing(pricing) / 100;
}

function afterTripHostCents(lifecycle: Record<string, unknown> | null | undefined): number {
  const charges = lifecycle?.afterTripCharges as { hostCents?: number; status?: string; items?: { hostCents?: number }[] } | null;
  if (!charges) return 0;
  const status = String(charges.status || '');
  if (status === 'none' || status === 'refunded' || status === 'declined') return 0;
  const direct = Number(charges.hostCents);
  if (Number.isFinite(direct) && direct > 0) return Math.round(direct);
  const items = Array.isArray(charges.items) ? charges.items : [];
  return items.reduce((sum, item) => sum + Math.max(0, Math.round(Number(item?.hostCents) || 0)), 0);
}

/**
 * Host dollars that count toward "Earned in …", Your rides, and the payouts chart:
 * a completed trip (plus after-trip charges), a no-show, or a late guest cancellation.
 */
export function countedHostCents(booking: {
  status?: string | null;
  pricing?: PricingLike;
  bookingDates?: { start?: number; end?: number } | null;
  lifecycle?: Record<string, unknown> | null;
}): number {
  const status = String(booking.status || '').toLowerCase();
  const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
  if (status === 'no_show') {
    const saved = Number((life.noShow as { hostCents?: number } | undefined)?.hostCents);
    if (Number.isFinite(saved) && saved > 0) return Math.round(saved);
    const dates = booking.bookingDates;
    const span = dates?.end && dates?.start ? Math.round((Number(dates.end) - Number(dates.start)) / 86400000) : 0;
    return lateCancellationKeep(booking.pricing, span).hostCents;
  }
  if (status === 'completed') {
    return hostNetCentsForPricing(booking.pricing) + afterTripHostCents(life);
  }
  if (status === 'cancelled') {
    const saved = Number((life.lateCancel as { hostCents?: number } | undefined)?.hostCents);
    if (Number.isFinite(saved) && saved > 0) return Math.round(saved);
    return 0;
  }
  return 0;
}

/** Fields saved on booking/extension pricing so every client shows the same numbers. */
export function hostEarningsPricingFields(pricing: PricingLike, opts: HostEarningsOptions = {}) {
  const e = computeHostEarnings(pricing, opts);
  return {
    hostReceiveTotal: e.hostNetCents / 100,
    serviceFee: e.serviceFeeCents / 100,
    serviceFeeRate: e.serviceFeeRate,
    serviceFeeBase: e.serviceFeeBase,
  };
}

export type ExtensionHostPayoutPlan = {
  kind: 'extension';
  status: 'scheduled';
  amountCents: number;
  sourceChargeId: string | null;
};

/**
 * Host payout for an extension response. Approved + paid extensions produce one
 * scheduled payout; declined, unpaid or already-scheduled extensions produce none.
 */
export function planExtensionHostPayout(input: {
  approved: boolean;
  pricing: PricingLike;
  sourceChargeId: string | null;
  existingPayoutStatus?: string | null;
}): ExtensionHostPayoutPlan | null {
  if (!input.approved || input.existingPayoutStatus) return null;
  const amountCents = hostNetCentsForPricing(input.pricing);
  if (amountCents < 1) return null;
  return {
    kind: 'extension',
    status: 'scheduled',
    amountCents,
    sourceChargeId: input.sourceChargeId,
  };
}
