import { TERMS_URL } from '../constants/legalLinks.js';

function normalizeType(type) {
  return String(type || '')
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase();
}

function payoutsTabRoute() {
  return {
    kind: 'tab',
    name: 'ProfileScreen',
    params: { screen: 'PayoutsDashboardScreen', initial: false },
  };
}

/** Where a booking notification opens. Shared by the real tap handler. */
export function bookingPushRoute(data) {
  const type = normalizeType(data?.type);

  if (type === 'credit_earned') {
    return {
      kind: 'tab',
      name: 'ProfileScreen',
      params: {
        screen: 'CreditEarnedScreen',
        initial: false,
        params: { amount: Number(data.amount || 25) },
      },
    };
  }
  if (type === 'terms_update') {
    // No in-app Terms screen exists; the Terms of Service live on the website (same link as signup and checkout).
    return { kind: 'link', url: TERMS_URL };
  }
  if (type === 'payout_sent' || type === 'payout_failed') {
    return payoutsTabRoute();
  }
  if (type === 'payout_requirement') {
    return { kind: 'root', name: 'GetPaidStack', params: { screen: 'HostPayoutMoreScreen' } };
  }
  if (type === 'payment_fallback_used') {
    return {
      kind: 'tab',
      name: 'ProfileScreen',
      params: { screen: 'PaymentInformationScreen', initial: false },
    };
  }
  if (type === 'payment_method_removed') {
    return {
      kind: 'tab',
      name: 'ProfileScreen',
      params: { screen: 'PaymentInformationScreen', initial: false },
    };
  }
  if (type === 'listing_unsnoozed' && data.listingId) {
    return { kind: 'root', name: 'ListRideStack', params: { screen: 'ManageRideScreen', params: { listingId: String(data.listingId) } } };
  }
  const bookingId = data?.bookingId ? String(data.bookingId) : null;
  const host = data.role === 'host';

  if (type === 'request_expired') {
    // The guest's notice opens their trip. The host's keeps opening the upcoming list.
    if (data.role === 'guest' && bookingId) {
      return { kind: 'nested', name: 'GuestBookingDetailsScreen', params: { bookingId } };
    }
    return { kind: 'tab', name: 'RentalManagerScreen', params: { role: 'host', when: 'upcoming' } };
  }

  if (type === 'request_reply_reminder' && bookingId) {
    return { kind: 'nested', name: 'HostRequestScreen', params: { bookingId } };
  }
  if (type === 'trip_overdue' && bookingId) {
    return {
      kind: 'nested',
      name: host ? 'HostBookingDetailsScreen' : 'GuestBookingDetailsScreen',
      params: { bookingId },
    };
  }

  if (!bookingId) return null;

  const overlay = {
    extension_approved: ['ExtensionResultScreen', { bookingId, outcome: 'approved' }],
    extension_declined: ['ExtensionResultScreen', { bookingId, outcome: 'declined' }],
    booking_cancelled_by_host: ['HostCancelledScreen', { bookingId }],
    return_soon: ['TripEndingSoonScreen', { bookingId }],
  }[type];
  if (overlay) return { kind: 'overlay', name: overlay[0], params: overlay[1] };
  if (type === 'booking_request' && host) {
    return { kind: 'nested', name: 'HostRequestScreen', params: { bookingId } };
  }
  if (type === 'extension' && host) {
    return { kind: 'nested', name: 'HostExtensionScreen', params: { bookingId } };
  }
  const nested = {
    after_trip_charges: 'GuestAfterTripChargesScreen',
    inspection_ready: 'HostReturnInspectionScreen',
  }[type];
  if (nested) return { kind: 'nested', name: nested, params: { bookingId } };
  return {
    kind: 'nested',
    name: host ? 'HostBookingDetailsScreen' : 'GuestBookingDetailsScreen',
    params: { bookingId },
  };
}
