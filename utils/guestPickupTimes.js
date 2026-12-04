import moment from 'moment-timezone';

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

/** Calendar day of an instant in a named zone. */
export function formatZoneDate(ms, tz) {
  const zone = tz || deviceTimeZone();
  return moment.tz(ms, zone).format('MMM D');
}

/** Weekday, date and clock time of an instant in a named zone. */
export function formatZoneWhen(ms, tz) {
  const zone = tz || deviceTimeZone();
  const m = moment.tz(ms, zone);
  const monthShort = ZONE_MONTHS[m.month()];
  const day = m.date();
  return {
    weekday: ZONE_WEEKDAYS[m.day()],
    weekdayLong: ZONE_WEEKDAYS_LONG[m.day()],
    monthShort,
    monthUp: monthShort.toUpperCase(),
    day,
    time: m.format(m.minute() ? 'h:mm A' : 'h A'),
    dateLine: `${ZONE_WEEKDAYS[m.day()]}, ${monthShort} ${day}`,
  };
}

function zonedParts(ms, tz) {
  const m = moment.tz(ms, tz);
  return {
    year: m.year(),
    month: m.month() + 1,
    day: m.date(),
    minutes: m.hour() * 60 + m.minute(),
  };
}

/** UTC instant of a wall-clock time on the guest's picked calendar day, in the ride's zone. */
export function zonedWallMs(date, minutes, tz) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return moment.tz(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, 'YYYY-MM-DD HH:mm', tz).valueOf();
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
