/**
 * Admin "Merge into extension": fold a paid, not-yet-started daily booking into an extension on the
 * guest's earlier trip, re-using the daily's PaymentIntent for the days the daily was priced for.
 *
 * The extension runs from the parent's end to the daily's end, days rounded up the same way auto-extend does
 * (getTripBillingDays). Hours between the two trips are paid: when that makes the extension longer than the
 * daily was priced for, the extra days are charged off-session to the guest's saved card as their own
 * extension charge. A gap over 24 hours (the auto-extend window) is a separate booking and is refused.
 *
 * This file is the pure decision: given the facts, can it be done, what will it do, and what is wrong.
 * The service reads the facts, calls this, and only writes when `ok`. Nothing here touches the database
 * or Stripe.
 */
import { getTripBillingDays } from '../bookings/trip-billing-days';
import { hostEarningsForPricing, hostNetCentsForPricing } from '../bookings/host-earnings';
import { bookingTripNumber } from '../bookings/merged-booking';
import { AUTO_EXTEND_WINDOW_MS } from '../bookings/auto-extend';
import { mergeExtensionIntoTrip, quoteExtensionStay } from '../bookings/extension-quote';

const HOUR_MS = 60 * 60 * 1000;
/** Start times can differ by a few minutes between back-to-back days; more than this is a real overlap. */
export const MERGE_OVERLAP_TOLERANCE_MS = HOUR_MS;
/** The daily may begin up to this long after the parent ends (the auto-extend window). The gap is charged. */
export const MERGE_MAX_GAP_MS = AUTO_EXTEND_WINDOW_MS;

/** A trip that is upcoming or under way can take an extension. */
export const MERGE_PARENT_STATUSES = ['confirmed', 'checkin_pending', 'active', 'extended', 'extension_declined'] as const;

export interface MergeBookingFacts {
  id: string;
  status: string;
  guestUserId: string;
  hostUserId: string;
  listingId: string;
  stripePaymentIntentId: string | null;
  bookingDates: Record<string, unknown> | null;
  pricing: Record<string, unknown> | null;
  lifecycle: Record<string, unknown> | null;
}

export interface MergePaymentFacts {
  /** null when the PaymentIntent could not be read from Stripe. */
  id: string | null;
  status: string | null;
  amountCents: number | null;
  amountReceivedCents: number | null;
  currency: string | null;
  chargeId: string | null;
  metadataGuestId: string | null;
}

export interface MergeFacts {
  nowMs: number;
  daily: MergeBookingFacts;
  parent: MergeBookingFacts;
  parentExtensions: Array<{ id: string; status: string }>;
  /** Other bookings (not daily, not parent) already using this PaymentIntent. */
  otherBookingsOnPayment: string[];
  /** Other extensions (any booking) already using this PaymentIntent. */
  extensionsOnPayment: string[];
  /** Other live bookings on the listing that overlap the days being added. */
  overlappingBookings: Array<{ id: string; startMs: number; endMs: number }>;
  payment: MergePaymentFacts | null;
  stripeConfigured: boolean;
  /** The guest's saved card for the extra charge (the daily's card, else the parent's, else their default). */
  savedPaymentMethodId?: string | null;
}

export type MergePayoutPlan =
  | { mode: 'attach'; transferId: string; amountCents: number }
  | { mode: 'schedule'; amountCents: number }
  | { mode: 'none'; amountCents: 0 };

/** The part of the extension the daily's payment does not cover: gap days, charged to the guest's saved card. */
export interface MergeExtraCharge {
  /** Days beyond what the daily was priced for. */
  days: number;
  /** Hours between the parent's end and the daily's start. */
  gapHours: number;
  /** What the guest is charged (days, trip fee). */
  cents: number;
  /** What the host earns on those days after the service fee. */
  hostShareCents: number;
  serviceFeeCents: number;
  /** The gap days run from the parent's end to the daily's start. */
  startMs: number;
  endMs: number;
  paymentMethodId: string;
  pricing: Record<string, unknown>;
}

