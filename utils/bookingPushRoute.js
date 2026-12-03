/** Where a booking notification opens. Shared by the real tap handler. */
export function bookingPushRoute(data) {
  if (data?.type === 'creditEarned') {
    return {
      kind: 'tab',
      name: 'ProfileScreen',
      params: {
        screen: 'CreditEarnedScreen',
        params: { amount: Number(data.amount || 25) },
      },
    };
  }
  if (data?.type === 'payout_requirement') {
    return { kind: 'root', name: 'GetPaidStack', params: { screen: 'HostPayoutMoreScreen' } };
  }
  if (data?.type === 'listing_unsnoozed' && data.listingId) {
    return { kind: 'root', name: 'ListRideStack', params: { screen: 'ManageRideScreen', params: { listingId: String(data.listingId) } } };
  }
  if (data?.type === 'request_expired') {
    return { kind: 'tab', name: 'RentalManagerScreen', params: { role: 'host', when: 'upcoming' } };
  }
  if (!data?.bookingId) return null;
  const bookingId = String(data.bookingId);
  const host = data.role === 'host';
  const overlay = {
    extension_approved: ['ExtensionResultScreen', { bookingId, outcome: 'approved' }],
    extension_declined: ['ExtensionResultScreen', { bookingId, outcome: 'declined' }],
    booking_cancelled_by_host: ['HostCancelledScreen', { bookingId }],
    return_soon: ['TripEndingSoonScreen', { bookingId }],
  }[data.type];
  if (overlay) return { kind: 'overlay', name: overlay[0], params: overlay[1] };
  if (data.type === 'booking_request' && host) {
    return { kind: 'nested', name: 'HostRequestScreen', params: { bookingId } };
  }
  if (data.type === 'extension' && host) {
    return { kind: 'nested', name: 'HostExtensionScreen', params: { bookingId } };
  }
  const nested = {
    after_trip_charges: 'GuestAfterTripChargesScreen',
    inspection_ready: 'HostReturnInspectionScreen',
  }[data.type];
  if (nested) return { kind: 'nested', name: nested, params: { bookingId } };
  return {
    kind: 'nested',
    name: host ? 'HostBookingDetailsScreen' : 'GuestBookingDetailsScreen',
    params: { bookingId },
  };
}
