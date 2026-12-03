const test = require('node:test');
const assert = require('node:assert/strict');
const {
  listingStatus,
  listingStatusLabel,
  listingPriceSummary,
  listingWeekPriceRange,
} = require('./listingStatus');

test('listingStatus covers draft listed snoozed unpublished', () => {
  assert.equal(listingStatus({ draftStep: 7, published: false }), 'draft');
  assert.equal(listingStatus({ published: true, active: true }), 'listed');
  assert.equal(listingStatus({
    published: true,
    active: false,
    snoozedUntil: new Date(Date.now() + 86400000).toISOString(),
  }), 'snoozed');
  assert.equal(listingStatus({ published: false, active: false, draftStep: null }), 'unpublished');
  assert.equal(listingStatus({ published: true, active: false }), 'unpublished');
});

test('listingPriceSummary uses next 7 days only', () => {
  const now = new Date(2026, 11, 3);
  const dailyPrices = {
    '2026-12-03': 75,
    '2026-12-04': 81,
    '2026-12-05': 78,
    '2026-12-10': 40,
    '2026-12-20': 40,
  };
  const listing = {
    smartPricing: { enabled: true },
    pricePerDay: 75,
    dailyPrices,
  };
  assert.deepEqual(listingWeekPriceRange(listing, now), { min: 75, max: 81, smart: true });
  assert.equal(listingPriceSummary(listing, now), 'Smart price · $75–$81 a day');
  assert.equal(
    listingPriceSummary({ smartPricing: { enabled: false }, pricePerDay: 75 }, now),
    '$75 a day',
  );
  assert.equal(listingStatusLabel({ published: true, active: true, instantBooking: true }), 'Listed · Instant book');
});
