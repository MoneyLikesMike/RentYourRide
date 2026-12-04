type StripeErr = {
  code?: string;
  type?: string;
  decline_code?: string;
  raw?: { code?: string; decline_code?: string };
};

/** Plain words for a Stripe card error. Null when this is not a card decline. */
export function cardDeclineMessage(err: unknown): string | null {
  const e = (err || {}) as StripeErr;
  const decline = e.decline_code || e.raw?.decline_code || '';
  const code = e.code || e.raw?.code || '';
  const type = e.type || '';
  if (decline === 'insufficient_funds') return "There isn't enough money on this card.";
  if (decline === 'expired_card') return 'This card has expired.';
  if (code === 'card_declined' || type === 'StripeCardError' || decline) {
    return "Your bank didn't approve this payment. Try another card.";
  }
  return null;
}
