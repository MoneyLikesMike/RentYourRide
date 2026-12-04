import { normalizeBookingDates } from './booking-time';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const GRACE_MS = 60 * 60 * 1000;

/**
 * Billable trip length in whole days.
 *
 * A trip day is 24 hours from pickup to return. A leftover of up to one hour
 * stays in the last full day. Anything past that hour rounds up to another day.
 * Minimum one day.
 *
 * Examples: 18h → 1; 25h → 1; 25h 1m → 2; 48h → 2; 49h 30m → 3.
 */
export function getTripBillingDays(startMs: number, endMs: number): number {
  if (startMs == null || endMs == null) return 0;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  const ms = Math.abs(endMs - startMs);
  const full = Math.floor(ms / MS_PER_DAY);
  const extra = ms - full * MS_PER_DAY;
  const days = extra > GRACE_MS ? full + 1 : full;
  return Math.max(1, days);
}

function money(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * When a QA trip's dates move, rewrite the saved quote so the day count,
 * subtotal, fee, total and host earnings match the new pickup and return.
 * Returns null when the saved day count already matches, so a charge that
 * already agrees with its dates is left alone.
 */
export function alignPricingToSpan(
  pricing: Record<string, unknown> | null | undefined,
  startMs: number,
  endMs: number,
): Record<string, unknown> | null {
  const current = pricing ?? {};
  const days = getTripBillingDays(startMs, endMs);
  const saved = Math.round(Number(current.tripDays) || 0);
  if (!days || saved === days) return null;
  const rate = Number(current.pricePerDay);
  if (!Number.isFinite(rate) || rate <= 0) return null;
  const base = money(rate * days);
  const weeklyPct = Number(current.weeklyDiscountPct) || 0;
  const monthlyPct = Number(current.monthlyDiscountPct) || 0;
  const appliesMonthlyDiscount = days >= 30 && monthlyPct > 0;
  const appliesWeeklyDiscount = days >= 7 && weeklyPct > 0 && !appliesMonthlyDiscount;
  const multiplier = appliesMonthlyDiscount
    ? 1 - monthlyPct / 100
    : appliesWeeklyDiscount
      ? 1 - weeklyPct / 100
      : 1;
  const discounted = money(base * multiplier);
  const extras = money(
    (Number(current.unlimitedKmFee) || 0)
    + (Number(current.prepaidFuelFee) || 0)
    + (Number(current.prepaidCleanFee) || 0)
    + (Number(current.selectedDeliveryFee) || 0),
  );
  const next: Record<string, unknown> = {
    ...current,
    tripDays: days,
    baseTripSubtotal: base,
    discountedTripSubtotal: discounted,
    tripDiscountSavings: money(Math.max(0, base - discounted)),
    appliesWeeklyDiscount,
    appliesMonthlyDiscount,
    subtotal: money(discounted + extras),
    tripFee: money(discounted * 0.1),
    grandTotal: money(discounted + extras + discounted * 0.1),
  };
  const label = String(current.kmIncludedLabel || '');
  const km = label.match(/^(\d+)\s*km$/i);
  if (km && saved > 0 && Number(km[1]) === saved * 200) {
    next.kmIncludedLabel = `${days * 200} km`;
  }
  return next;
}

export type BookedExtension = { status?: string; newEndMs?: number | string };

/**
 * The day count pricing would save for this booked pickup and return.
 * Uses the same instants as quote() (wall times in the trip timezone), then
 * getTripBillingDays. An approved extension's return replaces the old one.
 * Check-out time is not an input.
 */
export function pricingBillingDays(
  dates: Record<string, unknown> | null | undefined,
  extensions?: BookedExtension[] | null,
  timeZone?: string,
): { days: number; startMs: number; endMs: number } {
  const tz = (typeof dates?.timeZone === 'string' && dates.timeZone.trim()) || timeZone || 'America/Winnipeg';
  const normalized = normalizeBookingDates(dates ?? undefined, tz);
  let startMs = normalized?.start ?? Number(dates?.start);
  let endMs = normalized?.end ?? Number(dates?.end);
  for (const ext of extensions || []) {
    if (String(ext?.status || '') !== 'approved') continue;
    const next = Number(ext.newEndMs);
    if (Number.isFinite(next) && (!Number.isFinite(endMs) || next > endMs)) endMs = next;
  }
  return { days: getTripBillingDays(startMs, endMs), startMs, endMs };
}

export function bookedWindowMs(
  dates: { start?: number; end?: number } | null | undefined,
  extensions?: BookedExtension[] | null,
): { startMs: number; endMs: number } {
  const startMs = Number(dates?.start);
  let endMs = Number(dates?.end);
  for (const ext of extensions || []) {
    if (String(ext?.status || '') !== 'approved') continue;
    const next = Number(ext.newEndMs);
    if (Number.isFinite(next) && (!Number.isFinite(endMs) || next > endMs)) endMs = next;
  }
  return { startMs, endMs };
}

const warnedTripDays = new Set<string>();

/** Dev-only. A saved day count that disagrees with the booked pickup and return. */
export function warnSavedTripDays(
  id: string,
  pricing: { tripDays?: number } | null | undefined,
  startMs: number,
  endMs: number,
): void {
  if (process.env.NODE_ENV === 'production') return;
  const saved = Math.round(Number(pricing?.tripDays) || 0);
  const live = getTripBillingDays(startMs, endMs);
  if (!saved || !live || saved === live) return;
  const key = `${id}:${saved}:${live}`;
  if (warnedTripDays.has(key)) return;
  warnedTripDays.add(key);
  console.warn(
    `[trip-days] ${id} is saved as ${saved} days but the booked pickup to return is ${live} days`,
  );
}
