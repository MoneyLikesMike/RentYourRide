import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  changedAutoMessages,
  DEFAULT_AUTO_MESSAGES,
  normalizeAutoMessages,
} from './autoMessages';

describe('autoMessages dirty save', () => {
  it('loading then saving with no edits sends nothing', () => {
    // Server GET already merges defaults; client normalizes the same way.
    const loaded = normalizeAutoMessages({
      booked: { enabled: true, text: DEFAULT_AUTO_MESSAGES.booked.text },
      day_before: null,
      before_return: { enabled: true, text: '' },
      after_checkout: { enabled: false, text: DEFAULT_AUTO_MESSAGES.after_checkout.text },
    });
    const baseline = normalizeAutoMessages(loaded);
    const current = { ...baseline, booked: { ...baseline.booked } };
    assert.equal(changedAutoMessages(baseline, current), null);
  });

  it('only sends keys the host changed', () => {
    const baseline = normalizeAutoMessages(null);
    const current = {
      ...baseline,
      booked: { enabled: false, text: baseline.booked.text },
      after_checkout: { enabled: true, text: 'Thanks {guest}!' },
    };
    assert.deepEqual(changedAutoMessages(baseline, current), {
      booked: { enabled: false, text: baseline.booked.text },
      after_checkout: { enabled: true, text: 'Thanks {guest}!' },
    });
  });
});
