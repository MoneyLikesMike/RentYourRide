import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { bookingTripNumber, mergeStamp, mergedByLabel, mergedMarkerOf, mergedViewOf } from './merged-booking';

const target = '6bfaff47-f28d-4a22-aedc-ef6f34bd91e9';

describe('merged daily bookings', () => {
  it('stamps the target, extension and time', () => {
    const stamp = mergeStamp({ targetBookingId: target, extensionId: 'ext-1', nowMs: 1_700_000_000_000 });
    assert.deepEqual(stamp, {
      mergedIntoBookingId: target,
      extensionId: 'ext-1',
      mergedAt: 1_700_000_000_000,
      mergedBy: { type: 'system' },
    });
  });

  it('reads it back as "Moved to extension on RYR-xxxx"', () => {
    const view = mergedViewOf(mergeStamp({ targetBookingId: target, extensionId: 'e', nowMs: 5 }));
    assert.equal(view?.tripNumber, 'RYR-6BFA');
    assert.equal(view?.note, 'Moved to extension on RYR-6BFA');
    assert.equal(view?.bookingId, target);
  });

  it('old rows with only the target id still read (no extension id, no time)', () => {
    const view = mergedViewOf({ mergedIntoBookingId: target, cancelledReason: 'merged_as_extension' });
    assert.equal(view?.note, 'Moved to extension on RYR-6BFA');
    assert.equal(view?.extensionId, null);
    assert.equal(view?.mergedAt, null);
    assert.equal(mergedByLabel(view?.mergedBy ?? null), 'Not recorded');
  });

  it('a normal booking has no marker', () => {
    assert.equal(mergedMarkerOf({ acceptedAt: 1 }), null);
    assert.equal(mergedMarkerOf(null), null);
    assert.equal(mergedViewOf({ mergedIntoBookingId: '  ' }), null);
  });

  it('trip number is RYR- plus the first 4 hex characters, upper case', () => {
    assert.equal(bookingTripNumber('f0bcdd89-1111-2222-3333-444444444444'), 'RYR-F0BC');
    assert.equal(bookingTripNumber(''), '');
  });

  it('labels who merged it', () => {
    assert.equal(mergedByLabel({ type: 'backfill' }), 'Added later from the extension payment');
    assert.equal(mergedByLabel({ type: 'admin', userId: 'u' }), 'Admin');
    assert.equal(mergedByLabel({ type: 'system' }), 'System');
  });
});
