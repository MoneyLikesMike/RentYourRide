import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatZonedClock,
  isTripEndOnOrBeforeStart,
  isTripStartInPast,
  listingTimeZone,
  normalizeBookingDates,
  parseTimeLabel,
  timeZoneShortName,
  tripDateFromClient,
  zonedWallTimeToUtc,
} from './booking-time';

const WPG = 'America/Winnipeg';
const iso = (ms: number) => new Date(ms).toISOString();

describe('listingTimeZone', () => {
  it('reads the province from the address', () => {
    assert.equal(listingTimeZone({ pickupAddress: '136 Market Ave, Winnipeg, MB R3B 3N2, Canada' }), WPG);
    assert.equal(listingTimeZone({ pickupAddress: '100 Queen St W, Toronto, ON M5H 2N2, Canada' }), 'America/Toronto');
    assert.equal(listingTimeZone({ pickupAddress: '800 Robson St, Vancouver, British Columbia' }), 'America/Vancouver');
  });

  it('infers timezone from city when the address has no province', () => {
    assert.equal(listingTimeZone({ city: 'West Vancouver', pickupAddress: 'West Vancouver' }), 'America/Vancouver');
    assert.equal(listingTimeZone({ city: 'Toronto', pickupAddress: 'Toronto' }), 'America/Toronto');
    assert.equal(listingTimeZone({ city: 'Winnipeg', pickupAddress: 'Winnipeg' }), WPG);
  });

  it('infers timezone from coordinates when city/province are missing', () => {
    assert.equal(
      listingTimeZone({ latitude: 49.35, longitude: -123.23 }),
      'America/Vancouver',
    );
    assert.equal(
      listingTimeZone({ city: 'Unknown Hamlet', latitude: 44.29, longitude: -77.47 }),
      'America/Toronto',
    );
  });

  it('defaults to Winnipeg when nothing usable is present', () => {
    assert.equal(listingTimeZone({ pickupAddress: '12 Lake on the Hill Rd' }), WPG);
    assert.equal(listingTimeZone(null), WPG);
  });
});

describe('zonedWallTimeToUtc', () => {
  it('converts car-local wall time, including across DST', () => {
    assert.equal(iso(zonedWallTimeToUtc('2026-10-12', 12 * 60, WPG)), '2026-10-12T17:00:00.000Z');
    assert.equal(iso(zonedWallTimeToUtc('2026-12-12', 12 * 60, WPG)), '2026-12-12T17:00:00.000Z');
    assert.equal(iso(zonedWallTimeToUtc('2026-10-12', 12 * 60, 'America/Toronto')), '2026-10-12T16:00:00.000Z');
  });

  it('uses the 2026 Winnipeg winter offset from current tz data', () => {
    assert.equal(iso(zonedWallTimeToUtc('2026-12-04', 10 * 60, WPG)), '2026-12-04T15:00:00.000Z');
  });

  it('uses the offset on the target date, not “today” (a5500c4d-style Oct 31 6:30 PM)', () => {
    // Oct 31 2026 is still CDT (UTC−5) under both pre- and post-2026e Winnipeg data.
    // Saving with a December CST (UTC−6) offset wrongly yields 00:30Z; target-date offset is 23:30Z.
    assert.equal(iso(zonedWallTimeToUtc('2026-10-31', 18 * 60 + 30, WPG)), '2026-10-31T23:30:00.000Z');
  });

  it('handles the America/Toronto spring-forward gap and post-gap wall times', () => {
    const tor = 'America/Toronto';
    // 2027-03-14: clocks jump 02:00 → 03:00. 01:30 is still EST (UTC−5); 03:30 is EDT (UTC−4).
    assert.equal(iso(zonedWallTimeToUtc('2027-03-14', 1 * 60 + 30, tor)), '2027-03-14T06:30:00.000Z');
    assert.equal(iso(zonedWallTimeToUtc('2027-03-14', 3 * 60 + 30, tor)), '2027-03-14T07:30:00.000Z');
  });

  it('converts a July Toronto booking using July’s offset even when “today” is December', () => {
    const tor = 'America/Toronto';
    // July is EDT (UTC−4). A December CST-style UTC−5 conversion would wrongly yield 23:30Z.
    assert.equal(iso(zonedWallTimeToUtc('2027-07-15', 18 * 60 + 30, tor)), '2027-07-15T22:30:00.000Z');
  });
});

