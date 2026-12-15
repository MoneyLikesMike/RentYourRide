import { hostEarningsPricingFields } from './host-earnings';
import { toDayRangeMs } from './booking-date-ranges';
import { getTripBillingDays } from './trip-billing-days';
import { lateExtensionFeeCents } from '../policy/late-policy';

const DAY = 24 * 60 * 60 * 1000;

/** Host setting "1 month" is 30 days, "2 weeks" is 14. Empty means no cap. */
export function longestTripDays(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  const match = text.match(/^(\d+)\s*(day|days|week|weeks|month|months|year|years)$/);
  if (!match) return null;
  const count = Number(match[1]);
  const unit = match[2];
  const size = unit.startsWith('day') ? 1 : unit.startsWith('week') ? 7 : unit.startsWith('month') ? 30 : 365;
  return count * size;
}

function parsePercent(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return 0;
  const numeric = Number(value.replace('%', '').trim());
  return Number.isFinite(numeric) ? numeric : 0;
}

function civilDay(ms: number): number | null {
  return toDayRangeMs(ms, ms)?.start ?? null;
}

export function formatCivilDay(dayMs: number): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(dayMs));
}

export type ExtensionObstacle = { startMs: number; kind: 'booking' | 'blocked' };

/**
 * Stripe replays the first response for a key, so each request on a booking
 * (counted by earlier requests) gets its own hold, and a card fallback too.
 */
export function extensionHoldIdempotencyKey(
  bookingId: string,
  earlierRequests: number,
  requestedEndMs: number,
  paymentMethodId: string,
): string {
  return `${bookingId}_ext_${earlierRequests}_${requestedEndMs}_${paymentMethodId}`;
}

/**
 * The first limit that stops the + button: the host's longest trip on the
 * whole stay, or the day before the next booking or blocked day.
 */
export function extensionLimit(input: {
  currentEndMs: number;
  originalDays: number;
  longestTrip: unknown;
  obstacles: ExtensionObstacle[];
}): { maxExtraDays: number | null; limitLabel: string | null } {
  const endDay = civilDay(input.currentEndMs);
  const caps: Array<{ days: number; label: string }> = [];

  const longest = longestTripDays(input.longestTrip);
  if (longest != null) {
    caps.push({
      days: Math.max(0, longest - input.originalDays),
      label: `Longest trip for this ride: ${longest} days`,
    });
  }

  if (endDay != null) {
    const next = input.obstacles
      .map((obstacle) => ({ ...obstacle, day: civilDay(obstacle.startMs) }))
      .filter((obstacle): obstacle is ExtensionObstacle & { day: number } => obstacle.day != null && obstacle.day > endDay)
      .sort((a, b) => a.day - b.day)[0];
    if (next && endDay != null) {
      const days = Math.max(0, Math.round((next.day - endDay) / DAY) - 1);
      const blocked = next.kind === 'blocked';
      const why = blocked ? 'blocked day' : 'next booking';
      caps.push({
        days,
        label: days < 1 && blocked
          ? `No more days available · ${formatCivilDay(next.day)} is blocked`
          : `Available until ${formatCivilDay(next.day - DAY)} · ${why}`,
      });
    }
  }

  if (!caps.length) return { maxExtraDays: null, limitLabel: null };
  caps.sort((a, b) => a.days - b.days);
  return { maxExtraDays: caps[0].days, limitLabel: caps[0].label };
}

/** Extra days priced at the discount tier of the whole trip (original + extra). */
export function quoteExtensionStay(input: {
  pricePerDay: number;
  extraDays: number;
  totalDays: number;
  weeklyDiscount: unknown;
  monthlyDiscount: unknown;
  dailyKm: string | null;
  unlimitedKm?: boolean;
  baseAmount?: number | null;
  /** Extending after the return time and grace while the car is out: adds the late extension fee (to the host) and its processing fee. */
  lateExtension?: boolean;
  /** Platform fee rate snapshotted from the booking (or host account). */
  serviceFeeRate?: number | null;
}) {
  const pricePerDay = Number(input.pricePerDay) || 0;
  const extraDays = Math.max(1, Math.round(input.extraDays));
  const totalDays = Math.max(extraDays, Math.round(input.totalDays));
  const weeklyDiscountPct = parsePercent(input.weeklyDiscount);
  const monthlyDiscountPct = parsePercent(input.monthlyDiscount);
  const appliesMonthlyDiscount = totalDays >= 30 && monthlyDiscountPct > 0;
  const appliesWeeklyDiscount = totalDays >= 7 && weeklyDiscountPct > 0 && !appliesMonthlyDiscount;
  const discountPct = appliesMonthlyDiscount
    ? monthlyDiscountPct
    : appliesWeeklyDiscount
      ? weeklyDiscountPct
      : 0;
  const baseCents = input.baseAmount == null
    ? Math.round(pricePerDay * 100) * extraDays
    : Math.round(input.baseAmount * 100);
  const discountCents = Math.round(baseCents * discountPct / 100);
  const discountedCents = Math.max(0, baseCents - discountCents);
  const tripFeeCents = Math.round(discountedCents * 0.1);
  const late = input.lateExtension ? lateExtensionFeeCents() : { feeCents: 0, processingCents: 0, totalCents: 0 };
  const grandCents = discountedCents + tripFeeCents + late.totalCents;
  const perKm = Number(String(input.dailyKm || '').replace(/[^\d]/g, ''));
  const unlimited = Boolean(input.unlimitedKm) || /unlimited/i.test(String(input.dailyKm || ''));
  const dollars = (cents: number) => cents / 100;
  const pricing = {
    tripDays: extraDays,
    totalTripDays: totalDays,
    pricePerDay,
    baseTripSubtotal: dollars(baseCents),
    discountedTripSubtotal: dollars(discountedCents),
    tripDiscountSavings: dollars(discountCents),
    appliesWeeklyDiscount,
    appliesMonthlyDiscount,
    weeklyDiscountPct,
    monthlyDiscountPct,
    subtotal: dollars(discountedCents),
    tripFee: dollars(tripFeeCents),
    lateExtensionApplies: Boolean(input.lateExtension),
    lateExtensionFee: dollars(late.feeCents),
    lateExtensionProcessing: dollars(late.processingCents),
    lateExtensionTotal: dollars(late.totalCents),
    grandTotal: dollars(grandCents),
    unlimitedKmFee: 0,
    prepaidFuelFee: 0,
    prepaidCleanFee: 0,
    selectedDeliveryFee: 0,
    kmAddedLabel: unlimited || !perKm ? 'Unlimited' : `${perKm * extraDays} km`,
    kmPerDay: unlimited ? null : perKm || null,
  };
  const rate = Number(input.serviceFeeRate);
  return {
    ...pricing,
    ...hostEarningsPricingFields(pricing, Number.isFinite(rate) ? { rate } : {}),
  };
}

