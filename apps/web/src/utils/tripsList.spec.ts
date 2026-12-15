import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calendarFit } from './hostTripCopy';
import { guestReturned, hostCheckInChip, hostTodayKind, mergedNote, pastReason, splitHostUpcoming, type Trip } from './tripsList';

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

  const H = 3600000;
  const at = Date.parse('2026-12-07T17:00:00Z');
  const dated = (id: string, status: string, start: number, end: number, startDate: string, endDate: string, extra: Record<string, unknown> = {}) =>
    ({ ...trip(id, status, start, end, extra), bookingDates: { start, end, startDate, endDate, timeZone: 'America/Winnipeg' } }) as unknown as Trip;
  const bucketOf = (b: Trip) => {
    const groups = splitHostUpcoming([b], at);
    return (['reply', 'inspect', 'missed', 'today', 'road', 'week', 'later', 'open'] as const).find((k) => groups[k].length) || null;
  };

  it('keeps a pickup today that hasn’t started in Today, with Check in with guest until the host checks in', () => {
    const b = dated('a', 'confirmed', at + 2 * H, at + 50 * H, '2026-12-07', '2026-12-09');
    assert.equal(bucketOf(b), 'today');
    assert.equal(hostTodayKind(b), 'pickup');
    assert.equal(hostCheckInChip(b, at), 'Check in with guest');
    assert.equal(hostCheckInChip({ ...b, status: 'checkin_pending', hostCheckInPhotos: ['x'] } as Trip, at), null);
  });

  it('moves a trip that started today to On the road, with Check in with guest only within 2 hours', () => {
    const b = dated('b', 'active', at - H, at + 47 * H, '2026-12-07', '2026-12-09', { tripStartedAt: at - H });
    assert.equal(bucketOf(b), 'road');
    assert.equal(hostCheckInChip(b, at), 'Check in with guest');
    assert.equal(hostCheckInChip(b, at + 2 * H), null);
    assert.equal(hostCheckInChip({ ...b, hostCheckInPhotos: ['x'] } as Trip, at), null);
  });

  it('puts a returned trip in Ready to inspect', () => {
    assert.equal(bucketOf(dated('c', 'checkout_pending', at - 30 * H, at + 2 * H, '2026-12-06', '2026-12-07')), 'inspect');
  });

  it('keeps a return due today in Today as a return', () => {
    const b = dated('d', 'active', at - 26 * H, at + 3 * H, '2026-12-06', '2026-12-07', { tripStartedAt: at - 26 * H });
    assert.equal(bucketOf(b), 'today');
    assert.equal(hostTodayKind(b), 'return');
    assert.equal(hostCheckInChip(b, at), null);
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

describe('daily booking moved into an extension', () => {
  const merged = trip('m', 'cancelled', NOW - 3 * DAY, NOW - 2 * DAY, {
    mergedInto: { bookingId: 'x', tripNumber: 'RYR-6BFA', note: 'Moved to extension on RYR-6BFA' },
    cancelledBy: 'guest',
  });

  it('reads "Moved to extension on RYR-xxxx" for guest and host', () => {
    assert.equal(mergedNote(merged), 'Moved to extension on RYR-6BFA');
    assert.equal(pastReason(merged, 'guest'), 'Moved to extension on RYR-6BFA');
    assert.equal(pastReason(merged, 'host'), 'Moved to extension on RYR-6BFA');
  });

  it('an ordinary cancelled trip is unchanged', () => {
    const plain = trip('p', 'cancelled', NOW - 3 * DAY, NOW - 2 * DAY, { cancelledBy: 'guest' });
    assert.equal(mergedNote(plain), '');
    assert.equal(pastReason(plain, 'guest'), 'Cancelled by you · Refunded');
  });
});

describe('hostCheckInChip after an extension', () => {
  const start = NOW - 3 * DAY;
  it('a running trip the host never checked in on is not "not finished" once the 2-hour window is over', () => {
    const extended = trip('e', 'extended', start, NOW + 2 * DAY, { extensionApprovedByHost: true });
    assert.equal(hostCheckInChip(extended, NOW), null);
    const pending = trip('p', 'extension_pending', start, NOW + DAY);
    assert.equal(hostCheckInChip(pending, NOW), null);
  });
  it('is the same answer before and after the host approves, so the badge does not flip', () => {
    const before = trip('x', 'extension_pending', start, NOW + DAY);
    const after = trip('x', 'extended', start, NOW + 2 * DAY);
    assert.equal(hostCheckInChip(before, NOW), hostCheckInChip(after, NOW));
  });
  it('still shows inside the window', () => {
    const fresh = trip('f', 'active', NOW - 3600000, NOW + DAY, { guestTripStartedAt: NOW - 3600000 });
    assert.equal(hostCheckInChip(fresh, NOW), 'Check in with guest');
  });
});
