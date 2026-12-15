import { formatZonedDateShort } from './booking-time';
import { hostEarningsForPricing } from './host-earnings';
import { getTripBillingDays } from './trip-billing-days';

const DAY_MS = 24 * 60 * 60 * 1000;
export const HOST_PAYOUT_WEEK_MS = 7 * DAY_MS;

export type HostPayoutPartKind = 'week' | 'final';

export type StoredHostPayoutPart = {
  n: number;
  kind: HostPayoutPartKind;
  week: number;
  weeks: number;
  amountCents: number;
  blockStart: number;
  blockEnd: number;
  transferId: string | null;
  sentAt: number | null;
  payoutPendingSince?: number | null;
  nextPayoutRetryAt?: number | null;
};

export type PlannedHostPayoutPart = {
  n: number;
  kind: HostPayoutPartKind;
  week: number;
  weeks: number;
  amountCents: number;
  blockStart: number;
  blockEnd: number;
};

export type HostPayoutScheduleView = {
  mode: 'sent' | 'pending' | 'short' | 'long' | 'held';
  /**
   * Closed early: the payout is scheduled for `releaseBy` (the booked end), or sooner once
   * the guest returns the ride. Sent with mode `long` and a single part so builds that
   * predate this field show "Next part: $X on <date>" instead of "finish payout setup".
   * Newer clients check this flag first.
   */
  heldUntilEnd?: boolean;
  sentAt: number | null;
  nextAmountCents: number | null;
  nextDueAt: number | null;
  week: number | null;
  weeks: number | null;
  /** When a breakdown hold releases the final part if support has not decided. */
  releaseBy: number | null;
};

export type BreakdownHoldDecision = 'refund' | 'declined' | 'timeout';

/** Final payout waits while support looks at a breakdown reported during the trip. */
export type BreakdownHold = {
  reportedAt: number;
  caseId: string | null;
  decision?: BreakdownHoldDecision | null;
  decidedAt?: number | null;
  completedAt?: number | null;
};

export const BREAKDOWN_HOLD_MS = 72 * 60 * 60 * 1000;

export const TRIP_IN_PROGRESS_STATUSES = [
  'active',
  'extended',
  'extension_pending',
  'extension_declined',
  'checkout_pending',
];

export function freshBreakdownHold(nowMs: number, caseId: string | null): BreakdownHold {
  return { reportedAt: nowMs, caseId, decision: null, decidedAt: null, completedAt: null };
}

export function isBreakdownSupportCase(topic: string, message: string): boolean {
  return /breakdown|unsafe|accident/i.test(`${topic} ${message}`);
}

/** True while the final part must wait. A decision, or 72 hours after completion, releases it. */
export function breakdownHoldOpen(hold: BreakdownHold | null | undefined, nowMs: number): boolean {
  if (!hold?.reportedAt || hold.decision) return false;
  const completedAt = Number(hold.completedAt);
  if (Number.isFinite(completedAt) && completedAt > 0 && nowMs >= completedAt + BREAKDOWN_HOLD_MS) {
    return false;
  }
  return true;
}

/** Support refunded the guest for unused days after a breakdown. The host's 75% comes off the final part. */
export type BreakdownRefundRecord = {
  reason: 'breakdown' | 'unsafe';
  dailyRateCents: number;
  hostShareCents: number;
  unusedDays: number;
  refundedAt: number;
  stripeRefundId: string | null;
  /** Cents taken off the final part. 0 when that part had already been sent. */
  hostShareRecovered?: number;
};

/** Host share of a daily-rate refund. The platform fee saved on the booking is not taken again. */
export function hostShareOfRefundedDailyRate(dailyRateCents: number, keepRate = 0.75): number {
  const cents = Math.max(0, Math.round(Number(dailyRateCents) || 0));
  const keep = Number.isFinite(keepRate) ? keepRate : 0.75;
  return Math.round(cents * keep);
}

type PlanInput = {
  tripDays: number;
  startMs: number;
  endMs: number;
  actualEndMs?: number | null;
  completed: boolean;
  nowMs: number;
  hostNetCents: number;
  dailyPortionCents: number;
  extrasCents: number;
  deliveryCents: number;
  /** Taken off the final part only. Already-sent parts are never reduced. */
  breakdownHostShareCents?: number;
  /** A breakdown report is open, so the final part waits. Weekly parts still go out. */
  holdFinal?: boolean;
  sent?: StoredHostPayoutPart[];
};

/** Trips longer than 7 days pay a part per finished week. A 7-day trip is one payment. */
export function weeklyPartCount(tripDays: number): number {
  if (tripDays <= 7) return 0;
  const full = Math.floor(tripDays / 7);
  return tripDays % 7 === 0 ? full - 1 : full;
}

function weekAmount(index: number, dailyPortionCents: number, bookedDays: number): number {
  const through = Math.round((dailyPortionCents * 7 * index) / bookedDays);
  const before = Math.round((dailyPortionCents * 7 * (index - 1)) / bookedDays);
  return Math.max(0, through - before);
}