describe('parseTimeLabel', () => {
  it('parses app time labels', () => {
    assert.equal(parseTimeLabel('10:00 AM'), 600);
    assert.equal(parseTimeLabel('12:00 PM'), 720);
    assert.equal(parseTimeLabel('12:30 AM'), 30);
    assert.equal(parseTimeLabel('9:30 PM'), 21 * 60 + 30);
    assert.equal(parseTimeLabel('nonsense'), null);
  });
});

describe('tripDateFromClient', () => {
  it('prefers the explicit trip date', () => {
    assert.equal(tripDateFromClient(Date.UTC(2026, 9, 12, 4), '2026-10-12', WPG), '2026-10-12');
  });

  it('reads midnight sent by older app builds in any Canadian timezone', () => {
    assert.equal(tripDateFromClient(Date.parse('2026-10-12T04:00:00Z'), undefined, WPG), '2026-10-12'); // Toronto
    assert.equal(tripDateFromClient(Date.parse('2026-10-12T05:00:00Z'), undefined, WPG), '2026-10-12'); // Winnipeg
    assert.equal(tripDateFromClient(Date.parse('2026-10-12T07:00:00Z'), undefined, WPG), '2026-10-12'); // Vancouver
  });

  it('reads a full date-time in the car timezone', () => {
    assert.equal(tripDateFromClient(Date.parse('2026-10-12T14:00:00Z'), undefined, WPG), '2026-10-12');
  });
});

describe('normalizeBookingDates', () => {
  it('Toronto guest on the website picking 10:00 AM gets 10:00 AM car time', () => {
    const d = normalizeBookingDates(
      {
        start: Date.parse('2026-10-12T14:00:00Z'),
        end: Date.parse('2026-10-13T14:00:00Z'),
        startTime: '10:00 AM',
        endTime: '10:00 AM',
        startDate: '2026-10-12',
        endDate: '2026-10-13',
      },
      WPG,
    )!;
    assert.equal(iso(d.start), '2026-10-12T15:00:00.000Z');
    assert.equal(iso(d.end), '2026-10-13T15:00:00.000Z');
    assert.equal(d.startTime, '10:00 AM');
    assert.equal(d.timeZone, WPG);
  });

  it('older app builds (midnight + label) get the real trip time instead of midnight', () => {
    const d = normalizeBookingDates(
      {
        start: Date.parse('2026-09-10T05:00:00Z'),
        end: Date.parse('2026-09-11T05:00:00Z'),
        startTime: '9:30 PM',
        endTime: '10:30 PM',
      },
      WPG,
    )!;
    assert.equal(iso(d.start), '2026-09-11T02:30:00.000Z');
    assert.equal(iso(d.end), '2026-09-12T03:30:00.000Z');
    assert.equal(d.startDate, '2026-09-10');
    assert.equal(d.endDate, '2026-09-11');
  });

  it('rejects missing dates', () => {
    assert.equal(normalizeBookingDates({ start: 'x' }, WPG), null);
  });
});

describe('timeZoneShortName', () => {
  it('uses generic names', () => {
    assert.equal(timeZoneShortName(WPG), 'CT');
    assert.equal(timeZoneShortName('America/Toronto'), 'ET');
  });
});

describe('formatZonedClock', () => {
  it('formats Dec 5 2026 15:00Z in America/Winnipeg as 10:00 AM', () => {
    assert.equal(formatZonedClock(Date.parse('2026-12-05T15:00:00.000Z'), WPG), '10:00 AM');
  });
});

describe('isTripStartInPast', () => {
  it('rejects starts before now and allows starts at/after now', () => {
    const now = Date.parse('2026-10-16T18:00:00.000Z');
    assert.equal(isTripStartInPast(now - 1, now), true);
    assert.equal(isTripStartInPast(now, now), false);
    assert.equal(isTripStartInPast(now + 60_000, now), false);
    assert.equal(isTripStartInPast(Number.NaN, now), false);
  });
});

describe('isTripEndOnOrBeforeStart', () => {
  it('rejects end before start and equal instants; allows same-day later end', () => {
    const start = Date.parse('2026-10-20T15:00:00.000Z');
    assert.equal(isTripEndOnOrBeforeStart(start - 1, start), true);
    assert.equal(isTripEndOnOrBeforeStart(start, start), true);
    assert.equal(isTripEndOnOrBeforeStart(start + 60_000, start), false);
    // Same calendar day, later wall time
    assert.equal(
      isTripEndOnOrBeforeStart(
        Date.parse('2026-10-20T22:00:00.000Z'),
        Date.parse('2026-10-20T15:00:00.000Z'),
      ),
      false,
    );
  });
});
