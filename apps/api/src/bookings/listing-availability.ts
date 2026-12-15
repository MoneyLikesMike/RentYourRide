import moment from 'moment-timezone';
import { listingTimeZone, ymdInZone, zonedWallTimeToUtc } from './booking-time';
import {
  bookingDatesToDayRange,
  dayRangesOverlap,
  manualAvailabilityToDayRanges,
  toDayRangeMs,
  type DateRangeMs,
} from './booking-date-ranges';
import { extensionLimit, formatCivilDay, longestTripDays, type ExtensionObstacle } from './extension-quote';
import { getTripBillingDays } from './trip-billing-days';

const WEEKDAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

export type ClockWindow = { from: string; until: string };

export type ListingHours = {
  mode: '24h' | 'same' | 'byDay';
  pickup?: ClockWindow;
  return?: ClockWindow;
  byDay?: Partial<Record<WeekdayKey, ClockWindow | null>>;
};

export type SmartPricingSetting = {
  enabled: boolean;
  belowPct: 5 | 10 | 15;
  minDaily: number | null;
  maxDaily: number | null;
};

/** Defaults for a listing created in the new hosting flow. Null columns stay "today". */
export const NEW_LISTING_HOSTING_DEFAULTS = {
  hours: { mode: '24h' } as ListingHours,
  noticeMinutes: 30,
  turnoverMinutes: 120,
  minTripDays: 1,
  maxTripDays: 30,
  deliveryRadiusKm: 15,
  smartPricing: { enabled: true, belowPct: 10, minDaily: null, maxDaily: null } as SmartPricingSetting,
};

export type AvailabilityListing = {
  hours?: ListingHours | null;
  noticeMinutes?: number | null;
  turnoverMinutes?: number | null;
  minTripDays?: number | null;
  maxTripDays?: number | null;
  timeZone?: string | null;
  city?: string | null;
  pickupAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  extras?: { shortestTrip?: unknown; longestTrip?: unknown } | null;
  availability?: Array<{ start?: string; end?: string }> | null;
};

export type OccupiedTrip = {
  id?: string;
  startMs: number;
  endMs: number;
  /** When set, Explore search can skip the turnover buffer for this guest's own trip. */
  guestUserId?: string | null;
  guestFirstName?: string;
  startTime?: string;
  endTime?: string;
};

export type RangeIso = { start: string; end: string };

/** Null hours, notice, turnover and trip length means today's whole-day rules. */
export function usesNewAvailability(listing: AvailabilityListing | null | undefined): boolean {
  if (!listing) return false;
  return listing.hours != null
    || listing.noticeMinutes != null
    || listing.turnoverMinutes != null
    || listing.minTripDays != null
    || listing.maxTripDays != null;
}

export function listingZone(listing: AvailabilityListing): string {
  if (listing.timeZone) return listing.timeZone;
  return listingTimeZone(listing);
}

function hm(value: string | undefined): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
}

function zonedParts(ms: number, tz: string) {
  const m = moment.tz(ms, tz);
  return {
    ymd: m.format('YYYY-MM-DD'),
    minutes: m.hour() * 60 + m.minute(),
    weekday: WEEKDAY_KEYS[m.day()] as WeekdayKey,
  };
}

/** A window whose until is earlier than from runs overnight (18:00–02:00). */
export function withinWindow(minutes: number, window: ClockWindow | null | undefined): boolean {
  if (!window) return false;
  const from = hm(window.from);
  const until = hm(window.until);
  if (from == null || until == null) return false;
  if (until < from) return minutes >= from || minutes <= until;
  return minutes >= from && minutes <= until;
}

/** Round a timestamp up to the next 15 minutes in `tz`. An exact quarter stays put. */
export function roundUpQuarterHour(ms: number, tz: string): number {
  const parts = zonedParts(ms, tz);
  const rem = parts.minutes % 15;
  if (rem === 0) return ms;
  const add = (15 - rem) * 60 * 1000;
  return ms + add;
}