function sentTransfer(parts: StoredHostPayoutPart[], n: number): StoredHostPayoutPart | undefined {
  return parts.find((part) => part.n === n && part.transferId);
}

function retryWaiting(parts: StoredHostPayoutPart[], n: number, nowMs: number): boolean {
  const part = parts.find((row) => row.n === n && !row.transferId);
  const next = Number(part?.nextPayoutRetryAt);
  return Number.isFinite(next) && next > nowMs;
}

/**
 * Parts that should be sent now.
 * While the trip is running, a week is due once its 7 days have finished.
 * When the trip is completed the host is owed the full trip, even if the car
 * came back early. A week that had already started is paid as that part.
 * Weeks that never started are not their own transfer: their share is inside
 * the final part, which is the trip total minus the parts already sent.
 * A breakdown refund reduces the final part only. Money already sent is never reversed.
 */
export function dueHostPayoutParts(input: PlanInput): PlannedHostPayoutPart[] {
  const bookedDays = Math.max(1, Math.round(input.tripDays));
  const sent = input.sent ?? [];
  const actualEnd = input.completed
    ? Math.min(
      input.endMs,
      Number(input.actualEndMs) > 0 ? Number(input.actualEndMs) : input.endMs,
    )
    : input.endMs;
  const bookedWeekly = weeklyPartCount(bookedDays);
  const included: number[] = [];
  for (let index = 1; index <= bookedWeekly; index += 1) {
    const blockStart = input.startMs + (index - 1) * HOST_PAYOUT_WEEK_MS;
    const blockEnd = input.startMs + index * HOST_PAYOUT_WEEK_MS;
    if (input.completed) {
      if (blockStart >= actualEnd) break;
    } else if (blockEnd > input.nowMs) {
      break;
    }
    included.push(index);
  }
  const longWeeks = bookedDays > 7 ? (input.completed ? included.length + 1 : bookedWeekly + 1) : 1;

  const due: PlannedHostPayoutPart[] = [];
  for (const index of included) {
    if (sentTransfer(sent, index) || retryWaiting(sent, index, input.nowMs)) continue;
    const blockEnd = input.startMs + index * HOST_PAYOUT_WEEK_MS;
    due.push({
      n: index,
      kind: 'week',
      week: index,
      weeks: longWeeks,
      amountCents: weekAmount(index, input.dailyPortionCents, bookedDays),
      blockStart: input.startMs + (index - 1) * HOST_PAYOUT_WEEK_MS,
      blockEnd,
    });
  }

  if (!input.completed || input.holdFinal) return due;

  const finalN = (bookedDays > 7 ? included.length : 0) + 1;
  if (sentTransfer(sent, finalN) || retryWaiting(sent, finalN, input.nowMs)) return due;

  const alreadyPaid = sent
    .filter((part) => part.transferId)
    .reduce((sum, part) => sum + part.amountCents, 0);
  const aboutToPay = due.reduce((sum, part) => sum + part.amountCents, 0);
  const deduction = Math.max(0, Math.round(input.breakdownHostShareCents || 0));
  const owed = Math.max(0, input.hostNetCents - deduction);
  const finalAmount = Math.max(0, owed - alreadyPaid - aboutToPay);
  if (finalAmount < 1) return due;
  const finalStart = included.length
    ? input.startMs + included.length * HOST_PAYOUT_WEEK_MS
    : input.startMs;
  due.push({
    n: finalN,
    kind: 'final',
    week: longWeeks,
    weeks: longWeeks,
    amountCents: finalAmount,
    blockStart: finalStart,
    blockEnd: Math.max(finalStart, input.endMs),
  });
  return due;
}

/** The next unpaid part, including one whose week has not finished yet. */
export function nextHostPayoutPart(input: PlanInput): PlannedHostPayoutPart | null {
  const bookedDays = Math.max(1, Math.round(input.tripDays));
  if (bookedDays <= 7) return null;
  const sent = input.sent ?? [];
  const weekly = weeklyPartCount(bookedDays);
  const weeks = weekly + 1;
  for (let index = 1; index <= weekly; index += 1) {
    if (sentTransfer(sent, index)) continue;
    return {
      n: index,
      kind: 'week',
      week: index,
      weeks,
      amountCents: weekAmount(index, input.dailyPortionCents, bookedDays),
      blockStart: input.startMs + (index - 1) * HOST_PAYOUT_WEEK_MS,
      blockEnd: input.startMs + index * HOST_PAYOUT_WEEK_MS,
    };
  }
  if (sent.some((part) => part.kind === 'final' && part.transferId)) return null;
  const paid = sent
    .filter((part) => part.transferId)
    .reduce((sum, part) => sum + part.amountCents, 0);
  const deduction = Math.max(0, Math.round(input.breakdownHostShareCents || 0));
  return {
    n: weekly + 1,
    kind: 'final',
    week: weeks,
    weeks,
    amountCents: Math.max(0, input.hostNetCents - deduction - paid),
    blockStart: input.startMs + weekly * HOST_PAYOUT_WEEK_MS,
    blockEnd: input.endMs,
  };
}

