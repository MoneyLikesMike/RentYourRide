import { tripWallDate } from './tripLocalDate';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function ordinal(n) {
  const j = n % 10;
  const k = n % 100;
  if (j === 1 && k !== 11) return `${n}st`;
  if (j === 2 && k !== 12) return `${n}nd`;
  if (j === 3 && k !== 13) return `${n}rd`;
  return `${n}th`;
}

export function formatCardDateRange(bookingDates) {
  const start = tripWallDate(bookingDates, 'start');
  const end = tripWallDate(bookingDates, 'end');
  if (!start || !end) return '';
  const startStr = formatBookingLine(start, bookingDates, 'start');
  const endStr = formatBookingLine(end, bookingDates, 'end');
  return `From ${startStr} - ${endStr}`;
}

function formatBookingLine(wall, bookingDates, which) {
  const mon = MONTHS[wall.m - 1];
  const day = ordinal(wall.d);
  const override = which === 'end' ? bookingDates?.endTime : bookingDates?.startTime;
  if (override && typeof override === 'string' && override.trim()) {
    return `${mon} ${day} ${override.replace(/\s/g, '')}`;
  }
  const ms = Number(bookingDates?.[which === 'end' ? 'end' : 'start']);
  if (!Number.isFinite(ms)) return `${mon} ${day}`;
  const tz = bookingDates?.timeZone || 'America/Winnipeg';
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(ms));
  const hour = parts.find((part) => part.type === 'hour')?.value || '';
  const minute = parts.find((part) => part.type === 'minute')?.value || '00';
  const dayPeriod = (parts.find((part) => part.type === 'dayPeriod')?.value || '').toUpperCase();
  return `${mon} ${day} ${hour}:${minute}${dayPeriod}`;
}

/** Check-in intro line, e.g. "Jan 26th, 2019 - 9:00 AM" */
export function formatCheckInTripStart(bookingDates) {
  const start = bookingDates?.start;
  if (start == null) return '';
  const d = new Date(start);
  if (Number.isNaN(d.getTime())) return '';
  const mon = MONTHS[d.getMonth()];
  const day = ordinal(d.getDate());
  const year = d.getFullYear();
  let timePart = '';
  if (bookingDates?.startTime && typeof bookingDates.startTime === 'string') {
    timePart = bookingDates.startTime.replace(/\s/g, '');
  } else {
    let hours = d.getHours();
    const minutes = d.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const minP = minutes < 10 ? `0${minutes}` : `${minutes}`;
    timePart = `${hours}:${minP}${ampm}`;
  }
  return `${mon} ${day}, ${year} - ${timePart}`;
}

/** Trip end line for checkout intro, e.g. "Mar 31st, 2026 - 10:30PM" (same shape as formatCheckInTripStart). */
export function formatCheckInTripEnd(bookingDates) {
  const end = bookingDates?.end;
  if (end == null) return '';
  const d = new Date(end);
  if (Number.isNaN(d.getTime())) return '';
  const mon = MONTHS[d.getMonth()];
  const day = ordinal(d.getDate());
  const year = d.getFullYear();
  let timePart = '';
  if (bookingDates?.endTime && typeof bookingDates.endTime === 'string') {
    timePart = bookingDates.endTime.replace(/\s/g, '');
  } else {
    let hours = d.getHours();
    const minutes = d.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const minP = minutes < 10 ? `0${minutes}` : `${minutes}`;
    timePart = `${hours}:${minP}${ampm}`;
  }
  return `${mon} ${day}, ${year} - ${timePart}`;
}

export function formatTripDateTime(ts, timeFallback, dateFallback) {
  if (ts == null || ts === '') return { dateLine: '', timeLine: '' };
  let ms = ts;
  if (typeof ts === 'string') {
    const t = ts.trim();
    if (/^\d+$/.test(t)) {
      ms = Number(t);
    } else {
      ms = t;
    }
  }
  const d = new Date(ms);
  if (Number.isNaN(d.getTime()) && !(typeof dateFallback === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateFallback))) return { dateLine: '', timeLine: '' };
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  let dateLine = '';
  if (typeof dateFallback === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateFallback)) {
    const [year, month, day] = dateFallback.split('-').map(Number);
    dateLine = `${months[month - 1]} ${ordinal(day).toUpperCase()}, ${year}`;
  } else {
    const dayOrd = ordinal(d.getDate());
    dateLine = `${months[d.getMonth()]} ${dayOrd.toUpperCase()}, ${d.getFullYear()}`;
  }
  let hours = d.getHours();
  const minutes = d.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const minP = minutes < 10 ? `0${minutes}` : `${minutes}`;
  const fromClock = `${hours}:${minP} ${ampm}`;
  /** Booked trip times from calendar (startTime / endTime strings); ignore empty / whitespace */
  let booked = '';
  if (typeof timeFallback === 'string' && timeFallback.trim()) {
    booked = timeFallback.trim();
  }
  const timeLine = booked || fromClock;
  return { dateLine, timeLine };
}
