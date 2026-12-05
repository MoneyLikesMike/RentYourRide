import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { startOfDay } from './bookingDatesDefaults.js';
import {
  clampBookingDatesToTripLimits,
  listingTripConstraints,
  parseTripConstraintDays,
  tripLengthRejectionMessage,
} from './tripConstraints.js';

function day(year, month, date) {
  return startOfDay(new Date(year, month - 1, date)).getTime();
}

describe('parseTripConstraintDays', () => {
  it('parses day/week/month labels and numbers', () => {
    assert.equal(parseTripConstraintDays('1 day'), 1);
    assert.equal(parseTripConstraintDays('2 weeks'), 14);
    assert.equal(parseTripConstraintDays(3), 3);
    assert.equal(parseTripConstraintDays(''), null);
  });

  it('parses year labels', () => {
    assert.equal(parseTripConstraintDays('1 year'), 365);
    assert.equal(parseTripConstraintDays('2 years'), 730);
  });
});

describe('clampBookingDatesToTripLimits', () => {
  it('shortens a multi-day search range to a 1-day max without looping', () => {
    const listing = { extras: { longestTrip: '1 day' } };
    const search = {
      start: day(2026, 12, 5),
      end: day(2026, 12, 11),
      startTime: '10:00 AM',
      endTime: '10:00 AM',
    };
    const clamped = clampBookingDatesToTripLimits(search, listing);
    assert.notEqual(clamped, search);
    assert.equal(clamped.start, search.start);
    assert.equal(clamped.end, day(2026, 12, 5));
    assert.equal(tripLengthRejectionMessage(clamped, listing), null);
    // Stable when already valid — same reference (no render-loop fuel).
    assert.equal(clampBookingDatesToTripLimits(clamped, listing), clamped);
  });

  it('keeps a valid 1-day selection for checkout → back', () => {
    const listing = { maxTripDays: 1, minTripDays: 1 };
    const oneDay = {
      start: day(2026, 12, 5),
      end: day(2026, 12, 5),
      startTime: '10:00 AM',
      endTime: '10:00 AM',
    };
    const next = clampBookingDatesToTripLimits(oneDay, listingTripConstraints(listing));
    assert.equal(next, oneDay);
    assert.equal(tripLengthRejectionMessage(oneDay, listing), null);
  });

  it('rejects a range longer than the listing allows', () => {
    const listing = { extras: { longestTrip: '1 day' } };
    const tooLong = {
      start: day(2026, 12, 5),
      end: day(2026, 12, 7),
      startTime: '10:00 AM',
      endTime: '10:00 AM',
    };
    assert.match(tripLengthRejectionMessage(tooLong, listing) || '', /longer than 1/);
  });
});

describe('Calendar blocked-day cursor guard', () => {
  it('advances and stops for a 1-day selection', () => {
    const s = new Date(2026, 11, 5);
    const e = new Date(2026, 11, 5);
    const cursor = new Date(s);
    let guard = 0;
    while (cursor <= e && guard < 4000) {
      const before = cursor.getTime();
      cursor.setDate(cursor.getDate() + 1);
      if (cursor.getTime() === before) break;
      guard += 1;
    }
    assert.equal(guard, 1);
  });
});