export function earliestPickupMs(nowMs: number, noticeMinutes: number | null | undefined, tz: string): number {
  const notice = Number(noticeMinutes) || 0;
  if (notice <= 0) return nowMs;
  return roundUpQuarterHour(nowMs + notice * 60 * 1000, tz);
}

function hoursAllow(listing: AvailabilityListing, startMs: number, endMs: number, tz: string): string | null {
  const hours = listing.hours;
  if (!hours || hours.mode === '24h') return null;
  const start = zonedParts(startMs, tz);
  const end = zonedParts(endMs, tz);
  if (hours.mode === 'same') {
    const pickup = hours.pickup;
    const ret = hours.return || hours.pickup;
    if (!withinWindow(start.minutes, pickup)) return 'Pickup is outside this ride\'s hours';
    if (!withinWindow(end.minutes, ret)) return 'Return is outside this ride\'s hours';
    return null;
  }
  const startWindow = hours.byDay?.[start.weekday];
  const endWindow = hours.byDay?.[end.weekday];
  if (!startWindow) return 'Pickup is on a day this ride is closed';
  if (!endWindow) return 'Return is on a day this ride is closed';
  if (!withinWindow(start.minutes, startWindow)) return 'Pickup is outside this ride\'s hours';
  if (!withinWindow(end.minutes, endWindow)) return 'Return is outside this ride\'s hours';
  return null;
}

function nextYmd(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + 1));
  return date.toISOString().slice(0, 10);
}

export function eachYmd(startYmd: string, endYmd: string): string[] {
  const days: string[] = [];
  let cursor = startYmd;
  let guard = 0;
  while (cursor <= endYmd && guard < 4000) {
    days.push(cursor);
    cursor = nextYmd(cursor);
    guard += 1;
  }
  return days;
}

function tripDays(startMs: number, endMs: number, tz: string): string[] {
  return eachYmd(ymdInZone(startMs, tz), ymdInZone(endMs, tz));
}

/**
 * True when `startMs` is not too soon after `endMs`.
 * `turnoverMinutes` -1 means the pickup cannot be on the return day.
 */
export function clearsTurnover(
  endMs: number,
  startMs: number,
  turnoverMinutes: number | null | undefined,
  tz: string,
): boolean {
  if (turnoverMinutes === -1) {
    return ymdInZone(startMs, tz) > ymdInZone(endMs, tz);
  }
  const buffer = Math.max(0, Number(turnoverMinutes) || 0) * 60 * 1000;
  return startMs >= endMs + buffer;
}

/**
 * Own-trip search matches booking: no turnover buffer against the searching guest's
 * trip (they can start at their return time). Overlaps with that trip still conflict.
 * Other guests' trips keep the listing turnover. Logged-out search passes no guestId.
 */
function turnoverForTrip(
  trip: OccupiedTrip,
  turnoverMinutes: number | null | undefined,
  searchGuestId?: string | null,
): number | null | undefined {
  if (searchGuestId && trip.guestUserId && trip.guestUserId === searchGuestId) return 0;
  return turnoverMinutes;
}

function tripsConflict(
  startMs: number,
  endMs: number,
  trips: OccupiedTrip[],
  turnoverMinutes: number | null | undefined,
  tz: string,
  searchGuestId?: string | null,
): string | null {
  for (const trip of trips) {
    const buffer = turnoverForTrip(trip, turnoverMinutes, searchGuestId);
    if (startMs >= trip.endMs) {
      if (!clearsTurnover(trip.endMs, startMs, buffer, tz)) {
        return 'Those times overlap another trip, including the time between trips';
      }
      continue;
    }
    if (trip.startMs >= endMs) {
      if (!clearsTurnover(endMs, trip.startMs, buffer, tz)) {
        return 'Those times overlap another trip, including the time between trips';
      }
      continue;
    }
    return 'Those times overlap another trip, including the time between trips';
  }
  return null;
}

