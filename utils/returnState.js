import { POLICY_COPY, RENTAL_POLICY } from '../constants/rentalPolicy.generated';
import { formatZoneWhen } from './guestPickupTimes';
import { rideTimeZone } from './tripLocalDate';

/**
 * The guest's and host's return states (design/redesign/09-return-states).
 *  - soon:  from the first reminder (RENTAL_POLICY.reminders.beforeReturnMinutes, longest) until the return time
 *  - grace: return time until the grace period ends (RENTAL_POLICY.graceMinutes)
 *  - late:  after the grace period
 * Every number comes from RENTAL_POLICY / POLICY_COPY and the booking's time zone. Mirror of apps/web/src/utils/returnState.ts (website).
 */
const MIN = 60_000;
const UNDERWAY = new Set(['active', 'extended', 'extension_declined']);

/** How early the return card appears: the longest reminder offset. */
export function showFromMinutes() {
  return Math.max(...RENTAL_POLICY.reminders.beforeReturnMinutes);
}

/** Trips booked before the new Terms keep the old behaviour, so no return states. */
function tripEndMs(booking) {
  const n = Number(booking?.bookingDates?.end);
  return Number.isFinite(n) ? n : 0;
}

export function underNewTerms(booking) {
  const stamped = booking?.termsVersion ?? booking?.lifecycle?.termsVersion;
  return typeof stamped === 'string' && stamped >= RENTAL_POLICY.terms.version;
}

export function returnClock(booking, endMs = tripEndMs(booking)) {
  return endMs ? formatZoneWhen(endMs, rideTimeZone(booking?.bookingDates, booking?.listingSnapshot)).time : '';
}

/** "28 min", "1 h", "1 h 40 min". Never "0 min". */
export function durationLabel(minutes) {
  const total = Math.max(1, Math.floor(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

export function returnState(booking, now = Date.now()) {
  if (!booking || !underNewTerms(booking)) return null;
  if (!UNDERWAY.has(booking.status)) return null;
  if (booking.guestCheckedOutAt != null || booking.hostCheckoutTripEndedAt != null) return null;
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
export function lateExtensionParts() {
  const policy = RENTAL_POLICY.lateExtension;
  const processing = Math.max(policy.processingMinCents, Math.round(policy.feeCents * policy.processingRate));
  const money = (cents) => `$${(cents / 100).toFixed(2)}`;
  return { fee: money(policy.feeCents), processing: money(processing), totalCents: policy.feeCents + processing };
}

function hours(minutes) {
  return minutes % 60 === 0 ? `${minutes / 60} h` : durationLabel(minutes);
}

/** The words under the return time on the dark card. */
export function returnCardLine(state) {
  if (state.kind === 'soon') {
    return `Need more time? Extend before ${state.clock} — normal price, no late fee. ${POLICY_COPY.graceNote}`;
  }
  return 'Extend now with no late fee, or return the ride.';
}

export function lateCardText(state) {
  return {
    kicker: 'RETURN TIME PASSED',
    headline: `${durationLabel(state.minutesLate)} late`,
    body: `Your trip ended at ${state.clock} and the grace period is over. Return the ride now, or extend your trip.`,
  };
}

export function lateOptions(host, state) {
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
export function hostLateText(guest, ride, state) {
  const half = RENTAL_POLICY.lateReturn.halfDayFromMinutes;
  const full = RENTAL_POLICY.lateReturn.fullDayFromMinutes;
  return {
    kicker: 'NOT RETURNED YET',
    headline: `${guest} is ${durationLabel(state.minutesLate)} late`,
    body: `The ${ride} was due back at ${state.clock}. We’ve sent ${guest} a late notice.`,
    note: `When you close the trip, a late return fee is filled in for you: half a day if ${half} min – ${hours(full)} late, a full day after that, plus the ${POLICY_COPY.inconvenienceLabel} inconvenience fee. It’s only charged if you send it. If ${guest} extends instead, you get the ${POLICY_COPY.lateExtensionFeeLabel} late extension fee.`,
  };
}
