const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveServiceFeeRate,
  bookingServiceFeeRate,
  serviceFeePercentLabel,
  serviceFeeOfDailyRateDetail,
  afterServiceFeeLabel,
} = require('./serviceFeeRateLabel');

test('resolveServiceFeeRate defaults to 25%', () => {
  assert.equal(resolveServiceFeeRate(null), 0.25);
  assert.equal(resolveServiceFeeRate(undefined), 0.25);
  assert.equal(resolveServiceFeeRate(''), 0.25);
  assert.equal(resolveServiceFeeRate(1), 0.25);
  assert.equal(resolveServiceFeeRate(0), 0.25);
});

test('resolveServiceFeeRate keeps a custom host rate', () => {
  assert.equal(resolveServiceFeeRate(0.1), 0.1);
  assert.equal(resolveServiceFeeRate('0.10'), 0.1);
});

test('percent labels drop trailing .0', () => {
  assert.equal(serviceFeePercentLabel(0.25), '25%');
  assert.equal(serviceFeePercentLabel(0.1), '10%');
  assert.equal(serviceFeePercentLabel(0.125), '12.5%');
  assert.equal(serviceFeeOfDailyRateDetail(0.1), '10% of the daily rate');
  assert.equal(afterServiceFeeLabel(0.1), 'After the 10% service fee');
});

test('bookingServiceFeeRate reads pricing.serviceFeeRate', () => {
  assert.equal(bookingServiceFeeRate({ pricing: { serviceFeeRate: 0.1 } }), 0.1);
  assert.equal(bookingServiceFeeRate({ pricing: {} }), 0.25);
});
