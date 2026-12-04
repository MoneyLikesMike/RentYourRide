import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  bookingIdFromTransfer,
  canCreateManualPayout,
  earningsByMonth,
  payoutScheduleUpdate,
  transferIdFromPayment,
} from './payout-dashboard';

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

describe('payout trip sources', () => {
  it('follows a destination payment to the transfer, then the booking', () => {
    assert.equal(transferIdFromPayment('tr_platform'), 'tr_platform');
    assert.equal(transferIdFromPayment({ id: 'tr_from_charge' }), 'tr_from_charge');
    assert.equal(transferIdFromPayment('py_not_a_transfer'), null);
    assert.equal(transferIdFromPayment(null), null);
    assert.equal(
      bookingIdFromTransfer({ metadata: { bookingId: 'book-1' } }, 'fallback'),
      'book-1',
    );
    assert.equal(bookingIdFromTransfer({ metadata: {} }, 'book-from-lifecycle'), 'book-from-lifecycle');
    assert.equal(bookingIdFromTransfer(null, null), null);
  });

  it('only creates a payout by hand when the schedule is manual', () => {
    assert.equal(canCreateManualPayout('manual'), true);
    assert.equal(canCreateManualPayout('daily'), false);
    assert.equal(canCreateManualPayout('weekly'), false);
  });
});