export function hostPayoutPartLabel(
  part: { week: number; weeks: number; blockStart: number; blockEnd: number },
  timeZone: string,
): string {
  const day = (ms: number) => formatZonedDateShort(ms, timeZone);
  return `Week ${part.week} of ${part.weeks}, ${day(part.blockStart)} – ${day(part.blockEnd)}`;
}

export function hostPayoutScheduleForBooking(input: {
  status: string;
  startMs: number;
  endMs: number;
  actualEndMs?: number | null;
  tripDays: number;
  hostNetCents: number;
  dailyPortionCents: number;
  extrasCents: number;
  deliveryCents: number;
  breakdownHostShareCents?: number;
  breakdownHold?: BreakdownHold | null;
  parts: StoredHostPayoutPart[];
  hostTransferId?: string | null;
  hostTransferredAt?: number | null;
  /** Set while a trip closed early waits for the guest to return the ride or the booked end. */
  holdUntilEndMs?: number | null;
  nowMs: number;
}): HostPayoutScheduleView {
  const completed = input.status === 'completed';
  const sentFinal = input.parts.find((part) => part.kind === 'final' && part.transferId);
  const fullySent = Boolean(input.hostTransferId) || Boolean(sentFinal);
  if (fullySent) {
    const sentAt = Number(sentFinal?.sentAt)
      || Number(input.hostTransferredAt)
      || input.parts.map((part) => Number(part.sentAt) || 0).reduce((max, at) => Math.max(max, at), 0);
    return {
      mode: 'sent',
      sentAt: sentAt > 0 ? sentAt : null,
      nextAmountCents: null,
      nextDueAt: null,
      week: null,
      weeks: null,
      releaseBy: null,
    };
  }
  if (completed && Number(input.holdUntilEndMs) > 0) {
    const releaseAt = Number(input.holdUntilEndMs);
    const paid = input.parts
      .filter((part) => part.transferId)
      .reduce((sum, part) => sum + part.amountCents, 0);
    return {
      mode: 'long',
      sentAt: null,
      nextAmountCents: Math.max(0, input.hostNetCents - paid),
      nextDueAt: releaseAt,
      week: 1,
      weeks: 1,
      releaseBy: releaseAt,
      heldUntilEnd: true,
    };
  }
  if (breakdownHoldOpen(input.breakdownHold, input.nowMs)) {
    const completedAt = Number(input.breakdownHold?.completedAt)
      || (completed ? Number(input.actualEndMs) || input.nowMs : 0);
    return {
      mode: 'held',
      sentAt: null,
      nextAmountCents: null,
      nextDueAt: null,
      week: null,
      weeks: null,
      releaseBy: completedAt > 0 ? completedAt + BREAKDOWN_HOLD_MS : null,
    };
  }
  const failed = completed && input.parts.some((part) => !part.transferId && Number(part.payoutPendingSince) > 0);
  if (failed) {
    return {
      mode: 'pending',
      sentAt: null,
      nextAmountCents: null,
      nextDueAt: null,
      week: null,
      weeks: null,
      releaseBy: null,
    };
  }
  if (input.tripDays <= 7) {
    return {
      mode: 'short',
      sentAt: null,
      nextAmountCents: null,
      nextDueAt: null,
      week: null,
      weeks: null,
      releaseBy: null,
    };
  }
  const next = nextHostPayoutPart({
    tripDays: input.tripDays,
    startMs: input.startMs,
    endMs: input.endMs,
    actualEndMs: input.actualEndMs,
    completed,
    nowMs: input.nowMs,
    hostNetCents: input.hostNetCents,
    dailyPortionCents: input.dailyPortionCents,
    extrasCents: input.extrasCents,
    deliveryCents: input.deliveryCents,
    breakdownHostShareCents: input.breakdownHostShareCents,
    sent: input.parts,
  });
  return {
    mode: 'long',
    sentAt: null,
    nextAmountCents: next?.amountCents ?? null,
    nextDueAt: next?.blockEnd ?? null,
    week: next?.week ?? null,
    weeks: next?.weeks ?? null,
    releaseBy: null,
  };
}

export function payoutFigures(pricing: Record<string, unknown> | null | undefined) {
  const earnings = hostEarningsForPricing(pricing);
  return {
    hostNetCents: earnings.hostNetCents,
    dailyPortionCents: Math.max(0, earnings.hostNetCents - earnings.extrasTotalCents - earnings.deliveryFeeCents),
    extrasCents: earnings.extrasTotalCents,
    deliveryCents: earnings.deliveryFeeCents,
  };
}

export function bookedTripDays(
  pricing: { tripDays?: number } | null | undefined,
  startMs: number,
  endMs: number,
): number {
  const saved = Number(pricing?.tripDays);
  if (Number.isFinite(saved) && saved > 0) return Math.round(saved);
  return getTripBillingDays(startMs, endMs);
}
