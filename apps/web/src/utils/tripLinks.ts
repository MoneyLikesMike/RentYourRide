/**
 * Where a booking notification opens on the website. Mirrors the app's utils/bookingPushRoute.js so a
 * push, an in-app notification row or an email for the same event lands on the same screen.
 */

function normalizeType(type: unknown): string {
  return String(type || '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase();
}

export type NotificationData = { type?: string; bookingId?: string | null; role?: string; listingId?: string | null };

export function tripLinkFor(data: NotificationData): string | null {
  const type = normalizeType(data?.type);
  if (type === 'credit_earned') return '/profile/invite';
  if (type === 'terms_update') return '/terms-conditions';
  if (['payout_sent', 'payout_arrived', 'payout_failed', 'payout_requirement', 'payout_setup'].includes(type)) {
    return '/hosting/payouts';
  }
  if (type === 'payment_fallback_used' || type === 'payment_method_removed') return '/profile/payments';
  if (type === 'listing_unsnoozed' && data.listingId) return `/profile/edit-ride/${encodeURIComponent(String(data.listingId))}`;
  const id = data?.bookingId ? encodeURIComponent(String(data.bookingId)) : null;
  // The guest's expiry notice opens their trip; the host's opens the upcoming list.
  if (type === 'request_expired') {
    return data.role === 'guest' && id ? `/profile/trips/${id}` : '/profile/trips?role=host&tab=upcoming';
  }

  if (!id) return null;
  const trip = `/profile/trips/${id}`;
  const host = data.role === 'host';

  switch (type) {
    case 'extension_approved':
      return `${trip}/extension?outcome=approved`;
    case 'extension_declined':
      return `${trip}/extension?outcome=declined`;
    case 'extension':
      return host ? `${trip}/extension` : trip;
    case 'after_trip_charges':
      return `${trip}/charges`;
    case 'inspection_ready':
      return `${trip}/inspection`;
    default:
      // booking_request, request_reply_reminder, booking_cancelled_by_host, guest_trip_cancelled, trip_cancelled,
      // saved_request_cancelled, guest_no_show, return_soon, trip_overdue and breakdown_payout_* open the trip
      // page, which shows the state for the signed-in person (request, host-cancelled art, ending-soon banner).
      return trip;
  }
}
