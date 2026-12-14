/**
 * Auto-extend: a guest who still has the car books the next stretch on the same ride.
 * Instead of a second booking, the existing trip is extended to the new end.
 *
 * This file is the pure decision and the guest-facing wording. The service reads the
 * facts, asks here, and does the money part through the normal extension flow.
 */

const HOUR_MS = 60 * 60 * 1000;

/** The new booking may start up to this long after the existing trip ends. */
export const AUTO_EXTEND_WINDOW_MS = 24 * HOUR_MS;

/** Trips that can be extended this way: upcoming or under way, car not returned. */
export const AUTO_EXTEND_STATUSES = ['confirmed', 'checkin_pending', 'active', 'extended'] as const;

/** Trips the guest has not picked up yet. The car is not "in hand" and there is no live trip to ask the host about. */
const UPCOMING = new Set(['confirmed', 'checkin_pending']);

export type AutoExtendTrip = {
  id: string;
  status: string;
  guestUserId: string;
  listingId: string;
  bookingDates: Record<string, unknown> | null;
  lifecycle: Record<string, unknown> | null;
  pendingExtension: boolean;
};

export type AutoExtendInput = {
  trip: AutoExtendTrip;
  guestId: string;
  listingId: string;
  newStartMs: number;
  newEndMs: number;
  /** The listing auto-approves (instant book). Needed for trips not started yet. */
  instantBooking: boolean;
};

export type AutoExtendVerdict =
  | { applies: true; mode: 'live' | 'upcoming'; previousEndMs: number }
  | {
      applies: false;
      /** `silent`: this is just a normal booking. Otherwise the guest is told why we could not extend. */
      silent: boolean;
      reason: string;
      message: string | null;
    };

function ms(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const no = (reason: string, message: string | null = null): AutoExtendVerdict => ({
  applies: false,
  silent: message == null,
  reason,
  message,
});

export function decideAutoExtend(input: AutoExtendInput): AutoExtendVerdict {
  const { trip } = input;
  if (trip.guestUserId !== input.guestId) return no('other_guest');
  if (trip.listingId !== input.listingId) return no('other_ride');
  if (!(AUTO_EXTEND_STATUSES as readonly string[]).includes(trip.status)) return no('status');

  const life = (trip.lifecycle ?? {}) as Record<string, unknown>;
  if (life.guestCheckedOutAt != null && life.guestCheckedOutAt !== false) return no('returned');

  const start = ms(trip.bookingDates?.start);
  const end = ms(trip.bookingDates?.end);
  if (start == null || end == null) return no('dates');
  if (input.newStartMs < start) return no('before_trip');
  // More than a day after the trip ends is its own booking.
  if (input.newStartMs > end + AUTO_EXTEND_WINDOW_MS) return no('too_far');

  const mode = UPCOMING.has(trip.status) ? 'upcoming' : 'live';
  // A trip not started yet has no live extension request to put in front of the host.
  if (mode === 'upcoming' && !input.instantBooking) return no('upcoming_needs_host');

  if (input.newEndMs <= end) {
    return no('no_days', "The new dates end before your current trip does, so they can't extend it. We'll book them as a new trip.");
  }
  if (trip.pendingExtension) {
    return no(
      'extension_pending',
      "You already have an extension waiting for the host on this trip, so we couldn't extend it again. We'll book these dates as a new trip.",
    );
  }
  return { applies: true, mode, previousEndMs: end };
}

export function autoExtendDaysLabel(days: number): string {
  return `${days} day${days === 1 ? '' : 's'}`;
}

/** "Dec 21 at 10:00 AM" in the ride's time zone. */
export function autoExtendEndLabel(endMs: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).formatToParts(new Date(endMs));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const time = `${get('hour')}:${get('minute')} ${get('dayPeriod')}`.trim();
  return `${get('month')} ${get('day')} at ${time}`;
}

export function autoExtendCopy(input: {
  mode: 'live' | 'upcoming';
  tripNumber: string;
  newEndLabel: string;
  days: number;
  totalDollars: number;
  /** The host has to approve before the extra days are confirmed. */
  needsHost: boolean;
  /** Late extension fee + processing included in the total, when the return time and grace have passed. */
  lateFeeDollars?: number;
}): string {
  const total = `$${input.totalDollars.toFixed(2)}`;
  const base =
    input.mode === 'live'
      ? `You still have this car. We'll extend your trip to ${input.newEndLabel}: ${autoExtendDaysLabel(input.days)}, ${total}.`
      : `This follows your trip ${input.tripNumber}. We'll extend that trip to ${input.newEndLabel}: ${autoExtendDaysLabel(input.days)}, ${total}.`;
  const late = Number(input.lateFeeDollars) > 0
    ? ` The total includes a late extension fee of $${Number(input.lateFeeDollars).toFixed(2)}, because your return time has passed.`
    : '';
  return input.needsHost ? `${base}${late} Your host needs to approve it.` : `${base}${late}`;
}

/** "We couldn't extend…" for dates the extension rules won't allow (next trip in the way, host limit, blocked days). */
export function autoExtendBlockedMessage(reason?: unknown): string {
  let why = typeof reason === 'string' ? reason.trim() : '';
  if (why && !/[.!?]$/.test(why)) why += '.';
  return `We couldn't extend your trip to those dates.${why ? ` ${why}` : ''} We'll book them as a new trip.`;
}
