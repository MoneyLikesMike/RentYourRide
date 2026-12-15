import {
  formatZonedDateShort,
  formatZonedDay,
  formatZonedMonthShort,
} from '../bookings/booking-time';

/** Short inbox date: "Dec 3". */
export function shortInboxDate(ms: number, tz = 'America/Winnipeg'): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return formatZonedDateShort(ms, tz);
}

/** Trip range for inbox one-liners: "Dec 3 – 5" or "Dec 3 – Jan 2". */
export function shortInboxTripRange(
  startMs: number,
  endMs: number,
  tz = 'America/Winnipeg',
): string {
  const start = shortInboxDate(startMs, tz);
  const end = shortInboxDate(endMs, tz);
  if (!start) return end;
  if (!end || start === end) return start;
  const startMonth = formatZonedMonthShort(startMs, tz);
  const endDay = formatZonedDay(endMs, tz);
  const endMonth = formatZonedMonthShort(endMs, tz);
  if (startMonth === endMonth) return `${start} – ${endDay}`;
  return `${start} – ${end}`;
}

/**
 * Inbox car label from a listing title or "year make model".
 * Drops a note in brackets and a cut-off fragment such as "cancel)".
 * "2019 Ford Escape" → "Escape". "Section 3 QA Ride (late cancel)" → "Section 3 QA Ride".
 */
/** Drop a parenthetical note and a cut-off fragment such as "cancel)". */
function tidyVehicleLabel(raw: string): string {
  return raw
    .replace(/\s*\([^)]*\)/g, ' ')
    .replace(/\s+[A-Za-z][A-Za-z-]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function shortVehicleName(vehicle: string): string {
  const raw = tidyVehicleLabel(String(vehicle || ''));
  if (!raw) return 'ride';
  const yearMakeModel = raw.match(/^(\d{4})\s+(\S+)\s+(.+)$/);
  if (yearMakeModel) {
    const model = yearMakeModel[3].trim();
    const bits = model.split(/\s+/).filter(Boolean);
    return bits[bits.length - 1] || model;
  }
  return raw;
}

const GENERIC_INBOX_TITLE = /^(rent your ride|notification)$/i;

const INBOX_TITLES: Record<string, string> = {
  booking_request: 'New request',
  booking_approved: 'Trip confirmed',
  booking_denied: 'Request declined',
  trip_cancelled: 'Trip cancelled',
  payoutSent: 'Payout on the way',
  payoutFailed: 'Payout sent back',
  extension: 'Extension request',
  extension_approved: 'Trip extended',
  extension_declined: 'Extension declined',
  trips_merged: 'We combined your trips',
};

/** Strip the SMS prefix and a car-name fragment left by an old cut. */
export function presentInboxText(text: string): string {
  return String(text || '')
    .replace(/^Rent Your Ride:\s*/i, '')
    .replace(/\s+[A-Za-z][A-Za-z-]*\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+·\s+·/g, ' · ')
    .trim();
}

/** Old rows stored "Rent Your Ride" as the title. Give them a real one. */
export function presentInboxTitle(title: string, type: string): string {
  const clean = presentInboxText(title);
  if (clean && !GENERIC_INBOX_TITLE.test(clean)) return clean;
  return INBOX_TITLES[type] || 'Update';
}

/** Prefer listing title; otherwise year/make/model. Safe for inbox short names. */
export function vehicleDisplayName(opts: {
  title?: string | null;
  year?: string | number | null;
  make?: string | null;
  model?: string | null;
}): string {
  const title = String(opts.title || '').trim();
  if (title) return shortVehicleName(title);
  const ymm = [opts.year, opts.make, opts.model]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join(' ');
  return shortVehicleName(ymm);
}

/** One-line inbox body: "Walk cancelled · Escape · Dec 3 – 5". */
export function inboxTripLine(action: string, vehicle: string, range: string): string {
  const bits = [action.trim(), shortVehicleName(vehicle), range.trim()].filter(Boolean);
  return bits.join(' · ');
}

export function moneyLabel(cents: number): string {
  const n = Number(cents) || 0;
  return `$${(n / 100).toFixed(2)}`;
}
