import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { alignPricingToSpan, getTripBillingDays } from './trip-billing-days';

/** Winnipeg is CST (UTC−6) in December. */
const winnipeg = (iso: string) => Date.parse(iso);

describe('trip billing days', () => {
  it('counts exact 24-hour periods, with a 1-hour grace on a partial day', () => {
    const start = winnipeg('2026-12-07T16:00:00.000Z'); // Dec 7, 10:00 AM Winnipeg
    const twoDays = winnipeg('2026-12-09T16:00:00.000Z'); // Dec 9, 10:00 AM
    const grace = winnipeg('2026-12-09T17:00:00.000Z'); // Dec 9, 11:00 AM
    const pastGrace = winnipeg('2026-12-09T17:30:00.000Z'); // Dec 9, 11:30 AM
    assert.equal(getTripBillingDays(start, twoDays), 2);
    assert.equal(getTripBillingDays(start, grace), 2);
    assert.equal(getTripBillingDays(start, pastGrace), 3);
  });

  it('rewrites a saved quote when the dates no longer match the charged days', () => {
    const start = winnipeg('2026-12-07T16:00:00.000Z');
    const end = winnipeg('2026-12-09T16:00:00.000Z');
    const next = alignPricingToSpan({
      tripDays: 3,
      pricePerDay: 58,
      baseTripSubtotal: 174,
      discountedTripSubtotal: 174,
      tripFee: 17.4,
      grandTotal: 191.4,
      weeklyDiscountPct: 10,
      kmIncludedLabel: '600 km',
    }, start, end);
    assert.equal(next?.tripDays, 2);
    assert.equal(next?.baseTripSubtotal, 116);
    assert.equal(next?.discountedTripSubtotal, 116);
    assert.equal(next?.tripFee, 11.6);
    assert.equal(next?.grandTotal, 127.6);
    assert.equal(next?.kmIncludedLabel, '400 km');
  });

  it('leaves a quote that already matches its dates', () => {
    const start = winnipeg('2026-11-26T16:00:00.000Z');
    const end = winnipeg('2026-12-06T16:00:00.000Z');
    assert.equal(alignPricingToSpan({
      tripDays: 10,
      pricePerDay: 58,
      baseTripSubtotal: 580,
      weeklyDiscountPct: 10,
    }, start, end), null);
  });

  it('keeps a short trip at one day until it is more than 25 hours', () => {
    const start = winnipeg('2026-12-07T16:00:00.000Z');
    assert.equal(getTripBillingDays(start, start + 18 * 60 * 60 * 1000), 1);
    assert.equal(getTripBillingDays(start, start + 25 * 60 * 60 * 1000), 1);
    assert.equal(getTripBillingDays(start, start + (25 * 60 + 1) * 60 * 1000), 2);
  });
});
