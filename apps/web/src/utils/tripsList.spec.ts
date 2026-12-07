import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calendarFit } from './hostTripCopy';
import { guestReturned, splitHostUpcoming, type Trip } from './tripsList';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 6, 18);

function trip(id: string, status: string, start: number, end: number, extra: Record<string, unknown> = {}): Trip {
  return {
    id,
    status,
    listingId: 'ride-1',
    guestName: 'Quinn Guest',
    bookingDates: { start, end, timeZone: 'America/Winnipeg' },
    ...extra,
  } as unknown as Trip;
}

describe('guestReturned', () => {
  it('is true once the guest has checked out and the host has not closed the trip', () => {
    assert.equal(guestReturned(trip('a', 'checkout_pending', NOW - 3 * DAY, NOW - DAY, { guestCheckedOutAt: NOW - DAY })), true);
  });

  it('is false while the return is not finished', () => {
    assert.equal(guestReturned(trip('a', 'checkout_pending', NOW - 3 * DAY, NOW - DAY)), false);
    assert.equal(guestReturned(trip('a', 'active', NOW - 3 * DAY, NOW + DAY, { guestCheckedOutAt: NOW })), false);
  });
});

describe('splitHostUpcoming', () => {
  it('puts returned trips in the inspect bucket, not overdue', () => {
    const returned = trip('r', 'checkout_pending', NOW - 3 * DAY, NOW - DAY, { guestCheckedOutAt: NOW - DAY });
    const overdue = trip('o', 'active', NOW - 3 * DAY, NOW - DAY);
    const groups = splitHostUpcoming([returned, overdue], NOW);
    assert.deepEqual(groups.inspect.map((b) => b.id), ['r']);
    assert.deepEqual(groups.open.map((b) => b.id), ['o']);
    assert.equal(groups.count, 2);
  });
});

describe('calendarFit', () => {
  it('names a trip that crosses a month with both months', () => {
    const other = trip('e', 'active', Date.UTC(2026, 10, 27, 16), Date.UTC(2026, 11, 7, 16));
    const ask = trip('d', 'extension_pending', Date.UTC(2026, 11, 6, 17), Date.UTC(2026, 11, 8, 17));
    const fit = calendarFit(ask, [other]);
    assert.equal(fit.kind, 'conflict');
    assert.match(fit.text, /Nov 27 – Dec 7/);
  });
});