export interface MergePlan {
  previousEndMs: number;
  newEndMs: number;
  endDate: string | null;
  endTime: string | null;
  daysAdded: number;
  parentDaysAfter: number;
  paymentIntentId: string;
  chargeId: string | null;
  /** What the daily's PaymentIntent already paid. */
  amountCents: number;
  /** The whole extension: the daily's payment plus any extra charge. */
  totalCents: number;
  /** Host earnings on the whole extension, after the service fee. */
  hostShareCents: number;
  /** Host earnings on the daily's own days (the part the daily's payment pays out). */
  dailyHostShareCents: number;
  payout: MergePayoutPlan;
  /** The whole extension (daily + gap days), as folded into the parent. */
  extensionPricing: Record<string, unknown>;
  /** The daily's own days, saved on the extension the daily's payment pays for. */
  dailyExtensionPricing: Record<string, unknown>;
  /** From dailyStart when there is an extra charge, otherwise from the parent's end. */
  dailyPreviousEndMs: number;
  extra: MergeExtraCharge | null;
  parentStatusAfter: string;
}

export interface MergeVerdict {
  ok: boolean;
  problems: string[];
  warnings: string[];
  plan: MergePlan | null;
}

/**
 * Kilometres a day a booking was priced with. New bookings store `kmPerDay`; older ones only have the
 * trip total in `kmIncludedLabel` ("600 km" for 3 days), which divides back to the daily figure.
 */
export function dailyKmOf(pricing: Record<string, unknown> | null | undefined): number {
  const stored = Number(pricing?.kmPerDay);
  if (Number.isFinite(stored) && stored > 0) return stored;
  const m = String(pricing?.kmIncludedLabel ?? '').match(/^\s*(\d[\d,]*)\s*km/i);
  const days = Math.round(Number(pricing?.tripDays) || 0);
  if (!m || days < 1) return 0;
  return Math.round(Number(m[1].replace(/,/g, '')) / days);
}

