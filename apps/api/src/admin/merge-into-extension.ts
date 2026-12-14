/**
 * Admin "Merge into extension": fold a paid, not-yet-started daily booking into an extension on the
 * guest's earlier trip, re-using the daily's PaymentIntent (no new charge, no refund).
 *
 * This file is the pure decision: given the facts, can it be done, what will it do, and what is wrong.
 * The service reads the facts, calls this, and only writes when `ok`. Nothing here touches the database
 * or Stripe.
 */
import { getTripBillingDays } from '../bookings/trip-billing-days';
import { hostNetCentsForPricing } from '../bookings/host-earnings';
import { bookingTripNumber } from '../bookings/merged-booking';

const HOUR_MS = 60 * 60 * 1000;
/** Start times can differ by a few minutes between back-to-back days; more than this is a real overlap. */
export const MERGE_OVERLAP_TOLERANCE_MS = HOUR_MS;
/** The daily must begin where the parent ends. A longer gap would give the guest days they did not pay for. */
export const MERGE_GAP_TOLERANCE_MS = 12 * HOUR_MS;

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
}

export type MergePayoutPlan =
  | { mode: 'attach'; transferId: string; amountCents: number }
  | { mode: 'schedule'; amountCents: number }
  | { mode: 'none'; amountCents: 0 };

export interface MergePlan {
  previousEndMs: number;
  newEndMs: number;
  endDate: string | null;
  endTime: string | null;
  daysAdded: number;
  parentDaysAfter: number;
  paymentIntentId: string;
  chargeId: string | null;
  amountCents: number;
  hostShareCents: number;
  payout: MergePayoutPlan;
  extensionPricing: Record<string, unknown>;
  parentStatusAfter: string;
}

export interface MergeVerdict {
  ok: boolean;
  problems: string[];
  warnings: string[];
  plan: MergePlan | null;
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
    } else if (dailyStart - parentEnd > MERGE_GAP_TOLERANCE_MS) {
      problems.push(
        `${label(daily)} does not start where ${label(parent)} ends. The extension would include days the guest did not pay for.`,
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
  const dailyDays = Math.round(Number(daily.pricing?.tripDays) || 0);
  if (dailyDays && dailyDays !== daysAdded) {
    warnings.push(`${label(daily)} was priced for ${dailyDays} day${dailyDays === 1 ? '' : 's'}; the extension counts ${daysAdded}.`);
  }
  const extensionPricing: Record<string, unknown> = {
    ...(daily.pricing ?? {}),
    tripDays: daysAdded,
    totalTripDays: parentDays + daysAdded,
    mergedFromBookingId: daily.id,
    currentEndMs: previousEndMs,
    newEndMs,
  };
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
      hostShareCents,
      payout,
      extensionPricing,
      parentStatusAfter,
    },
  };
}
