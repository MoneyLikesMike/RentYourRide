import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { refreshSearchDates, startOfDay } from './bookingDatesDefaults.js';

function day(year, month, date) {
  return startOfDay(new Date(year, month - 1, date)).getTime();
}

describe('refreshSearchDates', () => {
  const now = new Date(2026, 11, 4, 12, 38, 0);

  it('moves a passed pickup to the next half hour and keeps the trip length', () => {
    const dates = {
      start: day(2026, 12, 3),
      end: day(2026, 12, 6),
      startTime: '10:00 AM',
      endTime: '10:00 AM',
    };
    const next = refreshSearchDates(dates, now);
    assert.equal(next.startTime, '1:00 PM');
    assert.equal(next.endTime, '1:00 PM');
    assert.equal(next.start, day(2026, 12, 4));
    assert.equal(next.end, day(2026, 12, 7));
  });

  it('clears a range that has already ended', () => {
    const dates = {
      start: day(2026, 12, 1),
      end: day(2026, 12, 3),
      startTime: '10:00 AM',
      endTime: '10:00 AM',
    };
    assert.equal(refreshSearchDates(dates, now), null);
  });

  it('leaves a future pickup alone', () => {
    const dates = {
      start: day(2026, 12, 5),
      end: day(2026, 12, 8),
      startTime: '10:00 AM',
      endTime: '10:00 AM',
    };
    assert.equal(refreshSearchDates(dates, now), dates);
  });
});
