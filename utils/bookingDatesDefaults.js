import { formatTripDateTime } from './guestBookingFormat';

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const DEFAULT_TRIP_DAY_SPAN = 6;

export function getTimeToMinutes(timeStr) {
  const [clock, ampmRaw] = String(timeStr).split(' ');
  const [hStr, mStr] = clock.split(':');
  const ampm = ampmRaw?.toUpperCase();
  let h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

export function timeStringFromMinutes(totalMins) {
  const capped = Math.min(Math.max(0, totalMins), 23 * 60 + 30);
  const h24 = Math.floor(capped / 60);
  const m = capped % 60;
  const hour12 = h24 % 12 || 12;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  const minStr = m === 0 ? '00' : String(m);
  return `${hour12}:${minStr} ${ampm}`;
}

/** Next 30-minute slot from now (e.g. 4:47 PM → 5:00 PM). */
export function defaultTripStartTime() {
  const now = new Date();
  const totalMins = now.getHours() * 60 + now.getMinutes();
  const rounded = Math.min(Math.ceil(totalMins / 30) * 30, 23 * 60 + 30);
  return timeStringFromMinutes(rounded);
}

function clockLabel(totalMins) {
  const mins = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const hour12 = h24 % 12 || 12;
  const ampm = h24 < 12 ? 'AM' : 'PM';
  const minStr = m === 0 ? '00' : String(m);
  return `${hour12}:${minStr} ${ampm}`;
}

function clockInstant(dayMs, timeStr) {
  const day = startOfDay(dayMs);
  if (Number.isNaN(day.getTime())) return NaN;
  return day.getTime() + getTimeToMinutes(timeStr || '12:00 AM') * 60 * 1000;
}

/** The next :00 or :30, rolling into tomorrow after 11:30 PM. */
function nextHalfHour(now) {
  const totalMins = now.getHours() * 60 + now.getMinutes();
  let rounded = Math.ceil(totalMins / 30) * 30;
  const day = startOfDay(now);
  if (rounded >= 24 * 60) {
    day.setDate(day.getDate() + 1);
    rounded -= 24 * 60;
  }
  return { at: day.getTime() + rounded * 60 * 1000, minutes: rounded };
}

/**
 * Saved search dates on Home and Where to.
 * A pickup that has passed moves to the next half hour and the return keeps
 * the same length. A range that has already ended is cleared.
 * @returns {object|null} the same object when nothing changed, or null when cleared
 */
export function refreshSearchDates(dates, now = new Date()) {
  if (!dates || dates.start == null || dates.end == null) return null;
  const pickup = clockInstant(dates.start, dates.startTime);
  const dropoff = clockInstant(dates.end, dates.endTime || dates.startTime);
  if (!Number.isFinite(pickup) || !Number.isFinite(dropoff)) return dates;
  const nowMs = now.getTime();
  if (dropoff < nowMs) return null;
  if (pickup >= nowMs) return dates;
  const slot = nextHalfHour(now);
  const newDrop = slot.at + (dropoff - pickup);
  const endDay = startOfDay(newDrop);
  const endMins = Math.round((newDrop - endDay.getTime()) / 60000);
  return {
    ...dates,
    start: startOfDay(slot.at).getTime(),
    end: endDay.getTime(),
    startTime: clockLabel(slot.minutes),
    endTime: clockLabel(endMins),
  };
}

/** The return clock matches pickup so a default range bills the days the guest picked. */
export function defaultTripEndTime(startTime = defaultTripStartTime()) {
  return startTime || defaultTripStartTime();
}

export function startOfDay(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Default guest trip: today through six days later, with current start/end times. */
export function createDefaultBookingDates({ tripDaySpan = DEFAULT_TRIP_DAY_SPAN } = {}) {
  const start = startOfDay(new Date());
  const end = startOfDay(new Date());
  end.setDate(end.getDate() + tripDaySpan);
  const startTime = defaultTripStartTime();
  return {
    start: start.getTime(),
    end: end.getTime(),
    startTime,
    endTime: defaultTripEndTime(startTime),
  };
}

export function resolveBookingDates(routeDates) {
  if (routeDates?.start != null && routeDates?.end != null) return routeDates;
  return createDefaultBookingDates();
}

export function formatVehicleDetailDateLine(timestamp, timeStr) {
  const { dateLine, timeLine } = formatTripDateTime(timestamp, timeStr);
  if (!dateLine) return '';
  return `${dateLine} - ${timeLine}`;
}

export function formatSearchDateRangeShort(bookingDates) {
  if (bookingDates?.start == null || bookingDates?.end == null) return '';
  const start = new Date(bookingDates.start);
  const end = new Date(bookingDates.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  return `${MONTH_NAMES_SHORT[start.getMonth()]} ${start.getDate()} - ${MONTH_NAMES_SHORT[end.getMonth()]} ${end.getDate()}`;
}

export function formatSearchDatesDetail(bookingDates) {
  if (bookingDates?.start == null || bookingDates?.end == null) return '';
  const start = new Date(bookingDates.start);
  const end = new Date(bookingDates.end);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  return `${MONTH_NAMES_SHORT[start.getMonth()]} ${start.getDate()}, ${bookingDates.startTime || defaultTripStartTime()} - ${MONTH_NAMES_SHORT[end.getMonth()]} ${end.getDate()}, ${bookingDates.endTime || defaultTripEndTime()}`;
}

export function isTodayDate(d) {
  if (!d) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}
