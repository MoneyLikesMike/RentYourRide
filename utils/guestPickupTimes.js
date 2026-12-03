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

function pad(value) {
  return String(value).padStart(2, '0');
}

function ymd(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function zonedParts(ms, tz) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const num = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { year: num('year'), month: num('month'), day: num('day'), minutes: num('hour') * 60 + num('minute') };
}

/** UTC instant of a wall-clock time on the guest's picked calendar day, in the ride's zone. */
export function zonedWallMs(date, minutes, tz) {
  const key = ymd(date);
  const [year, month, day] = key.split('-').map(Number);
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const shown = zonedParts(guess, tz);
  const shownUtc = Date.UTC(shown.year, shown.month - 1, shown.day, Math.floor(shown.minutes / 60), shown.minutes % 60);
  return guess - (shownUtc - guess);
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
  if (notice <= 0) return now.getTime();
  const target = now.getTime() + notice * 60 * 1000;
  const parts = zonedParts(target, tz);
  const rem = parts.minutes % 30;
  if (rem === 0) return target;
  return target + (30 - rem) * 60 * 1000;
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
  const earliest = kind === 'pickup' ? earliestPickupMs(now, listing.noticeMinutes, tz) : 0;
  return times.filter((label) => {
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
