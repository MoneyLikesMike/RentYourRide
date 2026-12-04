import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allocatePayoutCredits,
  bookingIdFromDescription,
  bookingIdFromTransfer,
  canCreateManualPayout,
  earningsByMonth,
  guestFirstName,
  payoutScheduleUpdate,
  titleCaseBankName,
  transferIdFromPayment,
  transferLooksLikeAfterTrip,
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
    assert.equal(
      bookingIdFromDescription('After-trip charges · booking 63c54e5a-9136-47b9-bc6a-d7be9f5413a3'),
      '63c54e5a-9136-47b9-bc6a-d7be9f5413a3',
    );
    assert.equal(bookingIdFromDescription('After-trip charges'), null);
    assert.equal(transferLooksLikeAfterTrip('After-trip charges'), true);
    assert.equal(transferLooksLikeAfterTrip('RentYourRide host payout · booking abc'), false);
  });

  it('adds a second transfer for the same trip and leaves the rest as other', () => {
    const allocated = allocatePayoutCredits([
      { bookingId: 'trip-a', cents: 13050, kind: 'trip' },
      { bookingId: 'trip-b', cents: 8700, kind: 'trip' },
      { bookingId: 'trip-a', cents: 3000, kind: 'after' },
      { bookingId: 'trip-c', cents: 3000, kind: 'after' },
      { bookingId: null, cents: 500, kind: 'other' },
    ]);
    assert.equal(allocated.trips.length, 3);
    assert.deepEqual(allocated.trips[0], { bookingId: 'trip-a', tripCents: 13050, afterCents: 3000 });
    assert.equal(allocated.trips[1].tripCents, 8700);
    assert.equal(allocated.trips[2].afterCents, 3000);
    assert.equal(allocated.otherCents, 500);
    const summed = allocated.trips.reduce((sum, trip) => sum + trip.tripCents + trip.afterCents, 0) + allocated.otherCents;
    assert.equal(summed, 28250);
  });

  it('shows bank names in title case and the guest first name', () => {
    assert.equal(titleCaseBankName('STRIPE TEST BANK'), 'Stripe Test Bank');
    assert.equal(titleCaseBankName('TD CANADA TRUST'), 'TD Canada Trust');
    assert.equal(titleCaseBankName(''), 'Bank');
    assert.equal(guestFirstName({ firstName: 'Michael' }, { guestName: 'Guest' }), 'Michael');
    assert.equal(guestFirstName(null, { guestName: 'Walk Guest' }), 'Walk');
    assert.equal(guestFirstName(null, {}), 'Guest');
  });

  it('only creates a payout by hand when the schedule is manual', () => {
    assert.equal(canCreateManualPayout('manual'), true);
    assert.equal(canCreateManualPayout('daily'), false);
    assert.equal(canCreateManualPayout('weekly'), false);
  });
});
