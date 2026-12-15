/** Host request and booking copy (port of the app's utils/hostTripCopy.js and hostEarnLines.js). */
import { getHostEarningsBreakdown } from './hostBookingEarnings';
import { bookingServiceFeeRate, serviceFeeOfDailyRateDetail } from './serviceFeeRateLabel';
import { tripWallMoment } from './tripLocalDate';
import { moneyLabel, tripCharge } from './tripMoney';
import type { Trip } from './tripsList';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const BLOCKING = new Set(['pending_host', 'confirmed', 'checkin_pending', 'active', 'extended', 'extension_pending', 'checkout_pending']);

function zoneWhen(ms: number, timeZone?: string) {
  const d = new Date(ms);
  const tz = timeZone || 'America/Winnipeg';
  const get = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: tz, ...o }).format(d);
  const monthShort = get({ month: 'short' });
  return {
    monthShort,
    monthUp: monthShort.toUpperCase(),
    day: Number(get({ day: 'numeric' })),
    time: get({ hour: 'numeric', minute: '2-digit' }),
    weekday: get({ weekday: 'short' }),
    weekdayLong: get({ weekday: 'long' }),
  };
}

function firstName(booking: Trip | null | undefined, fallback = 'Guest'): string {
  return String(booking?.guestName || fallback).trim().split(' ')[0] || fallback;
}

export type HostEarnLine = { label: string; detail?: string; amount: string };

/** Receipt rows for the host. The daily line is the rate times the days, before any weekly discount. */
export function hostEarnLines(booking: Trip): { lines: HostEarnLine[]; net: number; days: number; rate: number } {
  const charge = tripCharge(booking);
  const earned = getHostEarningsBreakdown(booking);
  const lines: HostEarnLine[] = [
    { label: `$${Math.round(charge.rate)} × ${charge.days} day${charge.days === 1 ? '' : 's'}`, amount: moneyLabel(charge.base) },
  ];
  if (charge.savings > 0) lines.push({ label: `${charge.discountKind} discount`, amount: `−${moneyLabel(charge.savings)}` });
  lines.push({
    label: 'Service fee',
    detail: serviceFeeOfDailyRateDetail(bookingServiceFeeRate(booking)),
    amount: `−${moneyLabel(earned.serviceFee)}`,
  });
  let first = true;
  for (const extra of Array.isArray(booking?.extras) ? (booking.extras as Array<Record<string, any>>) : []) {
    const amount = Number(extra?.amount);
    if (!(amount > 0)) continue;
    lines.push({ label: extra.label || extra.name || 'Extra', detail: first ? 'Extras are paid to you in full' : undefined, amount: moneyLabel(amount) });
    first = false;
  }
  const pricing: Record<string, any> = booking?.pricing || {};
  const delivery = Number(pricing.selectedDeliveryFee || pricing.deliveryFee || 0);
  if (delivery > 0) lines.push({ label: 'Delivery, both ways', amount: moneyLabel(delivery) });
  return { lines, net: earned.net, days: charge.days, rate: charge.rate };
}

function bookingSpan(booking: Trip) {
  const dates: Record<string, any> = booking?.bookingDates || {};
  const startMs = Number(dates.start);
  const endMs = Number(dates.end);
  if (!startMs || !endMs) return null;
  const tz = dates.timeZone;
  const sw = tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot);
  const start = sw ? { monthShort: sw.monthShort, monthUp: sw.monthUp, day: sw.d } : zoneWhen(startMs, tz);
  const days: number[] = [];
  for (let t = startMs; t <= endMs && days.length < 16; t += 6 * 3600000) {
    const part = zoneWhen(t, tz);
    if (part.monthUp === start.monthUp && !days.includes(part.day)) days.push(part.day);
  }
  if (!days.length) days.push(start.day);
  return { days, start };
}

export function blockedChip(booking: Trip): string {
  const span = bookingSpan(booking);
  if (!span) return '';
  const first = span.days[0];
  const last = span.days[span.days.length - 1];
  return first === last ? `${span.start.monthShort} ${first} blocked` : `${span.start.monthShort} ${first} – ${last} blocked`;
}

export type CalendarFit = { kind: 'free' | 'conflict' | 'turnover'; text: string };

