import Constants from 'expo-constants';

/** Stripe publishable key (pk_test_… or pk_live_…). Never put the secret key in the app. */
export function getStripePublishableKey() {
  try {
    const fromEnv = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    if (fromEnv && String(fromEnv).trim()) {
      return String(fromEnv).trim();
    }
  } catch (_) {
    /* ignore */
  }
  const extra = Constants.expoConfig?.extra || {};
  if (extra.stripePublishableKey && String(extra.stripePublishableKey).trim()) {
    return String(extra.stripePublishableKey).trim();
  }
  return '';
}

export function isStripeConfigured() {
  return Boolean(getStripePublishableKey());
}

/** Real SetupIntent client secrets contain `_secret_`. */
export function isStripeClientSecret(clientSecret) {
  return typeof clientSecret === 'string' && clientSecret.includes('_secret_');
}

/**
 * Apple Pay is off unless EXPO_PUBLIC_APPLE_PAY_ENABLED=true.
 * Keep the merchant entitlement / Stripe plugin merchantIdentifier off while this is false
 * (Guideline 2.1 PassKit rejection on 3.0.x).
 */
export function isApplePayConfigured() {
  try {
    const flag = process.env.EXPO_PUBLIC_APPLE_PAY_ENABLED;
    if (flag == null || String(flag).trim() === '') return false;
    return /^(1|true|yes)$/i.test(String(flag).trim());
  } catch (_) {
    return false;
  }
}

const DEFAULT_APPLE_PAY_MERCHANT_ID = 'merchant.com.rentyourride.ios';

/** Apple Pay merchant identifier — must match Apple Developer + Stripe Dashboard. */
export function getStripeMerchantIdentifier() {
  try {
    const fromEnv = process.env.EXPO_PUBLIC_STRIPE_MERCHANT_IDENTIFIER;
    if (fromEnv && String(fromEnv).trim()) {
      return String(fromEnv).trim();
    }
  } catch (_) {
    /* ignore */
  }
  const extra = Constants.expoConfig?.extra || {};
  if (extra.stripeMerchantIdentifier && String(extra.stripeMerchantIdentifier).trim()) {
    return String(extra.stripeMerchantIdentifier).trim();
  }
  return DEFAULT_APPLE_PAY_MERCHANT_ID;
}
