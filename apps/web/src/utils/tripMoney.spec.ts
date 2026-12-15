import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { includedKm, includedLine } from './tripMoney';

const trip = (patch: Record<string, unknown> = {}) =>
  ({
    pricing: { tripDays: 5, kmIncludedLabel: '600 km' },
    listingSnapshot: { dailyKm: '200 km/day' },
    extras: [],
    ...patch,
  }) as never;

describe('kilometres on a trip', () => {
  it("is the ride's daily allowance times the days the trip runs now, not the booking-time total", () => {
    // 600 km was saved for the original 3 days; after a merge the trip runs 5.
    assert.equal(includedKm(trip()), 1000);
    assert.equal(includedLine(trip()), '1,000 km included');
  });

  it('falls back to the saved label when the ride has no allowance on record', () => {
    assert.equal(includedKm(trip({ listingSnapshot: {} })), 600);
  });

  it('stays unlimited when the ride or the guest chose unlimited', () => {
    assert.equal(includedKm(trip({ listingSnapshot: { dailyKm: 'Unlimited km' } })), null);
    assert.equal(includedKm(trip({ extras: [{ key: 'unlimited_km' }] })), null);
    assert.equal(includedLine(trip({ pricing: { tripDays: 5, kmIncludedLabel: 'Unlimited kms' }, listingSnapshot: { dailyKm: 'Unlimited km' } })), 'Unlimited kms included');
  });
});
