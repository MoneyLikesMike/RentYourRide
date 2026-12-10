import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatPaymentMethodLabel,
  normalizeWalletType,
  walletChargeFailedMessage,
  walletDisplayName,
} from './wallet-labels';

describe('wallet labels', () => {
  it('normalizes Stripe wallet types', () => {
    assert.equal(normalizeWalletType('apple_pay'), 'apple_pay');
    assert.equal(normalizeWalletType('applePay'), 'apple_pay');
    assert.equal(normalizeWalletType('google_pay'), 'google_pay');
    assert.equal(normalizeWalletType('link'), null);
  });

  it('formats Apple Pay / Google Pay receipt labels', () => {
    assert.equal(walletDisplayName('apple_pay'), 'Apple Pay');
    assert.equal(
      formatPaymentMethodLabel({
        brand: 'visa',
        last4: '4242',
        walletType: 'apple_pay',
      }),
      'Apple Pay · Visa •••• 4242',
    );
    assert.equal(
      formatPaymentMethodLabel({
        brand: 'mastercard',
        last4: '4444',
        walletType: 'google_pay',
      }),
      'Google Pay · Mastercard •••• 4444',
    );
    assert.equal(
      formatPaymentMethodLabel({ brand: 'visa', last4: '4242' }),
      'Visa •••• 4242',
    );
  });

  it('wallet charge failure copy', () => {
    assert.equal(
      walletChargeFailedMessage('apple_pay'),
      "Your Apple Pay card couldn't be used. Tap Apple Pay again or choose another card.",
    );
    assert.equal(
      walletChargeFailedMessage('google_pay'),
      "Your Google Pay card couldn't be used. Tap Google Pay again or choose another card.",
    );
  });
});
