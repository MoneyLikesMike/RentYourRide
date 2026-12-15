import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hostMayCloseStatus,
  payoutHeldUntilEnd,
  payoutMayRelease,
  sanitizeLifecyclePatch,
  transitionVerdict,
  tripMayEnd,
} from './trip-completion';
import { hostPayoutScheduleForBooking } from './host-payout-schedule';
import { payoutRetryDue } from './after-trip-payout';

// The rules are behind TRIP_COMPLETION_RULES; most tests run with it on.
process.env.TRIP_COMPLETION_RULES = '1';

const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);
const HOUR = 3600_000;
const trip = (status: string, endOffset: number, lifecycle: Record<string, unknown> = {}) => ({
  status,
  bookingDates: { start: NOW - 48 * HOUR, end: NOW + endOffset },
  lifecycle,
});

describe('when a trip may end', () => {
  it('not before its end time unless the guest has checked out', () => {
    assert.equal(tripMayEnd(trip('active', 5 * HOUR), NOW), false);
    assert.equal(tripMayEnd(trip('active', 5 * HOUR, { guestCheckedOutAt: NOW - HOUR }), NOW), true);
    assert.equal(tripMayEnd(trip('active', -HOUR), NOW), true);
  });
});

describe('completing a trip', () => {
  it('the guest cannot complete from check-in or an active trip', () => {
    for (const status of ['checkin_pending', 'active', 'extended', 'extension_declined', 'confirmed']) {
      assert.equal(transitionVerdict('completed', 'guest', trip(status, -HOUR, { guestCheckedOutAt: NOW }), NOW).ok, false, status);
    }
  });

  it('the host may close a started trip at any time, but not one that never started', () => {
    for (const status of ['active', 'extended', 'extension_declined', 'checkout_pending']) {
      assert.equal(transitionVerdict('completed', 'host', trip(status, 5 * HOUR), NOW).ok, true, status);
    }
    for (const status of ['checkin_pending', 'confirmed', 'pending_host']) {
      assert.equal(transitionVerdict('completed', 'host', trip(status, 5 * HOUR), NOW).ok, false, status);
    }
  });

  it('the guest completes only when both sides have checked out', () => {
    assert.equal(transitionVerdict('completed', 'guest', trip('checkout_pending', -HOUR), NOW).ok, false);
    assert.equal(
      transitionVerdict('completed', 'guest', trip('checkout_pending', -HOUR, { guestCheckedOutAt: 1, hostCheckoutTripEndedAt: 2 }), NOW).ok,
      true,
    );
  });

  it('either side can start checkout once the trip is under way', () => {
    assert.equal(transitionVerdict('checkout_pending', 'host', trip('active', 5 * HOUR), NOW).ok, true);
    assert.equal(transitionVerdict('checkout_pending', 'guest', trip('active', 5 * HOUR), NOW).ok, true);
  });

  it('only started trips are closable by the host', () => {
    assert.equal(hostMayCloseStatus('active'), true);
    assert.equal(hostMayCloseStatus('extended'), true);
    assert.equal(hostMayCloseStatus('confirmed'), false);
    assert.equal(hostMayCloseStatus('active', false), false);
  });
});

describe('host payout hold', () => {
  it('a trip closed early is held until the booked end', () => {
    const t = trip('completed', 5 * HOUR, { hostCheckoutTripEndedAt: NOW });
    assert.equal(payoutMayRelease(t, NOW), false);
    assert.equal(payoutHeldUntilEnd(t, NOW), NOW + 5 * HOUR);
  });

  it('releases once the guest has checked out', () => {
    const t = trip('completed', 5 * HOUR, { hostCheckoutTripEndedAt: NOW - 1, guestCheckedOutAt: NOW });
    assert.equal(payoutMayRelease(t, NOW), true);
    assert.equal(payoutHeldUntilEnd(t, NOW), null);
  });

  it('releases automatically when the booked end time passes', () => {
    const t = trip('completed', 5 * HOUR, { hostCheckoutTripEndedAt: NOW });
    assert.equal(payoutMayRelease(t, NOW + 5 * HOUR - 1), false);
    assert.equal(payoutMayRelease(t, NOW + 5 * HOUR), true);
    assert.equal(payoutHeldUntilEnd(t, NOW + 6 * HOUR), null);
  });

  it('a normal trip past its end is never held', () => {
    assert.equal(payoutMayRelease(trip('completed', -HOUR), NOW), true);
  });
});

