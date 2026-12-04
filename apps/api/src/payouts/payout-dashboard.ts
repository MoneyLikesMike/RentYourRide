import { hostNetCentsForPricing } from '../bookings/host-earnings';

export type PayoutInterval = 'daily' | 'weekly';

export function payoutScheduleUpdate(interval: PayoutInterval) {
  if (interval === 'weekly') {
    return { interval: 'weekly' as const, weekly_anchor: 'monday' as const };
  }
  return { interval: 'daily' as const };
}

type DatedEarning = {
  endMs: number;
  hostNetCents: number;
};

/** Last six months, current month last. Each month sums trips that ended in it. */
export function earningsByMonth(rows: DatedEarning[], now = new Date()) {
  const months: {
    key: string;
    label: string;
    year: number;
    month: number;
    amountCents: number;
    trips: number;
    current: boolean;
  }[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.push({
      key: `${d.getFullYear()}-${d.getMonth()}`,
      label: d.toLocaleDateString('en-US', { month: 'short' }),
      year: d.getFullYear(),
      month: d.getMonth(),
      amountCents: 0,
      trips: 0,
      current: offset === 0,
    });
  }
  for (const row of rows) {
    if (!Number.isFinite(row.endMs) || row.endMs <= 0) continue;
    const end = new Date(row.endMs);
    const bucket = months.find((m) => m.year === end.getFullYear() && m.month === end.getMonth());
    if (!bucket) continue;
    bucket.amountCents += Math.max(0, Math.round(row.hostNetCents));
    bucket.trips += 1;
  }
  return months;
}

export function hostEarningFromBooking(booking: {
  bookingDates?: { end?: number } | null;
  pricing?: Record<string, unknown> | null;
}): DatedEarning | null {
  const endMs = Number(booking.bookingDates?.end);
  if (!Number.isFinite(endMs)) return null;
  return { endMs, hostNetCents: hostNetCentsForPricing(booking.pricing) };
}

/**
 * A connected-account balance row for a transfer is a destination payment
 * (`py_…`). Its source_transfer is the platform transfer (`tr_…`).
 */
export function transferIdFromPayment(sourceTransfer: unknown): string | null {
  const id = typeof sourceTransfer === 'string'
    ? sourceTransfer
    : sourceTransfer && typeof sourceTransfer === 'object'
      ? (sourceTransfer as { id?: unknown }).id
      : null;
  return typeof id === 'string' && id.startsWith('tr_') ? id : null;
}

/** Prefer the transfer's booking id. Older transfers only match lifecycle.hostTransferId. */
export function bookingIdFromTransfer(
  transfer: { metadata?: Record<string, string> | null } | null | undefined,
  fallbackBookingId: string | null | undefined,
): string | null {
  const fromMeta = transfer?.metadata?.bookingId?.trim();
  if (fromMeta) return fromMeta;
  const fallback = fallbackBookingId?.trim();
  return fallback || null;
}

const BOOKING_ID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** After-trip transfers name the booking in the description, not always in metadata. */
export function bookingIdFromDescription(description: string | null | undefined): string | null {
  const match = String(description || '').match(BOOKING_ID_IN_TEXT);
  return match ? match[0] : null;
}

export function transferLooksLikeAfterTrip(description: string | null | undefined): boolean {
  return /after-trip/i.test(description || '');
}

export type PayoutCredit = {
  bookingId: string | null;
  cents: number;
  kind: 'trip' | 'after' | 'other';
};

/** Group the money in one payout. A second transfer for the same booking is added, not dropped. */
export function allocatePayoutCredits(rows: PayoutCredit[]): {
  trips: { bookingId: string; tripCents: number; afterCents: number }[];
  otherCents: number;
} {
  const trips = new Map<string, { bookingId: string; tripCents: number; afterCents: number }>();
  let otherCents = 0;
  for (const row of rows) {
    if (!row.bookingId || row.kind === 'other') {
      otherCents += row.cents;
      continue;
    }
    const bucket = trips.get(row.bookingId) ?? { bookingId: row.bookingId, tripCents: 0, afterCents: 0 };
    if (row.kind === 'after') bucket.afterCents += row.cents;
    else bucket.tripCents += row.cents;
    trips.set(row.bookingId, bucket);
  }
  return { trips: [...trips.values()], otherCents };
}

const BANK_ACRONYMS = new Set(['TD', 'RBC', 'BMO', 'CIBC', 'HSBC', 'ATB', 'NBC']);

/** Stripe sends bank names in capitals. "STRIPE TEST BANK" → "Stripe Test Bank". */
export function titleCaseBankName(name: string | null | undefined): string {
  const raw = (name || '').trim();
  if (!raw) return 'Bank';
  return raw.split(/\s+/).map((word) => {
    const letters = word.replace(/[^A-Za-z]/g, '');
    if (letters && letters.length <= 5 && BANK_ACRONYMS.has(letters.toUpperCase())) {
      return letters.toUpperCase();
    }
    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }).join(' ');
}

/** First name on the guest's account. Snapshot text is only a fallback. */
export function guestFirstName(
  guest: { firstName?: string | null } | null | undefined,
  snapshot: { guestName?: unknown; guestFirstName?: unknown } | null | undefined,
): string {
  const fromAccount = guest?.firstName?.trim().split(/\s+/)[0];
  if (fromAccount) return fromAccount;
  const snap = String(snapshot?.guestFirstName || snapshot?.guestName || '').trim().split(/\s+/)[0];
  return snap || 'Guest';
}

/** Run async work with a fixed number of workers so Stripe calls overlap. */
export async function mapWithCap<T, R>(
  items: T[],
  cap: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  if (!items.length) return [];
  const out = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(Math.max(1, cap), items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

/** Stripe refuses payouts.create while the account is on an automatic schedule. */
export function canCreateManualPayout(interval: string | null | undefined): boolean {
  return interval === 'manual';
}