export function calendarFit(booking: Trip, others: Trip[]): CalendarFit {
  const start = Number(booking?.bookingDates?.start);
  const end = Number(booking?.bookingDates?.end);
  const tz = booking?.bookingDates?.timeZone;
  if (!start || !end) return { kind: 'free', text: 'Your calendar is free' };
  const rows = (others || []).filter(
    (row) => row && row.id !== booking.id && String(row.listingId) === String(booking.listingId) && BLOCKING.has(String(row.status || '')),
  );
  const conflict = rows.find((row) => {
    const s = Number(row.bookingDates?.start);
    const e = Number(row.bookingDates?.end);
    return s && e && start < e && end > s;
  });
  if (conflict) {
    const from = tripWallMoment(conflict.bookingDates, 'start', conflict.listingSnapshot);
    const to = tripWallMoment(conflict.bookingDates, 'end', conflict.listingSnapshot);
    const when = from && to
      ? from.monthShort === to.monthShort
        ? from.d === to.d ? `${from.monthShort} ${from.d}` : `${from.monthShort} ${from.d}–${to.d}`
        : `${from.monthShort} ${from.d} – ${to.monthShort} ${to.d}`
      : 'those dates';
    return {
      kind: 'conflict',
      text: `You can't accept — it overlaps ${firstName(conflict, 'Another guest')}'s ${when} trip. Decline, or message ${firstName(booking)} about other dates.`,
    };
  }
  const turnover = rows.find((row) => {
    const e = Number(row.bookingDates?.end);
    if (!e || e > start) return false;
    const back = zoneWhen(e, tz);
    const go = zoneWhen(start, tz);
    return back.monthShort === go.monthShort && back.day === go.day;
  });
  if (turnover) {
    const back = zoneWhen(Number(turnover.bookingDates?.end), tz);
    const hours = Math.max(0, Math.round((start - Number(turnover.bookingDates?.end)) / 3600000));
    return { kind: 'turnover', text: `${firstName(turnover, 'Another guest')} returns at ${back.time} that day · ${hours} h before` };
  }
  return { kind: 'free', text: 'Your calendar is free' };
}

export function extensionCalendarLine(booking: Trip, others: Trip[]): CalendarFit {
  const ext: Record<string, any> = booking?.extension || {};
  const next = Number(ext.newEndMs);
  if (!next) return { kind: 'free', text: '' };
  const prev = Number(ext.previousEndMs) || Number(booking?.bookingDates?.end);
  const when = zoneWhen(next, booking?.bookingDates?.timeZone);
  const fit = calendarFit({ ...booking, bookingDates: { ...(booking.bookingDates || {}), start: prev, end: next } } as Trip, others);
  if (fit.kind === 'conflict') return { ...fit, text: fit.text.replace("You can't accept", "You can't approve") };
  if (fit.kind !== 'free') return fit;
  return { kind: 'free', text: `${when.monthShort} ${when.day} is free` };
}

export function hostQuote(booking: Trip, others: Trip[]): string {
  const guestId = String(booking?.guestUserId || '');
  if (!guestId) return '';
  const row = (others || []).find((i) => i.guestUserId === guestId && i.id !== booking.id && String(i.hostReview?.text || '').trim());
  return row ? String(row.hostReview.text).trim() : '';
}

export function guestStats(booking: Trip, others: Trip[]): { rating: string | null; trips: number | null } {
  // The server counts these for the host, so the request page and the trip page always agree.
  const served = (booking as Record<string, any>)?.guestStats;
  if (served && typeof served === 'object') {
    return { rating: served.rating ? String(served.rating) : null, trips: Number(served.trips) > 0 ? Number(served.trips) : null };
  }
  const guestId = String(booking?.guestUserId || '');
  if (!guestId) return { rating: null, trips: null };
  const rows = (others || []).filter((i) => String(i.guestUserId || '') === guestId && i.id !== booking?.id);
  const completed = rows.filter((i) => String(i.status || '') === 'completed');
  const scoreOf = (i: Trip) => Number(i.hostReview?.rating ?? i.hostReviewOfGuestRating);
  const rated = rows.filter((i) => Number.isFinite(scoreOf(i)) && scoreOf(i) > 0);
  const average = rated.length ? rated.reduce((sum, i) => sum + scoreOf(i), 0) / rated.length : null;
  return { rating: average != null ? average.toFixed(1) : null, trips: completed.length > 0 ? completed.length : null };
}

export function verifiedChips(booking: Trip): string[] {
  const chips: string[] = [];
  if (booking?.guestLicenseVerified) chips.push('Licence verified');
  if (booking?.guestPhoneVerified) chips.push('Phone');
  if (booking?.guestEmailVerified) chips.push('Email');
  return chips;
}

function extraHostNote(extra: Record<string, any>): string {
  const key = String(extra?.key || extra?.id || extra?.label || extra?.name || '').toLowerCase();
  if (key.includes('fuel')) return 'They can return it at any fuel level. You refuel after.';
  if (key.includes('clean')) return 'They can return it without cleaning. You clean it after.';
  if (key.includes('km') || key.includes('mile') || key.includes('unlimited')) return 'No daily kilometre limit, no extra-km charges.';
  if (key.includes('deliver')) return 'You drop it off and pick it up.';
  return 'Paid to you in full.';
}

export function extraRows(booking: Trip): Array<{ label: string; note: string; amount: string }> {
  return (Array.isArray(booking?.extras) ? (booking.extras as Array<Record<string, any>>) : [])
    .map((extra) => ({
      label: extra.label || extra.name || 'Extra',
      note: extraHostNote(extra),
      amount: Number(extra.amount) > 0 ? `$${Number(extra.amount).toFixed(2)}` : '',
    }))
    .filter((row) => row.label);
}

export function guestFirstName(booking: Trip | null | undefined): string {
  return firstName(booking);
}

export function monthDay(ms: number, tz?: string): string {
  const w = zoneWhen(ms, tz);
  return `${w.monthShort} ${w.day}`;
}

export function zoneWhenParts(ms: number, tz?: string) {
  return zoneWhen(ms, tz);
}

export { MONTHS };
