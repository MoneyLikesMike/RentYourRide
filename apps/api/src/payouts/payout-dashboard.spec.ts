import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { earningsByMonth, payoutScheduleUpdate } from './payout-dashboard';

describe('payout schedule', () => {
  it('keeps daily as the default and anchors weekly payouts on Monday', () => {
    assert.deepEqual(payoutScheduleUpdate('daily'), { interval: 'daily' });
    assert.deepEqual(payoutScheduleUpdate('weekly'), {
      interval: 'weekly',
      weekly_anchor: 'monday',
    });
  });
});

describe('earnings by month', () => {
  it('counts a trip in the month it ended, after fees', () => {
    const now = new Date(2026, 11, 4);
    const ended = new Date(2026, 10, 20).getTime();
    const months = earningsByMonth([{ endMs: ended, hostNetCents: 25175 }], now);
    const november = months.find((m) => m.month === 10 && m.year === 2026);
    const december = months.find((m) => m.current);
    assert.equal(november?.amountCents, 25175);
    assert.equal(november?.trips, 1);
    assert.equal(december?.trips, 0);
    assert.equal(december?.current, true);
    assert.equal(months.length, 6);
  });
});
