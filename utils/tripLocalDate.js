const DEFAULT_TZ = 'America/Winnipeg';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_UP = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const YMD = /^\d{4}-\d{2}-\d{2}$/;

function weekdayFromWall(wall, width = 'short') {
  return new Intl.DateTimeFormat('en-US', { weekday: width, timeZone: 'UTC' }).format(
    new Date(Date.UTC(wall.y, wall.m - 1, wall.d)),
  );
}

export function rideTimeZone(bookingDates, listing) {
  const tz = bookingDates?.timeZone || listing?.timeZone;
  return typeof tz === 'string' && tz.trim() ? tz.trim() : DEFAULT_TZ;
}

function partsInZone(ms, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(ms));
  const get = (type) => Number(parts.find((part) => part.type === type)?.value);
  const y = get('year');
  const m = get('month');
  const d = get('day');
  if (!y || !m || !d) return null;
  return { y, m, d };
}

/** Calendar day of the trip in the ride's time zone. Saved wall time is the source of truth. */
export function tripWallDate(bookingDates, which, listing) {
  const dateKey = which === 'end' ? 'endDate' : 'startDate';
  const raw = bookingDates?.[dateKey];
  if (typeof raw === 'string' && YMD.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    if (y && m && d) return { y, m, d };
  }
  const ms = Number(bookingDates?.[which === 'end' ? 'end' : 'start']);
  return Number.isFinite(ms) ? partsInZone(ms, rideTimeZone(bookingDates, listing)) : null;
}

function weekdayOf(wall) {
  return weekdayFromWall(wall, 'long');
}

function clockOf(bookingDates, listing, which) {
  const override = which === 'end' ? bookingDates?.endTime : bookingDates?.startTime;
  if (typeof override === 'string' && override.trim()) return override.trim();
  const ms = Number(bookingDates?.[which === 'end' ? 'end' : 'start']);
  if (!Number.isFinite(ms)) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: rideTimeZone(bookingDates, listing),
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}


export function tripWallMoment(bookingDates, which, listing) {
  const wall = tripWallDate(bookingDates, which, listing);
  if (!wall) return null;
  const monthShort = MONTHS[wall.m - 1];
  return {
    y: wall.y,
    m: wall.m,
    d: wall.d,
    day: wall.d,
    monthShort,
    monthUp: MONTHS_UP[wall.m - 1],
    weekday: weekdayFromWall(wall, 'short'),
    weekdayLong: weekdayFromWall(wall, 'long'),
    time: clockOf(bookingDates, listing, which),
    dateLine: `${weekdayFromWall(wall, 'short')}, ${monthShort} ${wall.d}`,
  };
}

/** "Nov 29, 10:00 AM" for the agreement's return row. */
export function formatReturnClock(bookingDates, listing) {
  const end = tripWallDate(bookingDates, 'end', listing);
  if (!end) return '';
  const time = clockOf(bookingDates, listing, 'end');
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(end.y, end.m - 1, end.d)),
  );
  const date = `${weekday}, ${MONTHS[end.m - 1]} ${end.d}`;
  return time ? `${date}, ${time}` : date;
}

/** "Sunday, Nov 29 · 10:00 AM" for the trip-started line. */
export function formatReturnMoment(bookingDates, listing) {
  const end = tripWallDate(bookingDates, 'end', listing);
  if (!end) return '';
  const time = clockOf(bookingDates, listing, 'end');
  const date = `${weekdayOf(end)}, ${MONTHS[end.m - 1]} ${end.d}`;
  return time ? `${date} · ${time}` : date;
}

export function formatTripRangeShort(bookingDates, listing) {
  const start = tripWallDate(bookingDates, 'start', listing);
  const end = tripWallDate(bookingDates, 'end', listing);
  if (!start || !end) return '';
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

export function tripStartLabel(bookingDates, listing) {
  const start = tripWallDate(bookingDates, 'start', listing);
  if (!start) return null;
  return {
    month: MONTHS_UP[start.m - 1],
    monthTitle: MONTHS[start.m - 1],
    day: start.d,
  };
}
