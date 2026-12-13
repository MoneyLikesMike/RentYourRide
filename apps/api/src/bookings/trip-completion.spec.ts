import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hostMayCloseTrip,
  payoutMayRelease,
  sanitizeLifecyclePatch,
  transitionVerdict,
  tripMayEnd,
} from './trip-completion';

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
  it('nobody completes from check-in or an active trip', () => {
    for (const status of ['checkin_pending', 'active', 'extended', 'extension_declined', 'confirmed']) {
      for (const role of ['guest', 'host'] as const) {
        const v = transitionVerdict('completed', role, trip(status, -HOUR, { guestCheckedOutAt: NOW }), NOW);
        assert.equal(v.ok, false, `${role} from ${status}`);
      }
    }
  });

  it('the host cannot complete early, but can once the guest has returned or the time has passed', () => {
    assert.equal(transitionVerdict('completed', 'host', trip('checkout_pending', 5 * HOUR), NOW).ok, false);
    assert.equal(
      transitionVerdict('completed', 'host', trip('checkout_pending', 5 * HOUR, { guestCheckedOutAt: NOW - HOUR }), NOW).ok,
      true,
    );
    assert.equal(transitionVerdict('completed', 'host', trip('checkout_pending', -HOUR), NOW).ok, true);
  });

  it('the guest completes only when both sides have checked out', () => {
    assert.equal(transitionVerdict('completed', 'guest', trip('checkout_pending', -HOUR), NOW).ok, false);
    assert.equal(
      transitionVerdict('completed', 'guest', trip('checkout_pending', -HOUR, { guestCheckedOutAt: 1, hostCheckoutTripEndedAt: 2 }), NOW).ok,
      true,
    );
  });

  it('the host cannot start checkout early; the guest can end their own trip', () => {
    assert.equal(transitionVerdict('checkout_pending', 'host', trip('active', 5 * HOUR), NOW).ok, false);
    assert.equal(transitionVerdict('checkout_pending', 'guest', trip('active', 5 * HOUR), NOW).ok, true);
    assert.equal(transitionVerdict('checkout_pending', 'host', trip('active', -HOUR), NOW).ok, true);
  });

  it('charges and no-charge closes follow the same rule', () => {
    assert.equal(hostMayCloseTrip(trip('checkout_pending', 5 * HOUR), NOW).ok, false);
    assert.equal(hostMayCloseTrip(trip('checkout_pending', 5 * HOUR, { guestCheckedOutAt: 1 }), NOW).ok, true);
  });
});

describe('host payout', () => {
  it('a completed trip pays only after a real end', () => {
    assert.equal(payoutMayRelease(trip('completed', 5 * HOUR), NOW), false);
    assert.equal(payoutMayRelease(trip('completed', 5 * HOUR, { guestCheckedOutAt: 1 }), NOW), true);
    assert.equal(payoutMayRelease(trip('completed', -HOUR), NOW), true);
  });
});

describe('with TRIP_COMPLETION_RULES off', () => {
  const off = false;
  it('changes nothing about completing, closing or paying', () => {
    assert.equal(transitionVerdict('completed', 'host', trip('active', 5 * HOUR), NOW, off).ok, true);
    assert.equal(transitionVerdict('checkout_pending', 'host', trip('active', 5 * HOUR), NOW, off).ok, true);
    assert.equal(hostMayCloseTrip(trip('checkout_pending', 5 * HOUR), NOW, off).ok, true);
    assert.equal(payoutMayRelease(trip('completed', 5 * HOUR), NOW, off), true);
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
      assert.equal(transitionVerdict('completed', 'host', trip('active', 5 * HOUR), NOW).ok, true);
      process.env.TRIP_COMPLETION_RULES = '1';
      assert.equal(transitionVerdict('completed', 'host', trip('active', 5 * HOUR), NOW).ok, false);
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

  it('a host cannot forge the trip end before the trip can end', () => {
    const ask = { hostCheckoutTripEndedAt: 1 };
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'host', booking: trip('active', 5 * HOUR), now: NOW }), {});
    assert.deepEqual(sanitizeLifecyclePatch(ask, { role: 'guest', booking: trip('checkout_pending', -HOUR), now: NOW }), {});
    assert.deepEqual(
      sanitizeLifecyclePatch(ask, { role: 'host', booking: trip('checkout_pending', 5 * HOUR, { guestCheckedOutAt: 5 }), now: NOW }),
      { hostCheckoutTripEndedAt: NOW },
    );
  });

  it('forging both stamps via lifecycle does not let the host complete early', () => {
    let booking = trip('active', 5 * HOUR);
    const hostPatch = sanitizeLifecyclePatch(
      { guestCheckedOutAt: 1, hostCheckoutTripEndedAt: 1 },
      { role: 'host', booking, now: NOW },
    );
    booking = { ...booking, lifecycle: hostPatch };
    assert.deepEqual(hostPatch, {});
    assert.equal(tripMayEnd(booking, NOW), false);
  });
});
