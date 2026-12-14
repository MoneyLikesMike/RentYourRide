import { POLICY_COPY, RENTAL_POLICY } from '../constants/rentalPolicy.generated';
import { zoneWhenParts } from './hostTripCopy';
import { tripEndMs, tripZone, type Trip } from './tripsList';

/**
 * The guest's and host's return states (design/redesign/09-return-states).
 *  - soon:  from the first reminder (RENTAL_POLICY.reminders.beforeReturnMinutes, longest) until the return time
 *  - grace: return time until the grace period ends (RENTAL_POLICY.graceMinutes)
 *  - late:  after the grace period
 * Every number comes from RENTAL_POLICY / POLICY_COPY and the booking's time zone. Mirror of utils/returnState.js (app).
 */
export type ReturnStateKind = 'soon' | 'grace' | 'late';

export type ReturnState = {
  kind: ReturnStateKind;
  /** "2:30 PM" in the booking's time zone. */
  clock: string;
  /** soon: minutes until the return time (never below 1). */
  minutesLeft: number;
  /** grace: minutes of grace left (never below 1). */
  graceLeft: number;
  /** grace and late: minutes since the return time. */
  minutesLate: number;
  /** 0..1 of the trip that has passed. */
  progress: number;
};

const MIN = 60_000;
const UNDERWAY = new Set(['active', 'extended', 'extension_declined']);

/** How early the return card appears: the longest reminder offset. */
export function showFromMinutes(): number {
  return Math.max(...RENTAL_POLICY.reminders.beforeReturnMinutes);
}

/** Trips booked before the new Terms keep the old behaviour, so no return states. */
export function underNewTerms(booking: Trip | null | undefined): boolean {
  const stamped = (booking as Record<string, any> | null | undefined)?.termsVersion
    ?? (booking as Record<string, any> | null | undefined)?.lifecycle?.termsVersion;
  return typeof stamped === 'string' && stamped >= RENTAL_POLICY.terms.version;
}

export function returnClock(booking: Trip, endMs = tripEndMs(booking)): string {
  return endMs ? zoneWhenParts(endMs, tripZone(booking)).time : '';
}

/** "28 min", "1 h", "1 h 40 min". Never "0 min". */
export function durationLabel(minutes: number): string {
  const total = Math.max(1, Math.floor(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function returnState(booking: Trip | null | undefined, now = Date.now()): ReturnState | null {
  if (!booking || !underNewTerms(booking)) return null;
  if (!UNDERWAY.has(booking.status)) return null;
  const life = booking as Record<string, any>;
  if (life.guestCheckedOutAt != null || life.hostCheckoutTripEndedAt != null) return null;
  const end = tripEndMs(booking);
  if (!end) return null;
  const start = Number(booking.bookingDates?.start) || 0;
  const graceMs = RENTAL_POLICY.graceMinutes * MIN;
  const clock = returnClock(booking, end);
  const progress = start && end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1;
  if (now <= end) {
    if (now < end - showFromMinutes() * MIN) return null;
    return { kind: 'soon', clock, minutesLeft: Math.max(1, Math.ceil((end - now) / MIN)), graceLeft: 0, minutesLate: 0, progress };
  }
  const late = Math.max(1, Math.floor((now - end) / MIN));
  if (now <= end + graceMs) {
    return { kind: 'grace', clock, minutesLeft: 0, graceLeft: Math.max(1, Math.ceil((end + graceMs - now) / MIN)), minutesLate: late, progress: 1 };
  }
  return { kind: 'late', clock, minutesLeft: 0, graceLeft: 0, minutesLate: late, progress: 1 };
}

/** Late extension fee and its processing fee, as the API prices them (lateExtensionFeeCents). */
export function lateExtensionParts(): { fee: string; processing: string; totalCents: number } {
  const policy = RENTAL_POLICY.lateExtension;
  const processing = Math.max(policy.processingMinCents, Math.round(policy.feeCents * policy.processingRate));
  const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
  return { fee: money(policy.feeCents), processing: money(processing), totalCents: policy.feeCents + processing };
}

function hours(minutes: number): string {
  return minutes % 60 === 0 ? `${minutes / 60} h` : durationLabel(minutes);
}

/** The words under the return time on the dark card. */
export function returnCardLine(state: ReturnState): string {
  if (state.kind === 'soon') {
    return `Need more time? Extend before ${state.clock} — normal price, no late fee. ${POLICY_COPY.graceNote}`;
  }
  return 'Extend now with no late fee, or return the ride.';
}

export function lateCardText(state: ReturnState): { kicker: string; headline: string; body: string } {
  return {
    kicker: 'RETURN TIME PASSED',
    headline: `${durationLabel(state.minutesLate)} late`,
    body: `Your trip ended at ${state.clock} and the grace period is over. Return the ride now, or extend your trip.`,
  };
}

export function lateOptions(host: string, state: ReturnState): { extend: { title: string; sub: string }; returnNow: { title: string; sub: string }; never: string } {
  const parts = lateExtensionParts();
  const full = RENTAL_POLICY.lateReturn.fullDayFromMinutes;
  return {
    extend: {
      title: 'Extend your trip',
      sub: `Normal price from ${state.clock} + ${parts.fee} late extension fee + ${parts.processing} processing`,
    },
    returnNow: {
      title: 'Return the ride now',
      sub: `${host} can add a late return fee: half a day under ${hours(full)} late, a full day after that, plus ${POLICY_COPY.inconvenienceLabel} and fees`,
    },
    never: 'You’re never charged both for the same hours.',
  };
}

/** Host view: only after the grace period. */
export function hostLateText(guest: string, ride: string, state: ReturnState): { kicker: string; headline: string; body: string; note: string } {
  const half = RENTAL_POLICY.lateReturn.halfDayFromMinutes;
  const full = RENTAL_POLICY.lateReturn.fullDayFromMinutes;
  return {
    kicker: 'NOT RETURNED YET',
    headline: `${guest} is ${durationLabel(state.minutesLate)} late`,
    body: `The ${ride} was due back at ${state.clock}. We’ve sent ${guest} a late notice.`,
    note: `When you close the trip, a late return fee is filled in for you: half a day if ${half} min – ${hours(full)} late, a full day after that, plus the ${POLICY_COPY.inconvenienceLabel} inconvenience fee. It’s only charged if you send it. If ${guest} extends instead, you get the ${POLICY_COPY.lateExtensionFeeLabel} late extension fee.`,
  };
}
