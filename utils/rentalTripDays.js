const MS_PER_DAY = 24 * 60 * 60 * 1000;
const GRACE_MS = 60 * 60 * 1000;

/**
 * Billable trip length in whole days. Same rule as the API.
 * A leftover of up to one hour stays in the last full day.
 */
export function getTripBillingDays(start, end) {
  if (start == null || end == null) return 0;
  const a = start instanceof Date ? start : new Date(start);
  const b = end instanceof Date ? end : new Date(end);
  const startMs = a.getTime();
  const endMs = b.getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return 0;
  const ms = Math.abs(endMs - startMs);
  const full = Math.floor(ms / MS_PER_DAY);
  const extra = ms - full * MS_PER_DAY;
  const days = extra > GRACE_MS ? full + 1 : full;
  return Math.max(1, days);
}

const warnedTripDays = new Set();

/** Booked return, including an approved extension. Check-out time is not used. */
function bookedEndMs(booking) {
  let end = Number(booking?.bookingDates?.end ?? booking?.end);
  const extensions = [
    ...(Array.isArray(booking?.extensions) ? booking.extensions : []),
    ...(booking?.extension ? [booking.extension] : []),
  ];
  extensions.forEach((ext) => {
    if (String(ext?.status || '') !== 'approved') return;
    const next = Number(ext.newEndMs);
    if (Number.isFinite(next) && (!Number.isFinite(end) || next > end)) end = next;
  });
  return end;
}

/** Dev-only. Warn when the saved day count disagrees with the booked pickup and return. */
export function warnIfSavedDaysDrift(booking) {
  if (typeof __DEV__ === 'undefined' || !__DEV__ || !booking) return;
  const saved = Math.round(Number(booking.pricing?.tripDays));
  const start = Number(booking.bookingDates?.start ?? booking.start);
  const end = bookedEndMs(booking);
  if (!Number.isFinite(saved) || saved < 1 || !Number.isFinite(start) || !Number.isFinite(end)) return;
  const live = getTripBillingDays(start, end);
  if (!live || live === saved) return;
  const key = `${booking.id}:${saved}:${live}`;
  if (warnedTripDays.has(key)) return;
  warnedTripDays.add(key);
  console.warn(
    `[trip-days] ${String(booking.id || '').slice(0, 8)} is saved as ${saved} days but the booked pickup to return is ${live} days`,
  );
}

/** Days for a saved booking, from pickup to return. Falls back to the stored count. */
export function bookingBillingDays(booking) {
  const start = Number(booking?.bookingDates?.start);
  const end = Number(booking?.bookingDates?.end);
  if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
    return getTripBillingDays(start, end);
  }
  const saved = Number(booking?.pricing?.tripDays);
  return Number.isFinite(saved) && saved > 0 ? Math.max(1, Math.round(saved)) : 1;
}

/** Put a "9:00 AM" label onto a calendar day. Unrecognised labels leave the date as it is. */
export function applyWallTime(dateOrMs, timeLabel) {
  const base = dateOrMs instanceof Date ? new Date(dateOrMs.getTime()) : new Date(dateOrMs);
  if (!Number.isFinite(base.getTime())) return base;
  const match = String(timeLabel || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return base;
  let hours = Number(match[1]) % 12;
  if (String(match[3]).toUpperCase() === 'PM') hours += 12;
  base.setHours(hours, Number(match[2]), 0, 0);
  return base;
}

/** Billable days for a picked range, including the pickup and return times. */
export function selectionBillingDays(start, end, startTime, endTime) {
  return getTripBillingDays(applyWallTime(start, startTime), applyWallTime(end, endTime));
}
