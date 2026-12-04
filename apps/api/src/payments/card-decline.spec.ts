import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cardDeclineMessage } from './card-decline';

describe('card decline copy', () => {
  it('uses the bank reason when Stripe sends one', () => {
    assert.equal(
      cardDeclineMessage({ code: 'card_declined', decline_code: 'insufficient_funds' }),
      "There isn't enough money on this card.",
    );
    assert.equal(
      cardDeclineMessage({ type: 'StripeCardError', raw: { decline_code: 'expired_card' } }),
      'This card has expired.',
    );
  });

  it('uses the generic line for other declines', () => {
    assert.equal(
      cardDeclineMessage({ code: 'card_declined' }),
      "Your bank didn't approve this payment. Try another card.",
    );
    assert.equal(cardDeclineMessage({ code: 'api_error' }), null);
  });
});