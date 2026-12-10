/** Normalize Stripe card.wallet.type to our API values. */
export function normalizeWalletType(
  raw: string | null | undefined,
): 'apple_pay' | 'google_pay' | null {
  const t = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
  if (t === 'apple_pay' || t === 'applepay') return 'apple_pay';
  if (t === 'google_pay' || t === 'googlepay') return 'google_pay';
  return null;
}

export function walletDisplayName(
  walletType: string | null | undefined,
): 'Apple Pay' | 'Google Pay' | null {
  const n = normalizeWalletType(walletType);
  if (n === 'apple_pay') return 'Apple Pay';
  if (n === 'google_pay') return 'Google Pay';
  return null;
}

/** Checkout / extension when an off-session wallet hold or charge fails. */
export function walletChargeFailedMessage(
  walletType: string | null | undefined,
): string {
  const name = walletDisplayName(walletType) || 'Apple Pay';
  return `Your ${name} card couldn't be used. Tap ${name} again or choose another card.`;
}

/** "Apple Pay · Visa •••• 4242" / "Visa •••• 4242" / "Apple Pay". */
export function formatPaymentMethodLabel(pm: {
  brand?: string | null;
  last4?: string | null;
  walletType?: string | null;
} | null): string {
  if (!pm) return '—';
  let brand = (pm.brand || 'Card').trim() || 'Card';
  brand = brand.charAt(0).toUpperCase() + brand.slice(1);
  const last4 = pm.last4 ? String(pm.last4).replace(/\D/g, '').slice(-4) : '';
  const cardBit = last4 ? `${brand} •••• ${last4}` : brand;
  const wallet = walletDisplayName(pm.walletType);
  if (wallet) return `${wallet} · ${cardBit}`;
  return cardBit;
}