function dollarsOf(value: unknown): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

/**
 * Fold an approved extension into the trip that was already charged.
 * Days, totals and host earnings become the original stay plus the extension.
 */
export function mergeExtensionIntoTrip(
  trip: Record<string, unknown> | null | undefined,
  extra: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const current = { ...(trip ?? {}) };
  const added = extra ?? {};
  const extraDays = Math.max(0, Math.round(dollarsOf(added.tripDays)));
  const totalDays = Math.max(
    1,
    Math.round(Number(added.totalTripDays) || dollarsOf(current.tripDays) + extraDays),
  );
  const next: Record<string, unknown> = {
    ...current,
    tripDays: totalDays,
    baseTripSubtotal: dollarsOf(current.baseTripSubtotal) + dollarsOf(added.baseTripSubtotal),
    discountedTripSubtotal: dollarsOf(current.discountedTripSubtotal) + dollarsOf(added.discountedTripSubtotal),
    tripDiscountSavings: dollarsOf(current.tripDiscountSavings) + dollarsOf(added.tripDiscountSavings),
    appliesWeeklyDiscount: Boolean(current.appliesWeeklyDiscount || added.appliesWeeklyDiscount),
    appliesMonthlyDiscount: Boolean(added.appliesMonthlyDiscount || current.appliesMonthlyDiscount),
    weeklyDiscountPct: added.weeklyDiscountPct ?? current.weeklyDiscountPct,
    monthlyDiscountPct: added.monthlyDiscountPct ?? current.monthlyDiscountPct,
    tripFee: dollarsOf(current.tripFee) + dollarsOf(added.tripFee),
    lateExtensionFee: dollarsOf(current.lateExtensionFee) + dollarsOf(added.lateExtensionFee),
    lateExtensionProcessing:
      dollarsOf(current.lateExtensionProcessing) + dollarsOf(added.lateExtensionProcessing),
    lateExtensionTotal: dollarsOf(current.lateExtensionTotal) + dollarsOf(added.lateExtensionTotal),
    subtotal: dollarsOf(current.subtotal) + dollarsOf(added.discountedTripSubtotal),
    grandTotal: dollarsOf(dollarsOf(current.grandTotal) + dollarsOf(added.grandTotal)),
    extensionTotal: dollarsOf(added.grandTotal),
  };
  if (current.hostReceiveTotal != null && added.hostReceiveTotal != null) {
    next.hostReceiveTotal = dollarsOf(dollarsOf(current.hostReceiveTotal) + dollarsOf(added.hostReceiveTotal));
    next.serviceFee = dollarsOf(current.serviceFee) + dollarsOf(added.serviceFee);
    next.serviceFeeRate = added.serviceFeeRate ?? current.serviceFeeRate;
    next.serviceFeeBase = added.serviceFeeBase ?? current.serviceFeeBase;
  } else {
    const savedRate = Number(added.serviceFeeRate ?? current.serviceFeeRate);
    Object.assign(
      next,
      hostEarningsPricingFields(next, Number.isFinite(savedRate) ? { rate: savedRate } : {}),
    );
  }
  const perDay = Number(added.kmPerDay ?? current.kmPerDay);
  if (Number.isFinite(perDay) && perDay > 0) {
    next.kmIncludedLabel = `${Math.round(perDay * totalDays)} km`;
  }
  return next;
}

export function extensionDayCounts(startMs: number, currentEndMs: number, newEndMs: number) {
  return {
    originalDays: getTripBillingDays(startMs, currentEndMs),
    extraDays: getTripBillingDays(currentEndMs, newEndMs),
  };
}
