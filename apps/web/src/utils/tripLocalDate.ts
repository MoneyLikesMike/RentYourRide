/** Trip days and clocks in the ride's time zone (port of the app's utils/tripLocalDate.js). */

const DEFAULT_TZ = 'America/Winnipeg';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_UP = MONTHS.map((m) => m.toUpperCase());
const YMD = /^\d{4}-\d{2}-\d{2}$/;

export type Wall = { y: number; m: number; d: number };
type Dates = Record<string, any> | null | undefined;
type Listing = Record<string, any> | null | undefined;

function weekdayFromWall(wall: Wall, width: 'short' | 'long' = 'short'): string {
  return new Intl.DateTimeFormat('en-US', { weekday: width, timeZone: 'UTC' }).format(
    new Date(Date.UTC(wall.y, wall.m - 1, wall.d)),
  );
}

export function rideTimeZone(bookingDates: Dates, listing?: Listing): string {
  const tz = bookingDates?.timeZone || listing?.timeZone;
  return typeof tz === 'string' && tz.trim() ? tz.trim() : DEFAULT_TZ;
}

export function partsInZone(ms: number, tz: string): Wall | null {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const y = get('year');
  const m = get('month');
  const d = get('day');
  if (!y || !m || !d) return null;
  return { y, m, d };
}

/** Calendar day of the trip in the ride's time zone. Saved wall time is the source of truth. */
export function tripWallDate(bookingDates: Dates, which: 'start' | 'end', listing?: Listing): Wall | null {
  const raw = bookingDates?.[which === 'end' ? 'endDate' : 'startDate'];
  if (typeof raw === 'string' && YMD.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    if (y && m && d) return { y, m, d };
  }
  const value = bookingDates?.[which];
  const ms = value == null || value === '' ? NaN : Number(value);
  return Number.isFinite(ms) ? partsInZone(ms, rideTimeZone(bookingDates, listing)) : null;
}

export function clockOf(bookingDates: Dates, listing: Listing, which: 'start' | 'end'): string {
  const override = which === 'end' ? bookingDates?.endTime : bookingDates?.startTime;
  if (typeof override === 'string' && override.trim()) return override.trim();
  const value = bookingDates?.[which];
  const ms = value == null || value === '' ? NaN : Number(value);
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: rideTimeZone(bookingDates, listing),
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

export function tripWallMoment(bookingDates: Dates, which: 'start' | 'end', listing?: Listing) {
  const wall = tripWallDate(bookingDates, which, listing);
  if (!wall) return null;
  const monthShort = MONTHS[wall.m - 1];
  return {
    ...wall,
    monthShort,
    monthUp: MONTHS_UP[wall.m - 1],
    weekday: weekdayFromWall(wall, 'short'),
    weekdayLong: weekdayFromWall(wall, 'long'),
    time: clockOf(bookingDates, listing, which),
    dateLine: `${weekdayFromWall(wall, 'short')}, ${monthShort} ${wall.d}`,
  };
}

/** "Sun, Nov 29, 10:00 AM" for the agreement's return row. */
export function formatReturnClock(bookingDates: Dates, listing?: Listing): string {
  const end = tripWallDate(bookingDates, 'end', listing);
  if (!end) return '';
  const time = clockOf(bookingDates, listing, 'end');
  const date = `${weekdayFromWall(end)}, ${MONTHS[end.m - 1]} ${end.d}`;
  return time ? `${date}, ${time}` : date;
}

/** "Sunday, Nov 29 · 10:00 AM" for the trip-started line. */
export function formatReturnMoment(bookingDates: Dates, listing?: Listing): string {
  const end = tripWallDate(bookingDates, 'end', listing);
  if (!end) return '';
  const time = clockOf(bookingDates, listing, 'end');
  const date = `${weekdayFromWall(end, 'long')}, ${MONTHS[end.m - 1]} ${end.d}`;
  return time ? `${date} · ${time}` : date;
}

export function formatTripRangeShort(bookingDates: Dates, listing?: Listing): string {
  const start = tripWallDate(bookingDates, 'start', listing);
  const end = tripWallDate(bookingDates, 'end', listing);
  if (!start || !end) return '';
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

/** "Sat, Nov 27 · 10:00 AM" for any instant in the ride's zone. */
export function formatZoneMoment(ms: number, tz: string): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const wall = partsInZone(ms, tz);
  if (!wall) return '';
  const time = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
  return `${weekdayFromWall(wall)}, ${MONTHS[wall.m - 1]} ${wall.d} · ${time}`;
}

/** "10:00 AM" in the ride's zone. */
export function formatZoneClock(ms: number, tz: string): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
}

/** "Nov 29" in the ride's zone. */
export function formatZoneDay(ms: number, tz: string): string {
  const wall = Number.isFinite(ms) && ms > 0 ? partsInZone(ms, tz) : null;
  return wall ? `${MONTHS[wall.m - 1]} ${wall.d}` : '';
}

export function tripStartLabel(bookingDates: Dates, listing?: Listing) {
  const start = tripWallDate(bookingDates, 'start', listing);
  if (!start) return null;
  return { month: MONTHS_UP[start.m - 1], monthTitle: MONTHS[start.m - 1], day: start.d };
}
