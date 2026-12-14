import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bookingPushRoute } from './bookingPushRoute.js';

const id = '8f76-trip';

describe('booking push routing', () => {
  it('opens each trip notification on its screen', () => {
    assert.deepEqual(bookingPushRoute({ type: 'extension_approved', bookingId: id }), {
      kind: 'overlay', name: 'ExtensionResultScreen', params: { bookingId: id, outcome: 'approved' },
    });
    assert.deepEqual(bookingPushRoute({ type: 'extension_declined', bookingId: id }), {
      kind: 'overlay', name: 'ExtensionResultScreen', params: { bookingId: id, outcome: 'declined' },
    });
    assert.equal(bookingPushRoute({ type: 'booking_cancelled_by_host', bookingId: id }).name, 'HostCancelledScreen');
    assert.equal(bookingPushRoute({ type: 'return_soon', bookingId: id }).name, 'TripEndingSoonScreen');
    assert.equal(bookingPushRoute({ type: 'after_trip_charges', bookingId: id }).name, 'GuestAfterTripChargesScreen');
    assert.equal(bookingPushRoute({ type: 'inspection_ready', bookingId: id }).name, 'HostReturnInspectionScreen');
  });

  it('opens the trip for the guest or the host when the type has no special screen', () => {
    assert.equal(bookingPushRoute({ type: 'other', bookingId: id }).name, 'GuestBookingDetailsScreen');
    assert.equal(bookingPushRoute({ type: 'other', bookingId: id, role: 'host' }).name, 'HostBookingDetailsScreen');
    assert.equal(bookingPushRoute({ type: 'after_trip_charges' }), null);
    assert.equal(bookingPushRoute({ type: 'payout_requirement' }).name, 'GetPaidStack');
    assert.equal(bookingPushRoute({ type: 'booking_request', bookingId: id, role: 'host' }).name, 'HostRequestScreen');
    assert.equal(bookingPushRoute({ type: 'extension', bookingId: id, role: 'host' }).name, 'HostExtensionScreen');
    assert.equal(bookingPushRoute({ type: 'request_expired', bookingId: id }).kind, 'tab');
    assert.equal(bookingPushRoute({ type: 'request_expired', bookingId: id, role: 'host' }).kind, 'tab');
    assert.deepEqual(bookingPushRoute({ type: 'request_expired', bookingId: id, role: 'guest' }), {
      kind: 'nested', name: 'GuestBookingDetailsScreen', params: { bookingId: id },
    });
    // The guest's confirmed and declined notices open the trip.
    assert.equal(bookingPushRoute({ type: 'booking_approved', bookingId: id, role: 'guest' }).name, 'GuestBookingDetailsScreen');
    assert.equal(bookingPushRoute({ type: 'booking_denied', bookingId: id, role: 'guest' }).name, 'GuestBookingDetailsScreen');
    assert.equal(bookingPushRoute({ type: 'listing_unsnoozed', listingId: id }).name, 'ListRideStack');
  });

  it('opens payouts, credit, overdue, and reply reminder targets', () => {
    assert.equal(bookingPushRoute({ type: 'payoutSent' }).params.screen, 'PayoutsDashboardScreen');
    assert.equal(bookingPushRoute({ type: 'payoutFailed' }).params.screen, 'PayoutsDashboardScreen');
    assert.equal(bookingPushRoute({ type: 'creditEarned', amount: '25' }).params.screen, 'CreditEarnedScreen');
    assert.equal(bookingPushRoute({ type: 'tripOverdue', bookingId: id, role: 'guest' }).name, 'GuestBookingDetailsScreen');
    assert.equal(bookingPushRoute({ type: 'requestReplyReminder', bookingId: id, role: 'host' }).name, 'HostRequestScreen');
    assert.equal(bookingPushRoute({ type: 'paymentFallbackUsed' }).params.screen, 'PaymentInformationScreen');
    assert.equal(bookingPushRoute({ type: 'terms_update' }).kind, 'link');
    assert.match(bookingPushRoute({ type: 'termsUpdate' }).url, /terms-of-service/);
  });
});
