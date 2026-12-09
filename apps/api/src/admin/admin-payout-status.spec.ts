import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyAdminPayout, normalizeAdminPayoutStatus } from './admin-payout-status';

describe('classifyAdminPayout', () => {
  it('puts support and retries ahead of a transfer', () => {
    assert.equal(classifyAdminPayout({ status: 'support', transferId: 'tr_1' }), 'flagged');
    assert.equal(classifyAdminPayout({ status: 'pending', nextRetryAt: 1 }), 'failed');
  });

  it('maps paid, sent, and scheduled', () => {
    assert.equal(classifyAdminPayout({ status: 'paid', transferId: 'tr_1' }), 'in_bank');
    assert.equal(classifyAdminPayout({ status: 'scheduled', transferId: 'tr_week' }), 'sent');
    assert.equal(classifyAdminPayout({ status: 'scheduled' }), 'scheduled');
    assert.equal(normalizeAdminPayoutStatus('in bank'), 'in_bank');
    assert.equal(normalizeAdminPayoutStatus('nope'), null);
  });
});
