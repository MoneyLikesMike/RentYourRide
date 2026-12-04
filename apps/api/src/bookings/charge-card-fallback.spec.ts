import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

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
});
