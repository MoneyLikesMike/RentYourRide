import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  adminPayoutStatusLabel,
  classifyAdminPayout,
  isAdminPayoutAttention,
  normalizeAdminPayoutStatus,
} from './admin-payout-status';

describe('classifyAdminPayout', () => {
  it('puts support ahead of a transfer; past schedule without Stripe failure is overdue', () => {
    assert.equal(classifyAdminPayout({ status: 'support', transferId: 'tr_1' }), 'flagged');
    assert.equal(
      classifyAdminPayout({ status: 'pending', nextRetryAt: 1, nowMs: Date.now() }),
      'overdue',
    );
    assert.equal(
      classifyAdminPayout({
        status: 'scheduled',
        scheduledAt: '2025-12-03T03:00:00.000Z',
        nowMs: Date.parse('2025-12-09T12:00:00.000Z'),
      }),
      'overdue',
    );
    assert.equal(
      classifyAdminPayout({
        status: 'pending',
        stripeFailure: 'The bank account could not be verified',
        nextRetryAt: 1,
      }),
      'failed',
    );
    assert.equal(
      classifyAdminPayout({ status: 'scheduled', payoutsPaused: true }),
      'held',
    );
    assert.equal(
      classifyAdminPayout({ status: 'pending', transferId: 'tr_1', payoutsPaused: true }),
      'sent',
    );
    assert.equal(
      classifyAdminPayout({ status: 'pending', noPayoutAccount: true }),
      'no_account',
    );
  });

  it('maps paid, sent, and scheduled', () => {
    // Lifecycle paid = Connect transfer done → Sent (not yet in the bank).
    assert.equal(classifyAdminPayout({ status: 'paid', transferId: 'tr_1' }), 'sent');
    assert.equal(classifyAdminPayout({ status: 'scheduled', transferId: 'tr_week' }), 'sent');
    assert.equal(
      classifyAdminPayout({ status: 'paid', transferId: 'tr_1', bankArrived: true }),
      'in_bank',
    );
    assert.equal(classifyAdminPayout({ status: 'in_bank', transferId: 'tr_1' }), 'in_bank');
    assert.equal(classifyAdminPayout({ status: 'scheduled' }), 'scheduled');
    // Status alone never makes Sent / In bank — need a transfer id (72A8 trip row).
    assert.equal(classifyAdminPayout({ status: 'sent' }), 'scheduled');
    assert.equal(classifyAdminPayout({ status: 'paid' }), 'scheduled');
    assert.equal(normalizeAdminPayoutStatus('in bank'), 'in_bank');
    assert.equal(normalizeAdminPayoutStatus('overdue not sent'), 'overdue');
    assert.equal(normalizeAdminPayoutStatus('nope'), null);
  });

  it('puts a transferred row in exactly one of Sent or In bank', () => {
    const sent = classifyAdminPayout({ status: 'paid', transferId: 'tr_78a7' });
    const bank = classifyAdminPayout({
      status: 'paid',
      transferId: 'tr_78a7',
      bankArrived: true,
    });
    assert.equal(sent, 'sent');
    assert.equal(bank, 'in_bank');
    assert.notEqual(sent, bank);
  });

  it('labels amount mismatch and counts it as Overview attention', () => {
    assert.equal(adminPayoutStatusLabel('amount_mismatch'), 'Amount mismatch');
    assert.equal(normalizeAdminPayoutStatus('amount_mismatch'), 'amount_mismatch');
    assert.equal(isAdminPayoutAttention('amount_mismatch'), true);
    assert.equal(isAdminPayoutAttention('failed'), true);
    assert.equal(isAdminPayoutAttention('sent'), false);
  });
});
