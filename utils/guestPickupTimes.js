/** Times a guest can pick once a listing has the new hours, notice and turnover. */

const WEEKDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function usesNewAvailability(listing) {
  if (!listing) return false;
  return listing.hours != null
    || listing.noticeMinutes != null
    || listing.turnoverMinutes != null
    || listing.minTripDays != null
    || listing.maxTripDays != null;
}

export function labelToMinutes(label) {
  const match = String(label || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === 'PM') hour += 12;
  return hour * 60 + Number(match[2]);
}

function zoneOffsetMinutes(ms, tz) {
  const year = new Date(ms).getUTCFullYear();
  const nthSunday = (monthIndex, n) => {
    const first = new Date(Date.UTC(year, monthIndex, 1));
    const date = 1 + ((7 - first.getUTCDay()) % 7) + (n - 1) * 7;
    return Date.UTC(year, monthIndex, date, 8);
  };
  const dst = ms >= nthSunday(2, 2) && ms < nthSunday(10, 1);
  if (tz === 'America/Regina') return -6 * 60;
  if (tz === 'America/Toronto' || tz === 'America/Iqaluit') return (dst ? -4 : -5) * 60;
  if (tz === 'America/Edmonton' || tz === 'America/Yellowknife') return (dst ? -6 : -7) * 60;
  if (tz === 'America/Vancouver') return (dst ? -7 : -8) * 60;
  if (tz === 'America/Halifax' || tz === 'America/Moncton') return (dst ? -3 : -4) * 60;
  return (dst ? -5 : -6) * 60;
}

export function deviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Winnipeg';
  } catch {
    return 'America/Winnipeg';
  }
}

const ZONE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ZONE_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ZONE_WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Calendar day of an instant in a named zone. Hermes ignores Intl timeZone, so the offset is applied by hand. */
export function formatZoneDate(ms, tz) {
  const zone = tz || deviceTimeZone();
  const shifted = new Date(ms + zoneOffsetMinutes(ms, zone) * 60 * 1000);
  return `${ZONE_MONTHS[shifted.getUTCMonth()]} ${shifted.getUTCDate()}`;
}

/** Weekday, date and clock time of an instant in a named zone. */
export function formatZoneWhen(ms, tz) {
  const zone = tz || deviceTimeZone();
  const shifted = new Date(ms + zoneOffsetMinutes(ms, zone) * 60 * 1000);
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const hour12 = hour % 12 || 12;
  const suffix = hour < 12 ? 'AM' : 'PM';
  const time = minute ? `${hour12}:${String(minute).padStart(2, '0')} ${suffix}` : `${hour12} ${suffix}`;
  const monthShort = ZONE_MONTHS[shifted.getUTCMonth()];
  const day = shifted.getUTCDate();
  return {
    weekday: ZONE_WEEKDAYS[shifted.getUTCDay()],
    weekdayLong: ZONE_WEEKDAYS_LONG[shifted.getUTCDay()],
    monthShort,
    monthUp: monthShort.toUpperCase(),
    day,
    time,
    dateLine: `${ZONE_WEEKDAYS[shifted.getUTCDay()]}, ${monthShort} ${day}`,
  };
}

