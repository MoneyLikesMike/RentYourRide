import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RIDES_LOAD_FAILED, ridesDetail } from './format';

test('ridesDetail: no rides', () => {
  assert.equal(ridesDetail(0, 0), 'No rides yet');
});

test('ridesDetail: counts', () => {
  assert.equal(ridesDetail(1, 8), '1 listed · 8 drafts');
  assert.equal(ridesDetail(0, 1), '1 draft');
});

test('ridesDetail: a failed load never says "No rides yet"', () => {
  assert.equal(ridesDetail(0, 0, true), RIDES_LOAD_FAILED);
  assert.equal(RIDES_LOAD_FAILED, 'Couldn’t load your rides');
});

test('paymentMethodName reads as a person would say it', async () => {
  const { paymentMethodName } = await import('./format');
  assert.equal(paymentMethodName({ brand: 'visa', last4: '4242' }), 'Visa ending 4242');
  assert.equal(paymentMethodName({ brand: 'mastercard', last4: '4444', walletType: 'apple_pay' }), 'Apple Pay, Mastercard ending 4444');
  assert.equal(paymentMethodName({ brand: 'amex' }), 'Amex');
});
