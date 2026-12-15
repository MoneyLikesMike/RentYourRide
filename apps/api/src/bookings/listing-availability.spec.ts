import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { zonedWallTimeToUtc } from './booking-time';
import {
  blockedRangesForListing,
  listingBlockedForSearch,
  listingUnavailableForSearch,
  clearsTurnover,
  withinWindow,
  earliestPickupMs,
  extensionCap,
  extensionEndAllowed,
  latestExtensionEndMs,
  legacyDayConflict,
  tripRejection,
  usesNewAvailability,
  type AvailabilityListing,
  type OccupiedTrip,
} from './listing-availability';

const TZ = 'America/Winnipeg';

function at(ymd: string, hm: string, tz = TZ) {
  const [hour, minute] = hm.split(':').map(Number);
  return zonedWallTimeToUtc(ymd, hour * 60 + minute, tz);
}

const legacyListing: AvailabilityListing = {
  city: 'Winnipeg',
  hours: null,
  noticeMinutes: null,
  turnoverMinutes: null,
  minTripDays: null,
  maxTripDays: null,
};

const base: AvailabilityListing = {
  city: 'Winnipeg',
  hours: { mode: '24h' },
  noticeMinutes: 0,
  turnoverMinutes: 0,
  minTripDays: 1,
  maxTripDays: 30,
};

