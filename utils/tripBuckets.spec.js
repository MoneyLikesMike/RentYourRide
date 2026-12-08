import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hostCheckInChip, hostTodayKind, splitHostUpcoming } from './tripBuckets.js';

const H = 60 * 60 * 1000;
const now = Date.parse('2026-12-07T17:00:00Z');
const zone = 'America/Winnipeg';
const trip = (id, status, start, end, startDate, endDate, extra = {}) => ({
  id,
  status,
  bookingDates: { start, end, startDate, endDate, timeZone: zone },
  ...extra,
});
const bucketOf = (booking, at = now) => {
  const groups = splitHostUpcoming([booking], at);
  return ['reply', 'inspect', 'missed', 'today', 'road', 'week', 'later', 'open'].find((key) => groups[key].length) || null;
};

describe('host trips list', () => {
  it('a pickup today that hasn’t started is in Today, with Check in with guest until the host checks in', () => {
    const b = trip('a', 'confirmed', now + 2 * H, now + 50 * H, '2026-12-07', '2026-12-09');
    assert.equal(bucketOf(b), 'today');
    assert.equal(hostTodayKind(b), 'pickup');
    assert.equal(hostCheckInChip(b, now), 'Check in with guest');
    const checkedIn = { ...b, status: 'checkin_pending', hostCheckInPhotos: ['x'] };
    assert.equal(bucketOf(checkedIn), 'today');
    assert.equal(hostCheckInChip(checkedIn, now), null);
  });

  it('a trip that started today is On the road, with Check in with guest only within 2 hours', () => {
    const b = trip('b', 'active', now - H, now + 47 * H, '2026-12-07', '2026-12-09', { tripStartedAt: now - H });
    assert.equal(bucketOf(b), 'road');
    assert.equal(hostCheckInChip(b, now), 'Check in with guest');
    assert.equal(hostCheckInChip(b, now + 2 * H), null);
    assert.equal(hostCheckInChip({ ...b, hostCheckInPhotos: ['x'] }, now), null);
  });

  it('a returned trip is Ready to inspect', () => {
    const b = trip('c', 'checkout_pending', now - 30 * H, now + 2 * H, '2026-12-06', '2026-12-07');
    assert.equal(bucketOf(b), 'inspect');
    assert.equal(bucketOf({ ...b, bookingDates: { ...b.bookingDates, end: now - H } }), 'inspect');
  });

  it('a return due today stays in Today as a return', () => {
    const b = trip('d', 'active', now - 26 * H, now + 3 * H, '2026-12-06', '2026-12-07', { tripStartedAt: now - 26 * H });
    assert.equal(bucketOf(b), 'today');
    assert.equal(hostTodayKind(b), 'return');
    assert.equal(hostCheckInChip(b, now), null);
  });

  it('missed pickups and overdue returns keep their own sections', () => {
    assert.equal(bucketOf(trip('e', 'confirmed', now - H, now + 47 * H, '2026-12-07', '2026-12-09')), 'missed');
    assert.equal(bucketOf(trip('f', 'active', now - 50 * H, now - H, '2026-12-05', '2026-12-07')), 'open');
  });
});
