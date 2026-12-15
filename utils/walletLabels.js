/** Normalize Stripe / API walletType to apple_pay | google_pay | null. */
export function normalizeWalletType(raw) {
  const t = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');
  if (t === 'apple_pay' || t === 'applepay') return 'apple_pay';
  if (t === 'google_pay' || t === 'googlepay') return 'google_pay';
  return null;
}

export function walletDisplayName(walletType) {
  const n = normalizeWalletType(walletType);
  if (n === 'apple_pay') return 'Apple Pay';
  if (n === 'google_pay') return 'Google Pay';
  return null;
}

/**
 * "Apple Pay · Visa •••• 8789" / "Visa •••• 4242" / "Apple Pay".
 * Matches web `walletMethodLabel` / API `formatPaymentMethodLabel`.
 */
export function formatPaymentMethodLabel(pm) {
  if (!pm) return '—';
  let brand = String(pm.brand || 'Card').trim() || 'Card';
  if (normalizeWalletType(brand)) brand = 'Card';
  brand = brand.charAt(0).toUpperCase() + brand.slice(1);
  const last4 = pm.last4 ? String(pm.last4).replace(/\D/g, '').slice(-4) : '';
  const cardBit = last4 ? `${brand} •••• ${last4}` : brand;
  const wallet = walletDisplayName(pm.walletType) || walletDisplayName(pm.type);
  if (wallet) return `${wallet} · ${cardBit}`;
  return cardBit;
}

/**
 * Host reply / charge-by time for Apple Pay deferredDate (ms).
 * Instant book → pickup; else min(now+8h, pickup).
 */
export function hostReplyDeadlineMs(opts = {}) {
  const now = Number.isFinite(opts.nowMs) ? Number(opts.nowMs) : Date.now();
  const pickup =
    opts.pickupMs != null && Number.isFinite(Number(opts.pickupMs))
      ? Number(opts.pickupMs)
      : null;
  if (opts.instantBooking && pickup != null) return pickup;
  const windowEnd = now + 8 * 60 * 60 * 1000;
  if (pickup == null) return windowEnd;
  return Math.min(windowEnd, pickup);
}

export const APPLE_PAY_MANAGEMENT_URL = 'https://www.rentyourride.ca/profile/payments';
export const APPLE_PAY_PAYMENT_DESCRIPTION =
  'Rent Your Ride — charged when your host accepts';
/** Last cart-item label becomes Apple's payee ("Pay <label>"). */
export const APPLE_PAY_MERCHANT_CART_LABEL = 'Rent Your Ride';
export const APPLE_PAY_DEFERRED_TOTAL_LABEL = 'Trip total (if approved)';