function ms(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function cents(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

function money(centsValue: number): string {
  return `$${(centsValue / 100).toFixed(2)}`;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

const label = (b: { id: string }) => bookingTripNumber(b.id);

export function planMergeIntoExtension(f: MergeFacts): MergeVerdict {
  const problems: string[] = [];
  const warnings: string[] = [];
  const { daily, parent } = f;
  const dailyLife = (daily.lifecycle ?? {}) as Record<string, unknown>;

  // ── who and what ────────────────────────────────────────────────────────────
  if (daily.id === parent.id) problems.push('A trip cannot be merged into itself.');
  if (daily.guestUserId !== parent.guestUserId) {
    problems.push(`${label(daily)} and ${label(parent)} are for different guests.`);
  }
  if (daily.listingId !== parent.listingId) {
    problems.push(`${label(daily)} and ${label(parent)} are for different rides.`);
  } else if (daily.hostUserId !== parent.hostUserId) {
    problems.push(`${label(daily)} and ${label(parent)} have different hosts.`);
  }
  if (dailyLife.mergedIntoBookingId) {
    problems.push(`${label(daily)} was already merged into ${bookingTripNumber(String(dailyLife.mergedIntoBookingId))}.`);
  }
  if (daily.status !== 'confirmed') {
    problems.push(
      `${label(daily)} is ${daily.status.replace(/_/g, ' ')}. Only a confirmed trip that has not started can be merged.`,
    );
  }
  if (!(MERGE_PARENT_STATUSES as readonly string[]).includes(parent.status)) {
    problems.push(
      parent.status === 'extension_pending'
        ? `${label(parent)} has an extension waiting for the host. Answer that first.`
        : `${label(parent)} is ${parent.status.replace(/_/g, ' ')}. Merge into a trip that is upcoming or under way.`,
    );
  }
  if (f.parentExtensions.some((e) => e.status === 'pending')) {
    if (parent.status !== 'extension_pending') {
      problems.push(`${label(parent)} has a pending extension request. Answer that first.`);
    }
  }
  if (
    dailyLife.guestCheckedInAt ||
    dailyLife.hostCheckedInAt ||
    dailyLife.tripStartedAt
  ) {
    problems.push(`${label(daily)} already has a check-in, so it has started.`);
  }

  // ── dates ───────────────────────────────────────────────────────────────────
  const dailyStart = ms(daily.bookingDates?.start);
  const dailyEnd = ms(daily.bookingDates?.end);
  const parentEnd = ms(parent.bookingDates?.end);
  let previousEndMs = 0;
  let newEndMs = 0;
  let daysAdded = 0;
  if (dailyStart == null || dailyEnd == null || parentEnd == null) {
    problems.push('One of the trips has no start or end time.');
  } else {
    previousEndMs = parentEnd;
    newEndMs = dailyEnd;
    if (dailyEnd <= parentEnd) {
      problems.push(`${label(daily)} ends before ${label(parent)} does, so it adds no days.`);
    } else if (parentEnd - dailyStart > MERGE_OVERLAP_TOLERANCE_MS) {
      problems.push(
        `${label(daily)} overlaps time ${label(parent)} already covers (it starts before ${label(parent)} ends).`,
      );
    } else if (dailyStart - parentEnd > MERGE_MAX_GAP_MS) {
      const gapHours = Math.round((dailyStart - parentEnd) / HOUR_MS);
      problems.push(
        `${label(daily)} starts ${gapHours} hours after ${label(parent)} ends. A gap over 24 hours is a separate booking, so it cannot be merged into the extension.`,
      );
    }
    daysAdded = Math.max(1, getTripBillingDays(parentEnd, dailyEnd));
    if (dailyStart < f.nowMs) {
      warnings.push(`${label(daily)} was due to start already (${new Date(dailyStart).toISOString()}).`);
    }
  }
  for (const other of f.overlappingBookings) {
    problems.push(`Another booking (${bookingTripNumber(other.id)}) overlaps the days being added.`);
  }

  // ── payment ─────────────────────────────────────────────────────────────────
  const piId = str(daily.stripePaymentIntentId);
  const dailyTotalCents = cents(daily.pricing?.grandTotal) ?? 0;
  let chargeId: string | null = str(dailyLife.stripeChargeId) || null;
  if (!piId) {
    problems.push(`${label(daily)} has no payment on file, so there is nothing to move.`);
  } else {
    if (f.otherBookingsOnPayment.length) {
      problems.push(
        `The payment ${piId} is already used by ${f.otherBookingsOnPayment.map(bookingTripNumber).join(', ')}.`,
      );
    }
    if (f.extensionsOnPayment.length) {
      problems.push(`The payment ${piId} is already used by an extension (${f.extensionsOnPayment.join(', ')}).`);
    }
    if (!f.stripeConfigured) {
      problems.push('Stripe is not configured here, so the payment cannot be checked.');
    } else if (!f.payment || !f.payment.id) {
      problems.push(`The payment ${piId} could not be read from Stripe.`);
    } else {
      const pay = f.payment;
      chargeId = chargeId || pay.chargeId;
      if (pay.status !== 'succeeded') {
        problems.push(
          `${label(daily)} is not paid. The payment is "${pay.status ?? 'unknown'}"; only a captured payment can be moved.`,
        );
      }
      if (pay.metadataGuestId && pay.metadataGuestId !== daily.guestUserId) {
        problems.push('The payment belongs to a different guest.');
      }
      if (pay.amountCents != null && dailyTotalCents > 0 && pay.amountCents !== dailyTotalCents) {
        problems.push(
          `The payment is ${money(pay.amountCents)} but ${label(daily)} totals ${money(dailyTotalCents)} (credits or a partial payment?). Merge by hand.`,
        );
      }
      if (
        pay.status === 'succeeded' &&
        pay.amountReceivedCents != null &&
        pay.amountCents != null &&
        pay.amountReceivedCents !== pay.amountCents
      ) {
        problems.push('The payment was only partly captured.');
      }
      if (pay.status === 'succeeded' && !chargeId) {
        problems.push('The payment has no charge to pay the host from.');
      }
    }
  }
  if (dailyTotalCents <= 0) problems.push(`${label(daily)} has no total to move.`);

  // ── host payout ─────────────────────────────────────────────────────────────
  const hostShareCents = hostNetCentsForPricing(daily.pricing);
  const parts = Array.isArray(dailyLife.hostPayoutParts) ? (dailyLife.hostPayoutParts as Array<{ transferId?: string }>) : [];
  const sentParts = parts.filter((p) => str(p?.transferId));
  const dailyTransfer = str(dailyLife.hostTransferId);
  let payout: MergePayoutPlan = { mode: 'schedule', amountCents: hostShareCents };
  if (sentParts.length) {
    problems.push(`${label(daily)} already has weekly host payouts sent. Merge by hand.`);
  } else if (dailyTransfer) {
    payout = { mode: 'attach', transferId: dailyTransfer, amountCents: hostShareCents };
    warnings.push(`The host was already paid for ${label(daily)} (${dailyTransfer}). That transfer is attached to the extension, not paid again.`);
  } else if (hostShareCents < 1) {
    payout = { mode: 'none', amountCents: 0 };
    warnings.push('The host share is $0, so no payout is scheduled.');
  }
  const existingStatus = str(dailyLife.hostPayoutStatus);
  if (existingStatus && existingStatus !== 'paid' && !dailyTransfer && existingStatus !== 'pending') {
    warnings.push(`${label(daily)} has a host payout marked "${existingStatus}". It will not be paid; the extension carries the payout.`);
  }

  // ── plan ────────────────────────────────────────────────────────────────────
  if (problems.length || !piId || !previousEndMs || !newEndMs) {
    return { ok: false, problems, warnings, plan: null };
  }
  const parentDays = Math.round(Number(parent.pricing?.tripDays) || 0)
    || getTripBillingDays(ms(parent.bookingDates?.start) ?? previousEndMs, previousEndMs);
  const dailyStartMs = ms(daily.bookingDates?.start) ?? previousEndMs;
  const dailyDays = Math.round(Number(daily.pricing?.tripDays) || 0)
    || getTripBillingDays(dailyStartMs, newEndMs);
  const gapMs = Math.max(0, dailyStartMs - previousEndMs);

  const kmPerDayForMerge = dailyKmOf(daily.pricing) || dailyKmOf(parent.pricing);

  // Days the daily's payment does not cover. These are charged to the guest as their own extension.
  const extraDays = Math.max(0, daysAdded - dailyDays);
  let extra: MergeExtraCharge | null = null;
  if (extraDays > 0) {
    const pricePerDay = Number(daily.pricing?.pricePerDay) || 0;
    const kmPerDay = kmPerDayForMerge;
    const savedRate = Number(
      parent.pricing?.serviceFeeRate ?? daily.pricing?.serviceFeeRate,
    );
    const quote = quoteExtensionStay({
      pricePerDay,
      extraDays,
      totalDays: parentDays + daysAdded,
      weeklyDiscount: daily.pricing?.weeklyDiscountPct,
      monthlyDiscount: daily.pricing?.monthlyDiscountPct,
      dailyKm: kmPerDay ? `${kmPerDay} km` : null,
      unlimitedKm: !kmPerDay,
      serviceFeeRate: Number.isFinite(savedRate) ? savedRate : undefined,
    }) as Record<string, unknown>;
    const earnings = hostEarningsForPricing(quote);
    const cents = Math.round((Number(quote.grandTotal) || 0) * 100);
    const paymentMethodId = str(f.savedPaymentMethodId);
    if (gapMs <= 0) {
      problems.push(
        `${label(daily)} was priced for ${dailyDays} day${dailyDays === 1 ? '' : 's'} but runs ${daysAdded} after ${label(parent)} ends, and there is no gap to charge for. Merge by hand.`,
      );
    }
    if (pricePerDay <= 0) problems.push(`${label(daily)} has no day price, so the extra days cannot be priced.`);
    if (cents < 50) problems.push('The extra days come to less than the smallest card charge. Merge by hand.');
    if (!paymentMethodId) {
      problems.push(`The guest has no saved card to charge ${money(cents)} for the extra days.`);
    }
    extra = {
      days: extraDays,
      gapHours: Math.round((gapMs / HOUR_MS) * 10) / 10,
      cents,
      hostShareCents: earnings.hostNetCents,
      serviceFeeCents: earnings.serviceFeeCents,
      startMs: previousEndMs,
      endMs: dailyStartMs,
      paymentMethodId,
      pricing: {
        ...quote,
        mergedFromBookingId: daily.id,
        gapBeforeBookingId: daily.id,
        currentEndMs: previousEndMs,
        newEndMs: dailyStartMs,
      },
    };
    if (problems.length) return { ok: false, problems, warnings, plan: null };
  } else if (dailyDays > daysAdded) {
    warnings.push(`${label(daily)} was priced for ${dailyDays} day${dailyDays === 1 ? '' : 's'}; the extension counts ${daysAdded}.`);
  }
  if (extraDays > 0 && gapMs > 0) {
    warnings.push(
      `${label(daily)} starts ${Math.round((gapMs / HOUR_MS) * 10) / 10} hours after ${label(parent)} ends. Those hours are paid: ${extraDays} extra day${extraDays === 1 ? '' : 's'}, ${money(extra!.cents)}, charged to the guest's saved card.`,
    );
  }

  const dailyExtensionPricing: Record<string, unknown> = {
    ...(daily.pricing ?? {}),
    tripDays: dailyDays || daysAdded,
    totalTripDays: parentDays + daysAdded,
    ...(kmPerDayForMerge ? { kmPerDay: kmPerDayForMerge } : {}),
    mergedFromBookingId: daily.id,
    currentEndMs: extra ? dailyStartMs : previousEndMs,
    newEndMs,
  };
  let extensionPricing: Record<string, unknown> = {
    ...(daily.pricing ?? {}),
    tripDays: daysAdded,
    totalTripDays: parentDays + daysAdded,
    ...(kmPerDayForMerge ? { kmPerDay: kmPerDayForMerge } : {}),
    mergedFromBookingId: daily.id,
    currentEndMs: previousEndMs,
    newEndMs,
  };
  if (extra) {
    // The daily's days plus the gap days, summed the way an extension is folded into a trip.
    const sum = mergeExtensionIntoTrip(daily.pricing ?? {}, extra.pricing);
    extensionPricing = {
      ...sum,
      tripDays: daysAdded,
      totalTripDays: parentDays + daysAdded,
      ...(kmPerDayForMerge ? { kmPerDay: kmPerDayForMerge } : {}),
      mergedFromBookingId: daily.id,
      currentEndMs: previousEndMs,
      newEndMs,
    };
    delete extensionPricing.extensionTotal;
  }
  const hostShareTotalCents = hostNetCentsForPricing(extensionPricing);
  const parentStatusAfter = ['active', 'extension_declined'].includes(parent.status) ? 'extended' : parent.status;
  return {
    ok: true,
    problems,
    warnings,
    plan: {
      previousEndMs,
      newEndMs,
      endDate: str(daily.bookingDates?.endDate) || null,
      endTime: str(daily.bookingDates?.endTime) || null,
      daysAdded,
      parentDaysAfter: parentDays + daysAdded,
      paymentIntentId: piId,
      chargeId,
      amountCents: dailyTotalCents,
      totalCents: dailyTotalCents + (extra?.cents ?? 0),
      hostShareCents: extra ? hostShareTotalCents : hostShareCents,
      dailyHostShareCents: hostShareCents,
      payout,
      extensionPricing,
      dailyExtensionPricing,
      dailyPreviousEndMs: extra ? dailyStartMs : previousEndMs,
      extra,
      parentStatusAfter,
    },
  };
}