function blockedDayHit(startMs: number, endMs: number, blockedYmds: string[], tz: string): string | null {
  if (!blockedYmds.length) return null;
  const blocked = new Set(blockedYmds);
  const hit = tripDays(startMs, endMs, tz).find((day) => blocked.has(day));
  return hit ? 'Those dates include a blocked day' : null;
}

/** Why a trip is refused, or null when it is allowed. Legacy listings use whole days. */
export function tripRejection(
  listing: AvailabilityListing,
  startMs: number,
  endMs: number,
  nowMs: number,
  trips: OccupiedTrip[],
  blockedYmds: string[],
): string | null {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 'Invalid booking date range';
  }
  const tz = listingZone(listing);
  if (!usesNewAvailability(listing)) {
    const requested = toDayRangeMs(startMs, endMs);
    if (!requested) return 'Invalid booking date range';
    const bookingHit = trips.some((trip) => {
      const existing = toDayRangeMs(trip.startMs, trip.endMs);
      return existing ? dayRangesOverlap(existing, requested) : false;
    });
    if (bookingHit) return 'Those dates are no longer available for this vehicle';
    const blocks = ymdsToDayRanges(blockedYmds);
    if (blocks.some((block) => dayRangesOverlap(block, requested))) {
      return 'Those dates are blocked by the host for this vehicle';
    }
    return tripLengthRejection(listing, getTripBillingDays(startMs, endMs));
  }

  const notice = earliestPickupMs(nowMs, listing.noticeMinutes, tz);
  if (startMs < notice) return 'Pickup is sooner than this ride allows';

  const hours = hoursAllow(listing, startMs, endMs, tz);
  if (hours) return hours;

  const length = getTripBillingDays(startMs, endMs);
  const lengthError = tripLengthRejection(listing, length);
  if (lengthError) return lengthError;

  const blocked = blockedDayHit(startMs, endMs, blockedYmds, tz);
  if (blocked) return blocked;

  return tripsConflict(startMs, endMs, trips, listing.turnoverMinutes, tz);
}

/** Min/max from new columns, or legacy extras.shortestTrip / longestTrip labels. */
export function listingTripDayBounds(listing: AvailabilityListing): {
  min: number | null;
  max: number | null;
} {
  const min =
    listing.minTripDays != null && Number.isFinite(Number(listing.minTripDays))
      ? Math.max(1, Math.floor(Number(listing.minTripDays)))
      : longestTripDays(listing.extras?.shortestTrip);
  const max =
    listing.maxTripDays != null && Number.isFinite(Number(listing.maxTripDays))
      ? Math.max(1, Math.floor(Number(listing.maxTripDays)))
      : longestTripDays(listing.extras?.longestTrip);
  return { min, max };
}

export function tripLengthRejection(
  listing: AvailabilityListing,
  length: number,
): string | null {
  const { min, max } = listingTripDayBounds(listing);
  if (min != null && length < min) {
    return `Trips must be at least ${min} day${min === 1 ? '' : 's'}`;
  }
  if (max != null && length > max) {
    return `Trips can't be longer than ${max} day${max === 1 ? '' : 's'}`;
  }
  return null;
}

function ymdsToDayRanges(ymds: string[]): DateRangeMs[] {
  return ymds
    .map((ymd) => {
      const start = Date.parse(`${ymd}T12:00:00Z`);
      return toDayRangeMs(start, start);
    })
    .filter((range): range is DateRangeMs => Boolean(range));
}

