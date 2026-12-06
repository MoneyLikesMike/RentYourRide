import type { ListingDetail } from '../api/listings';
import { listingToBlockedCalendarData } from '../utils/listingAvailability';
import type { BlockedRange, TimeRules } from '../utils/guestPickupTimes';

/** A trip window in epoch ms. Lives in the URL (?start=&end=) so pages can be reloaded and shared. */
export type TripWindow = { start: number; end: number };

type NavDates = { start?: string; end?: string } | undefined;

function validWindow(start: number, end: number): TripWindow | null {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return { start, end };
}

/** Reads ?start=&end= first, then the router-state dates the older pages passed along. */
export function readTripWindow(search: string, navDates?: NavDates): TripWindow | null {
  const qs = new URLSearchParams(search);
  const fromUrl = validWindow(Number(qs.get('start')), Number(qs.get('end')));
  if (fromUrl) return fromUrl;
  if (navDates?.start && navDates?.end) {
    return validWindow(Date.parse(navDates.start), Date.parse(navDates.end));
  }
  return null;
}

export function tripQuery(w: TripWindow | null): string {
  if (!w) return '';
  return `?start=${w.start}&end=${w.end}`;
}

export function windowToNavDates(w: TripWindow): { start: string; end: string } {
  return { start: new Date(w.start).toISOString(), end: new Date(w.end).toISOString() };
}

/** Host hours, notice and trip-length rules for the dates pop-up. */
export function listingRules(listing: ListingDetail): TimeRules {
  return {
    hours: (listing.hours as TimeRules['hours']) ?? null,
    noticeMinutes: listing.noticeMinutes ?? null,
    turnoverMinutes: listing.turnoverMinutes ?? null,
    minTripDays: listing.minTripDays ?? null,
    maxTripDays: listing.maxTripDays ?? null,
    timeZone: listing.timeZone ?? null,
  };
}

/** Booked and host-blocked windows for the dates pop-up. */
export function listingBlocked(listing: ListingDetail): BlockedRange[] {
  return listingToBlockedCalendarData(listing)?.blockedRanges ?? [];
}

const FREE_CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;

function parts(ms: number, tz?: string | null) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz || undefined,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, x.value]));
  const minute = p.minute === '00' ? '' : `:${p.minute}`;
  return { date: `${p.month} ${p.day}`, time: `${p.hour}${minute} ${String(p.dayPeriod).replace(/\./g, '').toUpperCase()}` };
}

/** "Nov 27, 10 AM" in the car's local time. */
export function formatStop(ms: number, tz?: string | null): string {
  const p = parts(ms, tz);
  return `${p.date}, ${p.time}`;
}

/** "Nov 27 – Nov 29". */
export function formatTripDays(w: TripWindow, tz?: string | null): string {
  return `${parts(w.start, tz).date} – ${parts(w.end, tz).date}`;
}

/** Free cancellation closes 24 hours before pickup. */
export function freeCancelUntil(startMs: number, tz?: string | null): { label: string; ended: boolean } {
  const until = startMs - FREE_CANCEL_WINDOW_MS;
  return { label: formatStop(until, tz), ended: until <= Date.now() };
}

export function money(n: number, cents = false): string {
  const whole = Number.isInteger(Math.round(n * 100) / 100);
  return new Intl.NumberFormat('en-CA', {
    style: 'currency',
    currency: 'CAD',
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: cents || !whole ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n);
}
