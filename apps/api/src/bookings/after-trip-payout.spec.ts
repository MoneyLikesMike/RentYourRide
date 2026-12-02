import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PAYOUT_RETRY_MS,
  PAYOUT_SUPPORT_AFTER_MS,
  applyPayoutAttempt,
  payoutRetryDue,
} from './after-trip-payout';

const T = Date.UTC(2026, 11, 1, 17, 0);

describe('after-trip host payout', () => {
  it('keeps the charge pending when the transfer fails, then pays on the next retry', () => {
    const failed = applyPayoutAttempt(null, T, null);
    assert.equal(failed.payoutStatus, 'pending');
    assert.equal(failed.transferId, null);
    assert.equal(failed.payoutPendingSince, T);
    assert.equal(failed.nextPayoutRetryAt, T + PAYOUT_RETRY_MS);
    assert.equal(failed.flaggedSupport, false);
    assert.equal(payoutRetryDue(failed, T + PAYOUT_RETRY_MS - 1), false);
    assert.equal(payoutRetryDue(failed, T + PAYOUT_RETRY_MS), true);

    const paid = applyPayoutAttempt(failed, T + PAYOUT_RETRY_MS, 'tr_retry');
    assert.equal(paid.payoutStatus, 'paid');
    assert.equal(paid.transferId, 'tr_retry');
    assert.equal(paid.nextPayoutRetryAt, null);
    assert.equal(paid.flaggedSupport, false);
    assert.equal(payoutRetryDue(paid, T + PAYOUT_RETRY_MS + 1), false);
  });

  it('flags support when the payout is still failing after 7 days', () => {
    const started = applyPayoutAttempt(null, T, null);
    const still = applyPayoutAttempt(started, T + PAYOUT_SUPPORT_AFTER_MS, null);
    assert.equal(still.payoutStatus, 'support');
    assert.equal(still.supportFlaggedAt, T + PAYOUT_SUPPORT_AFTER_MS);
    assert.equal(still.flaggedSupport, true);
    assert.equal(still.transferId, null);
    assert.equal(payoutRetryDue(still, T + PAYOUT_SUPPORT_AFTER_MS + PAYOUT_RETRY_MS), true);

    const again = applyPayoutAttempt(still, T + PAYOUT_SUPPORT_AFTER_MS + PAYOUT_RETRY_MS, null);
    assert.equal(again.payoutStatus, 'support');
    assert.equal(again.flaggedSupport, false);
    assert.equal(again.supportFlaggedAt, still.supportFlaggedAt);
  });
});