/** Host blocks expanded to civil dates in the listing's time zone. */
export function blockedYmdsFromAvailability(
  availability: Array<{ start?: string; end?: string }> | null | undefined,
  tz: string,
): string[] {
  const days = new Set<string>();
  const ranges = Array.isArray(availability) ? availability : [];
  for (const range of ranges) {
    if (!range?.start || !range?.end) continue;
    const start = Date.parse(range.start);
    const end = Date.parse(range.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    for (const day of eachYmd(ymdInZone(start, tz), ymdInZone(end, tz))) days.add(day);
  }
  return [...days].sort();
}

export function ymdsToAvailabilityRanges(ymds: string[], tz: string): RangeIso[] {
  const sorted = [...new Set(ymds)].sort();
  const ranges: RangeIso[] = [];
  let start = '';
  let prev = '';
  const flush = () => {
    if (!start) return;
    ranges.push({
      start: new Date(zonedWallTimeToUtc(start, 0, tz)).toISOString(),
      end: new Date(zonedWallTimeToUtc(prev, 23 * 60 + 59, tz)).toISOString(),
    });
  };
  for (const day of sorted) {
    if (!start) {
      start = day;
      prev = day;
      continue;
    }
    if (nextYmd(prev) === day) {
      prev = day;
      continue;
    }
    flush();
    start = day;
    prev = day;
  }
  flush();
  return ranges;
}

/**
 * Public blocked ranges. Listings without the new settings keep today's
 * stored booking and manual bounds. New settings extend each trip by the
 * turnover buffer so older apps still block the return day.
 */
export function blockedRangesForListing(
  listing: AvailabilityListing,
  trips: OccupiedTrip[],
): RangeIso[] {
  const availability = Array.isArray(listing.availability) ? listing.availability : [];
  if (!usesNewAvailability(listing)) {
    const out: RangeIso[] = [];
    for (const range of availability) {
      if (!range?.start || !range?.end) continue;
      const startMs = Date.parse(range.start);
      const endMs = Date.parse(range.end);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
      out.push({ start: new Date(startMs).toISOString(), end: new Date(endMs).toISOString() });
    }
    for (const trip of trips) {
      if (!Number.isFinite(trip.startMs) || !Number.isFinite(trip.endMs)) continue;
      out.push({ start: new Date(trip.startMs).toISOString(), end: new Date(trip.endMs).toISOString() });
    }
    return out;
  }

  const tz = listingZone(listing);
  const out = ymdsToAvailabilityRanges(blockedYmdsFromAvailability(availability, tz), tz);
  for (const trip of trips) {
    if (!Number.isFinite(trip.startMs) || !Number.isFinite(trip.endMs)) continue;
    let endMs = trip.endMs;
    if (listing.turnoverMinutes === -1) {
      endMs = zonedWallTimeToUtc(nextYmd(ymdInZone(trip.endMs, tz)), 0, tz) - 60 * 1000;
    } else {
      endMs = trip.endMs + Math.max(0, Number(listing.turnoverMinutes) || 0) * 60 * 1000;
    }
    out.push({ start: new Date(trip.startMs).toISOString(), end: new Date(endMs).toISOString() });
  }
  return out;
}

export type CalendarTrip = {
  bookingId: string;
  guestFirstName: string;
  start: string;
  end: string;
  startMs: number;
  endMs: number;
  startTime?: string;
  endTime?: string;
  role: 'pickup' | 'return' | 'middle';
};

export type CalendarDay = {
  date: string;
  status: 'open' | 'blocked' | 'booked' | 'past';
  price: number | null;
  trips: CalendarTrip[];
};

export function calendarMonth(input: {
  listing: AvailabilityListing;
  month: string;
  todayYmd: string;
  price: number | null;
  dailyPrices?: Record<string, number> | null;
  trips: Array<OccupiedTrip & { id: string; guestFirstName: string }>;
}): CalendarDay[] {
  const [yearText, monthText] = input.month.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const count = new Date(year, month, 0).getDate();
  const tz = listingZone(input.listing);
  const blocked = new Set(blockedYmdsFromAvailability(input.listing.availability, tz));
  const days: CalendarDay[] = [];
  for (let day = 1; day <= count; day += 1) {
    const date = `${yearText}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const splitDays = input.listing.turnoverMinutes != null;
    const trips: CalendarTrip[] = [];
    for (const trip of input.trips) {
      const start = ymdInZone(trip.startMs, tz);
      const end = ymdInZone(trip.endMs, tz);
      if (date < start || date > end) continue;
      const role = date === start ? 'pickup' : date === end ? 'return' : 'middle';
      trips.push({
        bookingId: trip.id,
        guestFirstName: trip.guestFirstName,
        start,
        end,
        startMs: trip.startMs,
        endMs: trip.endMs,
        startTime: trip.startTime || '',
        endTime: trip.endTime || '',
        role,
      });
    }
    if (!splitDays && trips.some((trip) => trip.role === 'return')) {
      const returning = trips.filter((trip) => trip.role !== 'pickup');
      trips.splice(0, trips.length, ...(returning.length ? returning : trips.slice(0, 1)));
    }
    let status: CalendarDay['status'] = 'open';
    if (date < input.todayYmd) status = 'past';
    else if (trips.length) status = 'booked';
    else if (blocked.has(date)) status = 'blocked';
    days.push({
      date,
      status,
      price: status === 'open' ? (input.dailyPrices?.[date] ?? input.price) : null,
      trips,
    });
  }
  return days;
}

/**
 * Latest return instant for an extension. Null when the listing still uses
 * today's day-sized obstacles (the caller keeps extensionLimit).
 */
export function latestExtensionEndMs(
  listing: AvailabilityListing,
  currentEndMs: number,
  originalStartMs: number,
  trips: OccupiedTrip[],
  blockedYmds: string[],
): number | null {
  if (!usesNewAvailability(listing)) return null;
  const tz = listingZone(listing);
  let latest = Number.POSITIVE_INFINITY;
  const cap = listing.maxTripDays;
  if (cap != null && Number.isFinite(originalStartMs)) {
    latest = Math.min(latest, originalStartMs + cap * 24 * 60 * 60 * 1000);
  }
  for (const trip of trips) {
    // Earlier trips still open (overdue, or never closed) are not in the way of this return.
    if (trip.startMs < currentEndMs) continue;
    if (listing.turnoverMinutes === -1) {
      const dayBefore = previousYmd(ymdInZone(trip.startMs, tz));
      latest = Math.min(latest, zonedWallTimeToUtc(dayBefore, 23 * 60 + 59, tz));
    } else {
      const buffer = Math.max(0, Number(listing.turnoverMinutes) || 0) * 60 * 1000;
      latest = Math.min(latest, trip.startMs - buffer);
    }
  }
  for (const day of blockedYmds) {
    const start = zonedWallTimeToUtc(day, 0, tz);
    if (start > currentEndMs) latest = Math.min(latest, start - 60 * 1000);
  }
  if (!Number.isFinite(latest)) return null;
  return latest;
}

function previousYmd(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day - 1));
  return date.toISOString().slice(0, 10);
}

export type ExtensionCapResult = {
  maxExtraDays: number | null;
  limitLabel: string | null;
  /**
   * New availability settings only: the last instant the trip may run to (next trip's start less the
   * turnover buffer, a blocked day, or the longest trip). Booking the same dates as a new trip is allowed up
   * to exactly this instant, so an exact return time before it is available even when it is not a whole
   * number of days after the current return.
   */
  latestEndMs?: number | null;
  /** The longest-trip cap in days on its own (no calendar), to apply together with `latestEndMs`. */
  legacyMaxExtraDays?: number | null;
};

/**
 * Is this exact return available? The whole-day cap (`maxExtraDays`) is what the stepper offers; a return time
 * that is not a whole number of days later is also fine when it ends before `latestEndMs`, the same rule a new
 * booking on those dates follows.
 */
export function extensionEndAllowed(cap: ExtensionCapResult, extraDays: number, newEndMs: number): boolean {
  if (cap.maxExtraDays == null || extraDays <= cap.maxExtraDays) return true;
  const latest = cap.latestEndMs;
  if (latest == null || !Number.isFinite(latest) || newEndMs > latest) return false;
  return cap.legacyMaxExtraDays == null || extraDays <= cap.legacyMaxExtraDays;
}

/** Day-sized extension cap. New settings also stop at the turnover buffer. */
export function extensionCap(input: {
  listing: AvailabilityListing;
  currentEndMs: number;
  originalDays: number;
  originalStartMs: number;
  obstacles: ExtensionObstacle[];
  trips: OccupiedTrip[];
  blockedYmds: string[];
}): ExtensionCapResult {
  if (!usesNewAvailability(input.listing)) {
    return extensionLimit({
      currentEndMs: input.currentEndMs,
      originalDays: input.originalDays,
      longestTrip: input.listing.extras?.longestTrip,
      obstacles: input.obstacles,
    });
  }
  const legacy = extensionLimit({
    currentEndMs: input.currentEndMs,
    originalDays: input.originalDays,
    longestTrip: input.listing.maxTripDays ?? input.listing.extras?.longestTrip,
    obstacles: [],
  });
  const latest = latestExtensionEndMs(
    input.listing,
    input.currentEndMs,
    input.originalStartMs,
    input.trips,
    input.blockedYmds,
  );
  if (latest == null || latest === Number.POSITIVE_INFINITY) return legacy;
  const calendar = { latestEndMs: latest, legacyMaxExtraDays: legacy.maxExtraDays };
  if (latest <= input.currentEndMs) {
    return { maxExtraDays: 0, limitLabel: 'That return would run into the next trip', ...calendar };
  }
  const room = getTripBillingDays(input.currentEndMs, latest) - 1;
  if (legacy.maxExtraDays == null || room < legacy.maxExtraDays) {
    if (room < 1) return { maxExtraDays: 0, limitLabel: 'That return would run into the next trip', ...calendar };
    const lastDay = ymdInZone(input.currentEndMs + room * 24 * 60 * 60 * 1000, listingZone(input.listing));
    return { maxExtraDays: room, limitLabel: `Available until ${formatCivilDay(Date.parse(`${lastDay}T00:00:00Z`))}`, ...calendar };
  }
  return { ...legacy, ...calendar };
}

/** Same whole-day overlap checkout uses today. Exposed so the legacy test can pin it. */
export function legacyDayConflict(
  startMs: number,
  endMs: number,
  trips: OccupiedTrip[],
  availability: Array<{ start?: string; end?: string }> | null | undefined,
): boolean {
  const requested = toDayRangeMs(startMs, endMs);
  if (!requested) return true;
  const bookingHit = trips.some((trip) => {
    const existing = bookingDatesToDayRange({ start: trip.startMs, end: trip.endMs });
    return existing ? dayRangesOverlap(existing, requested) : false;
  });
  if (bookingHit) return true;
  const blocks = manualAvailabilityToDayRanges(availability);
  return blocks.some((block) => dayRangesOverlap(block, requested));
}

/** True when the searched days overlap a booked trip or a host block. */
export function listingBlockedForSearch(
  searchStartMs: number,
  searchEndMs: number,
  blocks: Array<{ start?: string; end?: string }>,
): boolean {
  const wanted = toDayRangeMs(searchStartMs, searchEndMs);
  if (!wanted) return false;
  return blocks.some((block) => {
    if (!block?.start || !block?.end) return false;
    const range = toDayRangeMs(Date.parse(block.start), Date.parse(block.end));
    return !!range && dayRangesOverlap(wanted, range);
  });
}

/**
 * True when a ride can't be booked for the searched window, using the same rules as booking:
 * new-availability rides compare real times (with turnover) and blocked days, older rides whole days.
 * When `searchGuestId` is set, that guest's own trip does not apply the turnover buffer.
 */
export function listingUnavailableForSearch(
  listing: AvailabilityListing,
  startMs: number,
  endMs: number,
  trips: OccupiedTrip[],
  blockedYmds: string[],
  legacyBlocks: Array<{ start?: string; end?: string }>,
  searchGuestId?: string | null,
): boolean {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return false;
  if (!usesNewAvailability(listing)) return listingBlockedForSearch(startMs, endMs, legacyBlocks);
  const tz = listingZone(listing);
  return (
    blockedDayHit(startMs, endMs, blockedYmds, tz) != null ||
    tripsConflict(startMs, endMs, trips, listing.turnoverMinutes, tz, searchGuestId) != null
  );
}