describe('listing availability', () => {
  const trip: OccupiedTrip = {
    id: 'a',
    startMs: at('2026-06-10', '10:00'),
    endMs: at('2026-06-12', '10:00'),
  };

  it('an existing listing with no new settings keeps whole-day overlap', () => {
    assert.equal(usesNewAvailability(legacyListing), false);
    const laterSameDay = at('2026-06-12', '16:00');
    const end = at('2026-06-14', '10:00');
    assert.equal(legacyDayConflict(laterSameDay, end, [trip], []), true);
    assert.equal(tripRejection(legacyListing, laterSameDay, end, at('2026-06-01', '09:00'), [trip], []), 'Those dates are no longer available for this vehicle');
    const ranges = blockedRangesForListing({ ...legacyListing, availability: [] }, [trip]);
    assert.equal(ranges.length, 1);
    assert.equal(ranges[0].start, new Date(trip.startMs).toISOString());
    assert.equal(ranges[0].end, new Date(trip.endMs).toISOString());
  });

  it('24h hours allow any clock time, set hours and a closed Sunday do not', () => {
    const start = at('2026-06-14', '09:00');
    const end = at('2026-06-16', '18:00');
    const now = at('2026-06-01', '09:00');
    assert.equal(tripRejection({ ...base, hours: { mode: '24h' } }, start, end, now, [], []), null);
    const same = {
      ...base,
      hours: {
        mode: 'same' as const,
        pickup: { from: '10:00', until: '18:00' },
        return: { from: '08:00', until: '20:00' },
      },
    };
    assert.match(tripRejection(same, start, end, now, [], []) || '', /Pickup/);
    assert.equal(tripRejection(same, at('2026-06-14', '11:00'), at('2026-06-16', '18:00'), now, [], []), null);
    const byDay = {
      ...base,
      hours: {
        mode: 'byDay' as const,
        byDay: {
          sun: null,
          mon: { from: '08:00', until: '20:00' },
          tue: { from: '08:00', until: '20:00' },
          wed: { from: '08:00', until: '20:00' },
          thu: { from: '08:00', until: '20:00' },
          fri: { from: '08:00', until: '20:00' },
          sat: { from: '08:00', until: '20:00' },
        },
      },
    };
    assert.match(tripRejection(byDay, at('2026-06-14', '10:00'), at('2026-06-16', '10:00'), now, [], []) || '', /closed/);
    assert.equal(tripRejection(byDay, at('2026-06-15', '10:00'), at('2026-06-17', '10:00'), now, [], []), null);
  });

  it('right away is immediate, and 30 minutes rounds up across midnight and DST', () => {
    const now = at('2026-06-15', '23:50');
    assert.equal(earliestPickupMs(now, 0, TZ), now);
    const midnight = earliestPickupMs(now, 30, TZ);
    assert.equal(midnight, at('2026-06-16', '00:30'));
    const spring = at('2026-03-08', '01:50');
    assert.equal(earliestPickupMs(spring, 30, TZ), at('2026-03-08', '03:30'));
  });

  it('trip length and blocked days refuse a trip that does not fit', () => {
    const now = at('2026-06-01', '09:00');
    const start = at('2026-06-14', '10:00');
    assert.match(tripRejection({ ...base, minTripDays: 3 }, start, at('2026-06-15', '10:00'), now, [], []) || '', /at least 3/);
    assert.match(tripRejection({ ...base, maxTripDays: 2 }, start, at('2026-06-17', '10:00'), now, [], []) || '', /longer than 2/);
    assert.match(
      tripRejection(
        { ...legacyListing, extras: { longestTrip: '1 day' } },
        start,
        at('2026-06-16', '10:00'),
        now,
        [],
        [],
      ) || '',
      /longer than 1/,
    );
    assert.match(tripRejection(base, start, at('2026-06-16', '10:00'), now, [], ['2026-06-15']) || '', /blocked day/);
    assert.equal(tripRejection(base, start, at('2026-06-16', '10:00'), now, [], ['2026-06-17']), null);
  });

  it('treats an until-before-from window as overnight', () => {
    const overnight = { from: '18:00', until: '02:00' };
    assert.equal(withinWindow(18 * 60, overnight), true);
    assert.equal(withinWindow(1 * 60, overnight), true);
    assert.equal(withinWindow(2 * 60, overnight), true);
    assert.equal(withinWindow(10 * 60, overnight), false);
    assert.equal(withinWindow(17 * 60 + 59, overnight), false);
    const now = at('2026-06-01', '09:00');
    const listing = {
      ...base,
      hours: { mode: 'same' as const, pickup: overnight, return: overnight },
    };
    assert.equal(tripRejection(listing, at('2026-06-15', '22:00'), at('2026-06-16', '01:00'), now, [], []), null);
    assert.match(tripRejection(listing, at('2026-06-15', '10:00'), at('2026-06-16', '01:00'), now, [], []) || '', /Pickup/);
  });

  it('turnover 0, 2 hours, and next day', () => {
    const returned = at('2026-06-12', '10:00');
    assert.equal(clearsTurnover(returned, at('2026-06-12', '10:00'), 0, TZ), true);
    assert.equal(clearsTurnover(returned, at('2026-06-12', '11:00'), 120, TZ), false);
    assert.equal(clearsTurnover(returned, at('2026-06-12', '12:00'), 120, TZ), true);
    assert.equal(clearsTurnover(returned, at('2026-06-12', '18:00'), -1, TZ), false);
    assert.equal(clearsTurnover(returned, at('2026-06-13', '08:00'), -1, TZ), true);
    const now = at('2026-06-01', '09:00');
    const sameDay = tripRejection(
      { ...base, turnoverMinutes: 120 },
      at('2026-06-12', '11:30'),
      at('2026-06-14', '10:00'),
      now,
      [trip],
      [],
    );
    assert.match(sameDay || '', /time between trips/);
    assert.equal(tripRejection(
      { ...base, turnoverMinutes: 120 },
      at('2026-06-12', '12:30'),
      at('2026-06-14', '10:00'),
      now,
      [trip],
      [],
    ), null);
  });

  it('an extension that would hit the next trip buffer is refused', () => {
    const next = at('2026-06-20', '14:00');
    const listing = { ...base, turnoverMinutes: 120 };
    const latest = latestExtensionEndMs(listing, at('2026-06-18', '10:00'), at('2026-06-16', '10:00'), [{ startMs: next, endMs: at('2026-06-22', '10:00') }], []);
    assert.equal(latest, next - 2 * 60 * 60 * 1000);
    assert.equal(tripRejection(listing, at('2026-06-16', '10:00'), at('2026-06-20', '12:00'), at('2026-06-01', '09:00'), [{ startMs: next, endMs: at('2026-06-22', '10:00') }], []), null);
    assert.match(tripRejection(listing, at('2026-06-16', '10:00'), at('2026-06-20', '12:30'), at('2026-06-01', '09:00'), [{ startMs: next, endMs: at('2026-06-22', '10:00') }], []) || '', /time between trips/);
  });

  it('an earlier trip that is still open does not cap the extension', () => {
    const listing = { ...base, turnoverMinutes: 120 };
    const earlier = { startMs: at('2026-06-10', '10:00'), endMs: at('2026-06-12', '10:00') };
    const next = { startMs: at('2026-06-20', '14:00'), endMs: at('2026-06-22', '10:00') };
    assert.equal(
      latestExtensionEndMs(listing, at('2026-06-18', '10:00'), at('2026-06-16', '10:00'), [earlier, next], []),
      next.startMs - 2 * 60 * 60 * 1000,
    );
  });

  it('names the last free return day when the next trip caps an extension', () => {
    const next = { startMs: at('2026-06-25', '10:00'), endMs: at('2026-06-27', '10:00') };
    const cap = extensionCap({
      listing: base,
      currentEndMs: at('2026-06-18', '10:00'),
      originalDays: 2,
      originalStartMs: at('2026-06-16', '10:00'),
      obstacles: [],
      trips: [next],
      blockedYmds: [],
    });
    assert.equal(cap.maxExtraDays, 6);
    assert.equal(cap.limitLabel, 'Available until Wed, Jun 24');
    const none = extensionCap({
      listing: base,
      currentEndMs: at('2026-06-18', '10:00'),
      originalDays: 2,
      originalStartMs: at('2026-06-16', '10:00'),
      obstacles: [],
      trips: [{ startMs: at('2026-06-18', '12:00'), endMs: at('2026-06-20', '10:00') }],
      blockedYmds: [],
    });
    assert.equal(none.maxExtraDays, 0);
    assert.equal(none.limitLabel, 'That return would run into the next trip');
  });

  it('an exact return before the next trip is available to extend, like booking those dates is', () => {
    // The checkout bug: the trip ends Apr 9 11:00, the next trip starts Apr 11 11:00, turnover 2 h.
    // Booking Apr 10 10:00 to Apr 11 9:00 works, so extending the trip to Apr 11 9:00 must too.
    const listing = { ...base, turnoverMinutes: 120 };
    const end = at('2027-04-09', '11:00');
    const start = at('2027-04-06', '11:00');
    const next = { startMs: at('2027-04-11', '11:00'), endMs: at('2027-04-12', '11:00') };
    const cap = extensionCap({ listing, currentEndMs: end, originalDays: 3, originalStartMs: start, obstacles: [], trips: [next], blockedYmds: [] });
    assert.equal(cap.maxExtraDays, 1, 'the stepper still offers whole days: Apr 10');
    assert.equal(cap.limitLabel, 'Available until Sat, Apr 10');
    const newEnd = at('2027-04-11', '09:00');
    assert.equal(tripRejection(listing, at('2027-04-10', '10:00'), newEnd, at('2027-04-01', '09:00'), [next], []), null, 'a new booking is fine');
    assert.equal(extensionEndAllowed(cap, 2, newEnd), true, 'so is the extension');
    // Past the buffer both say no.
    const late = at('2027-04-11', '09:30');
    assert.match(tripRejection(listing, at('2027-04-10', '10:00'), late, at('2027-04-01', '09:00'), [next], []) || '', /time between trips/);
    assert.equal(extensionEndAllowed(cap, 2, late), false);
    // Whole days still stop at the stepper's limit when there is no room.
    assert.equal(extensionEndAllowed(cap, 3, at('2027-04-12', '11:00')), false);
  });

  it('the longest-trip limit still applies to an exact return', () => {
    const listing = { ...base, turnoverMinutes: 120, maxTripDays: 5 };
    const end = at('2027-04-09', '11:00');
    const cap = extensionCap({ listing, currentEndMs: end, originalDays: 3, originalStartMs: at('2027-04-06', '11:00'), obstacles: [], trips: [], blockedYmds: [] });
    assert.equal(extensionEndAllowed(cap, 2, at('2027-04-11', '10:00')), true);
    assert.equal(extensionEndAllowed(cap, 3, at('2027-04-12', '10:00')), false);
  });

  it('treats a trip that overlaps the searched days as unavailable', () => {
    const booked = {
      start: new Date(at('2026-12-13', '10:00')).toISOString(),
      end: new Date(at('2026-12-15', '10:00')).toISOString(),
    };
    assert.equal(
      listingBlockedForSearch(at('2026-12-12', '10:00'), at('2026-12-14', '10:00'), [booked]),
      true,
    );
    assert.equal(
      listingBlockedForSearch(at('2026-12-16', '10:00'), at('2026-12-18', '10:00'), [booked]),
      false,
    );
  });

  it('a search that starts after a trip ends the same day is not hidden (same as booking)', () => {
    const trips: OccupiedTrip[] = [{ id: 'a', startMs: at('2026-06-08', '10:00'), endMs: at('2026-06-10', '11:00') }];
    const legacyBlocks = [{ start: new Date(trips[0].startMs).toISOString(), end: new Date(trips[0].endMs).toISOString() }];
    const after = [at('2026-06-10', '12:00'), at('2026-06-11', '12:00')] as const;
    assert.equal(listingUnavailableForSearch(base, after[0], after[1], trips, [], legacyBlocks), false);
    assert.equal(tripRejection(base, after[0], after[1], at('2026-06-01', '10:00'), trips, []), null);
    // Still hidden when the times really overlap, or the turnover isn't cleared.
    const during = [at('2026-06-10', '09:00'), at('2026-06-11', '12:00')] as const;
    assert.equal(listingUnavailableForSearch(base, during[0], during[1], trips, [], legacyBlocks), true);
    assert.equal(listingUnavailableForSearch({ ...base, turnoverMinutes: 180 }, after[0], after[1], trips, [], legacyBlocks), true);
  });

  it('logged-in search skips turnover for the guest own trip, still hides overlaps', () => {
    const guestId = 'guest-own';
    const listing = { ...base, turnoverMinutes: 180 };
    const own: OccupiedTrip[] = [
      { id: 'own', guestUserId: guestId, startMs: at('2026-06-08', '10:00'), endMs: at('2026-06-10', '11:00') },
    ];
    const atReturn = [at('2026-06-10', '11:00'), at('2026-06-11', '11:00')] as const;
    const during = [at('2026-06-10', '09:00'), at('2026-06-11', '11:00')] as const;
    // Logged out / other guest: turnover still hides a start at return time.
    assert.equal(listingUnavailableForSearch(listing, atReturn[0], atReturn[1], own, [], []), true);
    assert.equal(listingUnavailableForSearch(listing, atReturn[0], atReturn[1], own, [], [], 'someone-else'), true);
    // Own guest: show the car when starting at return time.
    assert.equal(listingUnavailableForSearch(listing, atReturn[0], atReturn[1], own, [], [], guestId), false);
    // Overlap with own trip stays hidden.
    assert.equal(listingUnavailableForSearch(listing, during[0], during[1], own, [], [], guestId), true);
  });

  it('older rides keep the whole-day rule in search', () => {
    const trips: OccupiedTrip[] = [{ id: 'a', startMs: at('2026-06-08', '10:00'), endMs: at('2026-06-10', '11:00') }];
    const legacyBlocks = [{ start: new Date(trips[0].startMs).toISOString(), end: new Date(trips[0].endMs).toISOString() }];
    assert.equal(listingUnavailableForSearch(legacyListing, at('2026-06-10', '12:00'), at('2026-06-11', '12:00'), trips, [], legacyBlocks), true);
  });

  it('a blocked day hides a ride from search', () => {
    assert.equal(listingUnavailableForSearch(base, at('2026-06-10', '12:00'), at('2026-06-11', '12:00'), [], ['2026-06-11'], []), true);
  });
});
