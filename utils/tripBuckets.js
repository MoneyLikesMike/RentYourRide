import { rideTimeZone, tripWallDate } from './tripLocalDate';
import { canFinishHostCheckIn, hostCheckInDone } from './hostTripPhotos';

const PAST = new Set(['completed', 'cancelled', 'declined']);
export const HAPPENING = new Set([
  'active',
  'extended',
  'extension_pending',
  'extension_declined',
  'checkout_pending',
]);
export const COMING = new Set(['confirmed', 'checkin_pending']);

export function isClosedNoShow(booking) {
  return String(booking?.status || '').toLowerCase() === 'no_show' && Number(booking?.noShow?.chargedAt) > 0;
}

export function isPastTrip(booking) {
  if (isClosedNoShow(booking)) return true;
  return PAST.has(String(booking?.status || '').toLowerCase());
}

export function tripStartMs(booking) {
  const n = Number(booking?.bookingDates?.start);
  return Number.isFinite(n) ? n : 0;
}

export function tripEndMs(booking) {
  const n = Number(booking?.bookingDates?.end);
  return Number.isFinite(n) ? n : 0;
}

export function todayWall(now, booking) {
  const tz = rideTimeZone(booking?.bookingDates, booking?.listingSnapshot);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(now));
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { y: get('year'), m: get('month'), d: get('day') };
}

export function isSameWall(a, b) {
  return !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d;
}

export function dayNumber(wall) {
  if (!wall) return 0;
  return Date.UTC(wall.y, wall.m - 1, wall.d) / 86400000;
}

/** Today's row for a host: a pickup that hasn't started, or a return due today. */
export function hostTodayKind(booking) {
  return COMING.has(booking?.status) ? 'pickup' : 'return';
}

/** "Check in with guest" until the host's check-in is done, and for 2 hours once the trip is active. */
export function hostCheckInChip(booking, now = Date.now()) {
  if (COMING.has(booking?.status)) return hostCheckInDone(booking) ? null : 'Check in with guest';
  return canFinishHostCheckIn(booking, now) ? 'Check in with guest' : null;
}

export function splitHostUpcoming(bookings, now) {
  const reply = [];
  const inspect = [];
  const missed = [];
  const today = [];
  const road = [];
  const week = [];
  const later = [];
  const open = [];
  for (const booking of bookings) {
    if (isPastTrip(booking)) continue;
    if (booking.status === 'pending_host') {
      reply.push(booking);
      continue;
    }
    if (booking.status === 'checkout_pending') {
      inspect.push(booking);
      continue;
    }
    const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
    const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
    const todayWallDate = todayWall(now, booking);
    const startMs = tripStartMs(booking);
    const endMs = tripEndMs(booking);
    const waitingToStart = COMING.has(booking.status);
    if (waitingToStart && ((startMs && startMs < now) || (start && dayNumber(start) < dayNumber(todayWallDate)))) {
      missed.push(booking);
      continue;
    }
    if (HAPPENING.has(booking.status) && endMs && now > endMs) {
      open.push(booking);
      continue;
    }
    const pickupToday = waitingToStart && isSameWall(start, todayWallDate);
    const returnToday = HAPPENING.has(booking.status) && isSameWall(end, todayWallDate);
    if (pickupToday || returnToday) {
      today.push(booking);
      continue;
    }
    if (HAPPENING.has(booking.status)) {
      road.push(booking);
      continue;
    }
    if (end && dayNumber(end) < dayNumber(todayWallDate)) {
      open.push(booking);
      continue;
    }
    const days = dayNumber(start) - dayNumber(todayWallDate);
    if (days >= 0 && days <= 7) week.push(booking);
    else later.push(booking);
  }
  const byStart = (a, b) => tripStartMs(a) - tripStartMs(b);
  reply.sort(byStart);
  inspect.sort(byStart);
  missed.sort(byStart);
  today.sort(byStart);
  road.sort(byStart);
  week.sort(byStart);
  later.sort(byStart);
  open.sort(byStart);
  return {
    reply,
    inspect,
    missed,
    today,
    road,
    week,
    later,
    open,
    count: reply.length + inspect.length + missed.length + today.length + road.length + week.length + later.length + open.length,
  };
}
