import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extensionHoldIdempotencyKey } from './extension-quote';

/** Pure rule for chargeWithBookingCardOrDefault — never retry the same card. */
export function resolveChargeFallback(opts: {
  primaryId: string | null;
  defaultId: string | null;
}): { action: 'primary' | 'fallback' | 'fail'; paymentMethodId?: string } {
  if (opts.primaryId) {
    if (opts.defaultId && opts.defaultId !== opts.primaryId) {
      return { action: 'fallback', paymentMethodId: opts.defaultId };
    }
    return { action: 'fail' };
  }
  if (opts.defaultId) return { action: 'fallback', paymentMethodId: opts.defaultId };
  return { action: 'fail' };
}

/** Stripe idempotency must include the payment method so a fallback is a new attempt. */
export function offSessionIdempotencyKey(
  bookingId: string,
  purpose: string,
  paymentMethodId: string,
): string {
  return `${bookingId}_${purpose}_${paymentMethodId}`;
}

describe('chargeWithBookingCardOrDefault fallback', () => {
  it('does not retry the same card when there is no different default', () => {
    assert.deepEqual(resolveChargeFallback({ primaryId: 'pm_1', defaultId: 'pm_1' }), {
      action: 'fail',
    });
    assert.deepEqual(resolveChargeFallback({ primaryId: 'pm_1', defaultId: null }), {
      action: 'fail',
    });
  });

  it('falls back only to a different default card', () => {
    assert.deepEqual(resolveChargeFallback({ primaryId: 'pm_1', defaultId: 'pm_2' }), {
      action: 'fallback',
      paymentMethodId: 'pm_2',
    });
  });

  it('uses a distinct idempotency key per payment method', () => {
    const a = offSessionIdempotencyKey('b1', 'after_trip_charges', 'pm_1');
    const b = offSessionIdempotencyKey('b1', 'after_trip_charges', 'pm_2');
    assert.notEqual(a, b);
    assert.equal(a, 'b1_after_trip_charges_pm_1');
  });

  it('keys extension holds per request, requested end and payment method', () => {
    assert.equal(
      extensionHoldIdempotencyKey('b1', 0, 1700000000000, 'pm_1'),
      'b1_ext_0_1700000000000_pm_1',
    );
    assert.notEqual(
      extensionHoldIdempotencyKey('b1', 0, 1700000000000, 'pm_1'),
      extensionHoldIdempotencyKey('b1', 0, 1700000000001, 'pm_1'),
    );
  });

  it('gives a new request for the same return after a decline its own hold', () => {
    assert.notEqual(
      extensionHoldIdempotencyKey('b1', 0, 1700000000000, 'pm_1'),
      extensionHoldIdempotencyKey('b1', 1, 1700000000000, 'pm_1'),
    );
  });
});
