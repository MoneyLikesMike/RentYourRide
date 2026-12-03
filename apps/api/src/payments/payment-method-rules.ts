/** Pure helpers for card default / delete / in-use rules. Tested without Stripe. */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Statuses that still need the booking's saved card for holds or after-trip charges. */
export const BOOKING_STATUSES_HOLDING_CARD = new Set([
  'awaiting_verification',
  'pending_host',
  'confirmed',
  'checkin_pending',
  'active',
  'extension_pending',
  'extended',
  'extension_declined',
  'checkout_pending',
]);

export type BookingPmCheck = {
  id: string;
  status: string;
  selectedPaymentMethod?: { id?: string } | Record<string, unknown> | null;
  bookingDates?: { start?: number; end?: number } | Record<string, unknown> | null;
  listingSnapshot?: { make?: string; model?: string; year?: number | string } | Record<string, unknown> | null;
  lifecycle?: Record<string, unknown> | null;
};

export function paymentMethodIdOf(booking: BookingPmCheck): string | null {
  const pm = booking.selectedPaymentMethod as { id?: string } | null;
  const id = pm?.id;
  return typeof id === 'string' && id.startsWith('pm_') ? id : null;
}

/** After-trip window: 24h after host return / guest end / booked return. */
export function afterTripWindowOpen(booking: BookingPmCheck, nowMs = Date.now()): boolean {
  const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
  const hostReturn = Number(life.hostCheckoutTripEndedAt);
  const guestEnd = Number(life.guestCheckedOutAt);
  const due = Number((booking.bookingDates as { end?: number } | null)?.end);
  let start = 0;
  if (Number.isFinite(hostReturn) && hostReturn > 0) start = hostReturn;
  else if (Number.isFinite(guestEnd) && guestEnd > 0) start = guestEnd;
  else if (Number.isFinite(due) && due > 0) start = due;
  if (!start) return false;
  const charges = life.afterTripCharges as { status?: string } | undefined;
  if (
    charges?.status === 'charged' ||
    charges?.status === 'none' ||
    charges?.status === 'refunded' ||
    charges?.status === 'partially_refunded'
  ) {
    return false;
  }
  return nowMs <= start + DAY_MS;
}

/** True when this booking still needs `paymentMethodId` attached. */
export function bookingNeedsPaymentMethod(
  booking: BookingPmCheck,
  paymentMethodId: string,
  nowMs = Date.now(),
): boolean {
  if (paymentMethodIdOf(booking) !== paymentMethodId) return false;
  if (BOOKING_STATUSES_HOLDING_CARD.has(booking.status)) return true;
  if (booking.status === 'completed' && afterTripWindowOpen(booking, nowMs)) return true;
  return false;
}

export function bookingsNeedingPaymentMethod(
  bookings: BookingPmCheck[],
  paymentMethodId: string,
  nowMs = Date.now(),
): BookingPmCheck[] {
  return bookings.filter((b) => bookingNeedsPaymentMethod(b, paymentMethodId, nowMs));
}

export type CardSummary = {
  id: string;
  brand?: string | null;
  last4?: string | null;
  created?: number | null;
};

/** Newest other card (highest Stripe `created`); null if none. */
export function pickNewestOtherDefault(
  cards: CardSummary[],
  removingId: string,
): CardSummary | null {
  const others = cards.filter((c) => c.id && c.id !== removingId);
  if (!others.length) return null;
  others.sort((a, b) => Number(b.created || 0) - Number(a.created || 0));
  return others[0];
}

export function tripLabelForBooking(booking: BookingPmCheck): string {
  const snap = (booking.listingSnapshot || {}) as {
    year?: number | string;
    make?: string;
    model?: string;
  };
  const year = snap.year != null ? String(snap.year) : '';
  const make = snap.make ? String(snap.make) : '';
  const model = snap.model ? String(snap.model) : '';
  const ride = [year, make, model].filter(Boolean).join(' ').trim() || 'your trip';
  const dates = booking.bookingDates as { start?: number; end?: number } | null;
  const start = Number(dates?.start);
  const end = Number(dates?.end);
  const fmt = (ms: number) => {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    return new Date(ms).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
  };
  const range = start && end ? `${fmt(start)} – ${fmt(end)}` : '';
  return range ? `Your ${range} trip in the ${ride}` : `Your trip in the ${ride}`;
}

export const PAYMENT_METHOD_IN_USE = 'PAYMENT_METHOD_IN_USE';