function zonedParts(ms, tz) {
  const shifted = new Date(ms + zoneOffsetMinutes(ms, tz) * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** UTC instant of a wall-clock time on the guest's picked calendar day, in the ride's zone. */
export function zonedWallMs(date, minutes, tz) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const wall = Date.UTC(year, month, day, hour, minute);
  const utc = wall - zoneOffsetMinutes(wall, tz) * 60 * 1000;
  return wall - zoneOffsetMinutes(utc, tz) * 60 * 1000;
}

function parseWindow(window) {
  if (!window?.from || !window?.until) return null;
  const [fh, fm] = String(window.from).split(':').map(Number);
  const [uh, um] = String(window.until).split(':').map(Number);
  if (![fh, fm, uh, um].every(Number.isFinite)) return null;
  return { from: fh * 60 + fm, until: uh * 60 + um };
}

function within(minutes, window) {
  if (!window) return false;
  if (window.until < window.from) return minutes >= window.from || minutes <= window.until;
  return minutes >= window.from && minutes <= window.until;
}

function windowFor(listing, date, kind) {
  const hours = listing?.hours;
  if (!hours || hours.mode === '24h') return { from: 0, until: 23 * 60 + 59 };
  if (hours.mode === 'byDay') return parseWindow(hours.byDay?.[WEEKDAY[date.getDay()]]);
  const picked = kind === 'return' ? (hours.return || hours.pickup) : hours.pickup;
  return parseWindow(picked);
}

export function dayClosed(listing, date) {
  if (!usesNewAvailability(listing) || !listing?.hours || listing.hours.mode !== 'byDay' || !date) return false;
  return !parseWindow(listing.hours.byDay?.[WEEKDAY[date.getDay()]]);
}

export function coversWholeDay(date, range, tz = 'America/Winnipeg') {
  if (!date || !range?.start || !range?.end) return false;
  const start = range.start instanceof Date ? range.start.getTime() : Date.parse(range.start);
  const end = range.end instanceof Date ? range.end.getTime() : Date.parse(range.end);
  const dayStart = zonedWallMs(date, 0, tz);
  const dayEnd = zonedWallMs(date, 23 * 60 + 59, tz);
  return start <= dayStart && end >= dayEnd;
}

function earliestPickupMs(now, noticeMinutes, tz) {
  const notice = Number(noticeMinutes) || 0;
  const step = notice <= 0 ? 15 : 30;
  const target = now.getTime() + Math.max(0, notice) * 60 * 1000;
  const parts = zonedParts(target, tz);
  const rem = parts.minutes % step;
  if (rem === 0) return target;
  return zonedWallMs(new Date(parts.year, parts.month - 1, parts.day), parts.minutes + (step - rem), tz);
}

function quarterHourLabels() {
  const opts = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += 15) {
    const hour24 = Math.floor(minutes / 60);
    const minute = minutes % 60;
    const hour12 = hour24 % 12 || 12;
    opts.push(`${hour12}:${String(minute).padStart(2, '0')} ${hour24 < 12 ? 'AM' : 'PM'}`);
  }
  return opts;
}

const ZONE_ABBR = {
  'America/Winnipeg': 'CT',
  'America/Regina': 'CT',
  'America/Chicago': 'CT',
  'America/Toronto': 'ET',
  'America/Iqaluit': 'ET',
  'America/New_York': 'ET',
  'America/Edmonton': 'MT',
  'America/Yellowknife': 'MT',
  'America/Denver': 'MT',
  'America/Vancouver': 'PT',
  'America/Los_Angeles': 'PT',
  'America/Halifax': 'AT',
  'America/Moncton': 'AT',
  'America/St_Johns': 'NT',
};

/** Shown when the phone's zone is not the ride's zone. */
export function listingTimeNote(listing) {
  const tz = listing?.timeZone || '';
  if (!tz) return '';
  let device = '';
  try {
    device = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    device = '';
  }
  if (device === tz) return '';
  const city = String(listing?.city || 'Winnipeg').split(',')[0].trim() || 'Winnipeg';
  const abbr = ZONE_ABBR[tz] || 'CT';
  return `Times are in ${city} time (${abbr})`;
}

export function nearestAllowedTime(current, slots) {
  if (!slots?.length) return current;
  if (slots.includes(current)) return current;
  const currentMin = labelToMinutes(current);
  if (currentMin == null) return slots[0];
  return slots.reduce((best, label) => (
    Math.abs(labelToMinutes(label) - currentMin) < Math.abs(labelToMinutes(best) - currentMin) ? label : best
  ), slots[0]);
}

export function offeredTimes({
  listing,
  date,
  kind = 'pickup',
  now = new Date(),
  blockedRanges = [],
  times,
}) {
  if (!date) return [];
  const tz = listing?.timeZone || 'America/Winnipeg';
  if (!usesNewAvailability(listing)) return times;
  const window = windowFor(listing, date, kind);
  if (!window) return [];
  const step = Number(listing?.noticeMinutes) > 0 ? 30 : 15;
  const choices = step === 30 ? times : quarterHourLabels();
  const earliest = kind === 'pickup' ? earliestPickupMs(now, listing.noticeMinutes, tz) : 0;
  return choices.filter((label) => {
    const minutes = labelToMinutes(label);
    if (minutes == null || !within(minutes, window)) return false;
    const ms = zonedWallMs(date, minutes, tz);
    if (kind === 'pickup' && ms < earliest) return false;
    const blocked = blockedRanges.some((range) => {
      const start = range.start instanceof Date ? range.start.getTime() : Date.parse(range.start);
      const end = range.end instanceof Date ? range.end.getTime() : Date.parse(range.end);
      return ms >= start && ms < end;
    });
    return !blocked;
  });
}