describe('with TRIP_COMPLETION_RULES off', () => {
  const off = false;
  it('changes nothing about completing, closing or paying', () => {
    assert.equal(transitionVerdict('completed', 'guest', trip('active', 5 * HOUR), NOW, off).ok, true);
    assert.equal(transitionVerdict('checkout_pending', 'host', trip('active', 5 * HOUR), NOW, off).ok, true);
    assert.equal(hostMayCloseStatus('active', off), false);
    assert.equal(payoutMayRelease(trip('completed', 5 * HOUR), NOW, off), true);
    assert.equal(payoutHeldUntilEnd(trip('completed', 5 * HOUR), NOW, off), null);
  });

  it('keeps the key allowlist and server-key stripping, but leaves the two timestamps as sent', () => {
    const safe = sanitizeLifecyclePatch(
      {
        guestCheckedOutAt: 123,
        hostCheckoutTripEndedAt: 456,
        stripeChargeId: 'ch_other',
        hostTransferId: 'tr_1',
        afterTripCharges: { status: 'none' },
        guestReturnPhotos: ['x'],
      },
      { role: 'host', booking: trip('active', 5 * HOUR), now: NOW, rules: off },
    );
    assert.deepEqual(safe, { guestCheckedOutAt: 123, hostCheckoutTripEndedAt: 456 });
  });

  it('the env switch is read at call time', () => {
    const before = process.env.TRIP_COMPLETION_RULES;
    try {
      delete process.env.TRIP_COMPLETION_RULES;
      assert.equal(payoutHeldUntilEnd(trip('completed', 5 * HOUR), NOW), null);
      process.env.TRIP_COMPLETION_RULES = '1';
      assert.equal(payoutHeldUntilEnd(trip('completed', 5 * HOUR), NOW), NOW + 5 * HOUR);
    } finally {
      process.env.TRIP_COMPLETION_RULES = before;
    }
  });
});

describe('lifecycle patches from the apps', () => {
  it('keeps only trip fields; drops payment and payout state', () => {
    const safe = sanitizeLifecyclePatch(
      {
        guestCheckInDamageNotes: 'scratch',
        stripeChargeId: 'ch_other',
        hostTransferId: 'tr_1',
        hostPayoutParts: [],
        afterTripCharges: { status: 'none' },
        completedAt: 1,
      },
      { role: 'guest', booking: trip('active', HOUR), now: NOW },
    );
    assert.deepEqual(safe, { guestCheckInDamageNotes: 'scratch' });
  });

  it('only the guest can stamp guestCheckedOutAt, with the server clock, and never twice', () => {
    const ask = { guestCheckedOutAt: 123 };
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'host', booking: trip('checkout_pending', HOUR), now: NOW }), {});
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'guest', booking: trip('checkin_pending', HOUR), now: NOW }), {});
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'guest', booking: trip('checkout_pending', HOUR), now: NOW }), {
      guestCheckedOutAt: NOW,
    });
    assert.deepEqual(
      sanitizeLifecyclePatch(ask, { role: 'guest', booking: trip('checkout_pending', HOUR, { guestCheckedOutAt: 77 }), now: NOW }),
      { guestCheckedOutAt: 77 },
    );
  });

  it('only the host stamps hostCheckoutTripEndedAt, with the server clock, and never twice', () => {
    const ask = { hostCheckoutTripEndedAt: 1 };
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'guest', booking: trip('checkout_pending', -HOUR), now: NOW }), {});
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'host', booking: trip('confirmed', 5 * HOUR), now: NOW }), {});
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'host', booking: trip('active', 5 * HOUR), now: NOW }), {
      hostCheckoutTripEndedAt: NOW,
    });
    assert.deepEqual(
      sanitizeLifecyclePatch(ask, { role: 'host', booking: trip('checkout_pending', 5 * HOUR, { hostCheckoutTripEndedAt: 9 }), now: NOW }),
      { hostCheckoutTripEndedAt: 9 },
    );
  });

  it('a host stamping both keys only gets their own, and the guest stamp never moves the payout hold', () => {
    let booking = trip('active', 5 * HOUR);
    const hostPatch = sanitizeLifecyclePatch(
      { guestCheckedOutAt: 1, hostCheckoutTripEndedAt: 1 },
      { role: 'host', booking, now: NOW },
    );
    booking = { ...booking, lifecycle: hostPatch };
    assert.deepEqual(hostPatch, { hostCheckoutTripEndedAt: NOW });
    assert.equal(tripMayEnd(booking, NOW), false);
  });
});

describe('payout hold shows up for the host and retries', () => {
  it('the payout schedule is scheduled for the booked end while held, readable by older builds', () => {
    const view = hostPayoutScheduleForBooking({
      status: 'completed',
      startMs: NOW - 48 * HOUR,
      endMs: NOW + 5 * HOUR,
      tripDays: 2,
      hostNetCents: 10000,
      dailyPortionCents: 10000,
      extrasCents: 0,
      deliveryCents: 0,
      parts: [],
      holdUntilEndMs: NOW + 5 * HOUR,
      nowMs: NOW,
    });
    assert.equal(view.heldUntilEnd, true);
    assert.equal(view.releaseBy, NOW + 5 * HOUR);
    // What a build that predates the flag renders: "Next part: $100.00 on <date> · Week 1 of 1".
    assert.equal(view.mode, 'long');
    assert.equal(view.nextDueAt, NOW + 5 * HOUR);
    assert.equal(view.nextAmountCents, 10000);
    assert.equal(view.week, 1);
    assert.equal(view.weeks, 1);
  });

  it('a held charge payout is retried each pass until the hold lifts', () => {
    assert.equal(payoutRetryDue({ payoutStatus: 'held', transferId: null, nextPayoutRetryAt: null }, NOW), true);
    assert.equal(payoutRetryDue({ payoutStatus: 'paid', transferId: 'tr_1' }, NOW), false);
  });
});
