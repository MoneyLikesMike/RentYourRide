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
  mode: 'sent' | 'pending' | 'short' | 'long';
  sentAt: number | null;
  nextAmountCents: number | null;
  nextDueAt: number | null;
  week: number | null;
  weeks: number | null;
};

/** Support refunded the guest for unused days after a breakdown. The host's 75% comes off the final part. */
export type BreakdownRefundRecord = {
  reason: 'breakdown' | 'unsafe';
  dailyRateCents: number;
  hostShareCents: number;
  unusedDays: number;
  refundedAt: number;
  stripeRefundId: string | null;
};

/** Host share of a daily-rate refund. The platform's 25% is not taken from the host again. */
export function hostShareOfRefundedDailyRate(dailyRateCents: number): number {
  const cents = Math.max(0, Math.round(Number(dailyRateCents) || 0));
  return Math.round(cents * 0.75);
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

  if (!input.completed) return due;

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
  const day = (ms: number) => new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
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
  parts: StoredHostPayoutPart[];
  hostTransferId?: string | null;
  hostTransferredAt?: number | null;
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
