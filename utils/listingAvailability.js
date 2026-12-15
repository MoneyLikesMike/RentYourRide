import { coversWholeDay, usesNewAvailability } from './guestPickupTimes';

/** Map calendar blocked ranges (ms timestamps) to API availability windows (ISO strings). */
export function calendarDataToApiRanges(calendarData) {
  const ranges = calendarData?.blockedRanges;
  if (!Array.isArray(ranges) || ranges.length === 0) return [];
  return ranges
    .filter((r) => r?.start != null && r?.end != null)
    .map((r) => ({
      start: new Date(r.start).toISOString(),
      end: new Date(r.end).toISOString(),
    }));
}

/** Map API availability to in-app calendarData shape. */
export function apiRangesToCalendarData(availability) {
  if (!Array.isArray(availability) || availability.length === 0) return null;
  const blockedRanges = availability
    .filter((r) => r?.start && r?.end)
    .map((r) => ({
      start: new Date(r.start).getTime(),
      end: new Date(r.end).getTime(),
    }));
  if (blockedRanges.length === 0) return null;
  return { blockedRanges };
}

/**
 * Host calendar shape for a server answer. Unlike apiRangesToCalendarData, an empty
 * answer is { blockedRanges: [] } (the host has no blocks), never null, so it can
 * replace a stale cached calendar.
 */
export function availabilityToCalendarData(availability) {
  return apiRangesToCalendarData(availability) ?? { blockedRanges: [] };
}

/**
 * Blocked dates to put in a create/patch body, or null to leave them out.
 * Step saves leave them out: a cached listing can still hold a block the host
 * removed, and sending it would bring that block back.
 */
export function availabilityForListingBody(draft, includeAvailability = false) {
  if (!includeAvailability) return null;
  const ranges =
    Array.isArray(draft?.availability) && draft.availability.length > 0
      ? draft.availability
      : calendarDataToApiRanges(draft?.calendarData);
  return ranges.length > 0 ? ranges : null;
}

/**
 * Guest/host calendar payload for a listing.
 * Prefer public calendarData/blockedRanges; fall back to host availability.
 */
export function resolveListingCalendarData(listing) {
  if (!listing || typeof listing !== 'object') return null;
  if (listing.calendarData?.blockedRanges?.length) return listing.calendarData;
  const fromBlocked = apiRangesToCalendarData(listing.blockedRanges);
  if (fromBlocked) return fromBlocked;
  return apiRangesToCalendarData(listing.availability);
}

const startOfLocalDayMs = (value) => {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/** Inclusive day-range overlap (same semantics as CalendarScreen / Nest booking checks). */
export function dayRangesOverlapMs(aStart, aEnd, bStart, bEnd) {
  const aS = startOfLocalDayMs(aStart);
  const aE = startOfLocalDayMs(aEnd);
  const bS = startOfLocalDayMs(bStart);
  const bE = startOfLocalDayMs(bEnd);
  if (aS == null || aE == null || bS == null || bE == null) return false;
  const aLo = Math.min(aS, aE);
  const aHi = Math.max(aS, aE);
  const bLo = Math.min(bS, bE);
  const bHi = Math.max(bS, bE);
  return aLo <= bHi && bLo <= aHi;
}

/**
 * True when guest bookingDates overlap any host blocked range on the listing.
 *
 * With the newer availability rules (`rulesListing` uses hours, notice or turnover) a blocked stretch
 * only takes a day away when it covers that whole day, so a guest can start on the day another trip
 * (their own included) ends. This is the same rule the calendar uses when picking, and the server
 * uses when pricing the booking, so the three never disagree.
 */
export function bookingOverlapsListingBlocks(bookingDates, listingOrCalendarData, rulesListing = null) {
  if (bookingDates?.start == null || bookingDates?.end == null) return false;
  const calendarData = resolveListingCalendarData(listingOrCalendarData);
  const ranges = calendarData?.blockedRanges;
  if (!Array.isArray(ranges) || ranges.length === 0) return false;
  const rules = rulesListing || (listingOrCalendarData?.id != null ? listingOrCalendarData : null);
  if (usesNewAvailability(rules)) {
    const first = Math.min(bookingDates.start, bookingDates.end);
    const last = Math.max(bookingDates.start, bookingDates.end);
    return ranges.some((r) => {
      const range = { start: r.start, end: r.end };
      const day = new Date(first);
      day.setHours(0, 0, 0, 0);
      let guard = 0;
      while (day.getTime() <= last && guard < 4000) {
        if (coversWholeDay(new Date(day), range, rules.timeZone || undefined)) return true;
        day.setDate(day.getDate() + 1);
        guard += 1;
      }
      return false;
    });
  }
  return ranges.some((r) => dayRangesOverlapMs(bookingDates.start, bookingDates.end, r.start, r.end));
}

export function buildListingAvailabilityPatch({
  advanceNotice,
  shortestTrip,
  longestTrip,
  dailyKm,
  existingExtras,
}) {
  return {
    instantBooking: advanceNotice === 'Instant booking',
    dailyKm: dailyKm || null,
    extras: {
      ...(existingExtras && typeof existingExtras === 'object' ? existingExtras : {}),
      advanceNotice: advanceNotice || '',
      shortestTrip: shortestTrip || '',
      longestTrip: longestTrip || '',
    },
  };
}
