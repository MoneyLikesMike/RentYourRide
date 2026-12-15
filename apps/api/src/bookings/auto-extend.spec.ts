import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extensionDayCounts } from './extension-quote';
import { autoExtendBlockedMessage, autoExtendCopy, autoExtendEndLabel, decideAutoExtend, type AutoExtendInput } from './auto-extend';

const H = 3600000;
const D = 24 * H;
// Winnipeg is UTC-5 all year (2026): 14:30 local = 19:30Z.
const at = (day: number, hour: number, minute = 0) => Date.UTC(2026, 11, day, hour + 5, minute);

function input(over: Partial<AutoExtendInput> & { trip?: Partial<AutoExtendInput['trip']> } = {}): AutoExtendInput {
  const { trip, ...rest } = over;
  return {
    guestId: 'g1',
    listingId: 'l1',
    newStartMs: at(6, 14, 30),
    newEndMs: at(7, 14, 30),
    instantBooking: true,
    trip: {
      id: 't1',
      status: 'active',
      guestUserId: 'g1',
      listingId: 'l1',
      bookingDates: { start: at(3, 14, 30), end: at(6, 14, 30) },
      lifecycle: {},
      pendingExtension: false,
      ...trip,
    },
    ...rest,
  };
}

describe('auto-extend decision', () => {
  it('back-to-back (new start = current end) extends the trip', () => {
    const v = decideAutoExtend(input());
    assert.equal(v.applies, true);
    if (v.applies) {
      assert.equal(v.mode, 'live');
      assert.equal(v.previousEndMs, at(6, 14, 30));
    }
  });

  it('a gap up to 24 hours still extends (gap hours are charged by the quote)', () => {
    const v = decideAutoExtend(input({ newStartMs: at(7, 11), newEndMs: at(8, 11) }));
    assert.equal(v.applies, true);
    // The example: ends 14:30, new booking 11:00 the next day to 11:00 the day after → +2 days.
    const { extraDays } = extensionDayCounts(at(3, 14, 30), at(6, 14, 30), at(8, 11));
    assert.equal(extraDays, 2);
  });

  it('exactly 24 hours after the end still extends; one minute more is a new booking', () => {
    assert.equal(decideAutoExtend(input({ newStartMs: at(7, 14, 30), newEndMs: at(8, 14, 30) })).applies, true);
    const far = decideAutoExtend(input({ newStartMs: at(7, 14, 31), newEndMs: at(8, 14, 30) }));
    assert.equal(far.applies, false);
    assert.equal(!far.applies && far.reason, 'too_far');
    assert.equal(!far.applies && far.silent, true);
  });

  it('a start that overlaps the current trip extends it', () => {
    const v = decideAutoExtend(input({ newStartMs: at(5, 10), newEndMs: at(8, 10) }));
    assert.equal(v.applies, true);
  });

  it('a car that was returned is a new booking', () => {
    const v = decideAutoExtend(input({ trip: { lifecycle: { guestCheckedOutAt: at(6, 9) }, status: 'checkout_pending' } }));
    assert.equal(v.applies, false);
    const v2 = decideAutoExtend(input({ trip: { lifecycle: { guestCheckedOutAt: at(6, 9) } } }));
    assert.equal(!v2.applies && v2.reason, 'returned');
  });

  it('a different guest or a different ride is a new booking', () => {
    assert.equal(decideAutoExtend(input({ guestId: 'g2' })).applies, false);
    assert.equal(decideAutoExtend(input({ listingId: 'l2' })).applies, false);
  });

  it('completed, cancelled and other statuses are never extended', () => {
    for (const status of ['completed', 'cancelled', 'pending_host', 'extension_pending', 'extension_declined', 'declined', 'no_show']) {
      assert.equal(decideAutoExtend(input({ trip: { status } })).applies, false, status);
    }
  });

  it('confirmed, checkin_pending, active and extended qualify', () => {
    for (const status of ['active', 'extended']) {
      assert.equal(decideAutoExtend(input({ trip: { status }, instantBooking: false })).applies, true, status);
    }
    for (const status of ['confirmed', 'checkin_pending']) {
      const v = decideAutoExtend(input({ trip: { status } }));
      assert.equal(v.applies && v.mode, 'upcoming');
    }
  });

  it('a trip not started yet on a host-approval listing is a plain booking', () => {
    const v = decideAutoExtend(input({ trip: { status: 'confirmed' }, instantBooking: false }));
    assert.equal(v.applies, false);
    assert.equal(!v.applies && v.silent, true);
  });

  it('tells the guest when it cannot extend (end before current end, extension already waiting)', () => {
    const a = decideAutoExtend(input({ newStartMs: at(5, 10), newEndMs: at(6, 10) }));
    assert.equal(!a.applies && a.silent, false);
    const b = decideAutoExtend(input({ trip: { pendingExtension: true } }));
    assert.equal(!b.applies && b.reason, 'extension_pending');
    assert.match(!b.applies ? b.message ?? '' : '', /new trip/);
  });

  it('starts before the trip itself began are not an extension', () => {
    assert.equal(decideAutoExtend(input({ newStartMs: at(1, 9), newEndMs: at(8, 9) })).applies, false);
  });
});

describe('auto-extend copy', () => {
  it('live trip wording', () => {
    const end = autoExtendEndLabel(at(8, 11), 'America/Winnipeg');
    assert.equal(end, 'Dec 8 at 11:00 AM');
    assert.equal(
      autoExtendCopy({ mode: 'live', tripNumber: 'RYR-ABCD', newEndLabel: end, days: 2, totalDollars: 110, needsHost: false }),
      "You still have this car. We'll extend your trip to Dec 8 at 11:00 AM: 2 days, $110.00.",
    );
  });

  it('upcoming trip wording does not claim the guest has the car', () => {
    const text = autoExtendCopy({ mode: 'upcoming', tripNumber: 'RYR-ABCD', newEndLabel: 'Dec 8 at 11:00 AM', days: 1, totalDollars: 55, needsHost: false });
    assert.match(text, /follows your trip RYR-ABCD/);
    assert.doesNotMatch(text, /still have this car/);
    assert.match(text, /1 day,/);
  });

  it('says the host has to approve when they do', () => {
    assert.match(
      autoExtendCopy({ mode: 'live', tripNumber: 'RYR-ABCD', newEndLabel: 'x', days: 1, totalDollars: 1, needsHost: true }),
      /host needs to approve/,
    );
  });
});

describe('auto-extend blocked message', () => {
  it('keeps the host limit sentence and always says what happens next', () => {
    assert.equal(
      autoExtendBlockedMessage('That return would run into the next trip'),
      "We couldn't extend your trip to those dates. That return would run into the next trip. We'll book them as a new trip.",
    );
    assert.equal(autoExtendBlockedMessage(), "We couldn't extend your trip to those dates. We'll book them as a new trip.");
  });
});

describe('auto-extend copy with a late extension fee', () => {
  it('mentions the fee only when one is included', () => {
    const base = { mode: 'live' as const, tripNumber: 'RYR-ABCD', newEndLabel: 'Dec 8 at 11:00 AM', days: 1, totalDollars: 77, needsHost: true };
    assert.doesNotMatch(autoExtendCopy(base), /late extension fee/);
    const text = autoExtendCopy({ ...base, lateFeeDollars: 22 });
    assert.match(text, /includes a late extension fee of \$22\.00/);
    assert.match(text, /host needs to approve it\.$/);
  });
});
