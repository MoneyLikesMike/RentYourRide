import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveCreateBooking } from './booking-create-mode';

describe('create booking instant book', () => {
  it('ignores a client instantBooking flag on a request-only listing', () => {
    const result = resolveCreateBooking({
      listingInstantBooking: false,
      bodyInstantBooking: true,
      holdForLicence: false,
    });
    assert.equal(result.instantBooking, false);
    assert.equal(result.status, 'pending_host');
  });

  it('confirms only when the listing itself is instant book', () => {
    const result = resolveCreateBooking({
      listingInstantBooking: true,
      bodyInstantBooking: false,
      holdForLicence: false,
    });
    assert.equal(result.instantBooking, true);
    assert.equal(result.status, 'confirmed');
  });

  it('holds a licence check before either status', () => {
    const result = resolveCreateBooking({
      listingInstantBooking: true,
      bodyInstantBooking: true,
      holdForLicence: true,
    });
    assert.equal(result.status, 'awaiting_verification');
  });
});
