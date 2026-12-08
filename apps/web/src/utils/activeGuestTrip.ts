import type { BookingDto } from '../api/bookings';

const LIVE_STATUSES = new Set([
  'confirmed',
  'checkin_pending',
  'active',
  'extended',
  'extension_declined',
  'checkout_pending',
]);

export function pickLiveGuestTrip(bookings: BookingDto[] | null | undefined): BookingDto | null {
  const rows = Array.isArray(bookings) ? bookings : [];
  const live = rows.filter((b) => LIVE_STATUSES.has(String(b.status || '')));
  if (!live.length) return null;
  const rank = (s: string) => (s === 'active' || s === 'extended' ? 0 : 1);
  live.sort((a, b) => rank(String(a.status)) - rank(String(b.status)));
  return live[0];
}

export function tripCardTitle(booking: BookingDto): string {
  const snap = booking.listingSnapshot as { title?: string } | undefined;
  const title =
    snap?.title ||
    (typeof booking.listingTitle === 'string' ? booking.listingTitle : '') ||
    'Your trip';
  return title;
}