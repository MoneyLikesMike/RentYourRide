import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isInspectWaitingRow,
  overviewTotalsFromSeed,
  ryrRevenueCents,
} from './admin-overview.service';

describe('overviewTotalsFromSeed (bedev-like)', () => {
  it('sums guest totals and RYR revenue from booking pricing rows', () => {
    // Mirrors bedev pricing shape: grandTotal dollars, tripFee dollars, host fee via subtotal.
    const seed = {
      bookings: [
        {
          pricing: {
            grandTotal: 295.24,
            tripFee: 26.84,
            subtotal: 268.4,
            pricePerDay: 67.1,
            tripDays: 4,
          },
        },
        {
          pricing: {
            grandTotal: 110,
            tripFee: 10,
            subtotal: 100,
            pricePerDay: 50,
            tripDays: 2,
          },
        },
        {
          pricing: null,
        },
      ],
    };
    const totals = overviewTotalsFromSeed(seed);
    assert.equal(totals.bookingsMade, 3);
    assert.equal(totals.grossBookingValueCents, 29524 + 11000);
    assert.ok(totals.ryrRevenueCents > 0);
    assert.equal(
      totals.ryrRevenueCents,
      ryrRevenueCents(seed.bookings[0]!.pricing as Record<string, unknown>) +
        ryrRevenueCents(seed.bookings[1]!.pricing as Record<string, unknown>) +
        ryrRevenueCents({}),
    );
  });
});

describe('isInspectWaitingRow', () => {
  const now = Date.parse('2026-12-09T03:00:00.000Z');

  it('does not crash when updatedAt is missing (bedev partial rows)', () => {
    assert.equal(
      isInspectWaitingRow({ lifecycle: {}, updatedAt: undefined }, now),
      false,
    );
  });

  it('flags checkout_pending trips waiting over 24h without host return', () => {
    assert.equal(
      isInspectWaitingRow(
        {
          lifecycle: {},
          updatedAt: new Date(now - 25 * 60 * 60 * 1000),
        },
        now,
      ),
      true,
    );
  });

  it('skips trips where the host already returned photos', () => {
    assert.equal(
      isInspectWaitingRow(
        {
          lifecycle: { hostReturnPhotos: [{ photo: '/x.jpg' }] },
          updatedAt: new Date(now - 48 * 60 * 60 * 1000),
        },
        now,
      ),
      false,
    );
  });
});
