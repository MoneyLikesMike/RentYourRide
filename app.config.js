/** @type {import('expo/config').ExpoConfig} */
require('dotenv').config();
const appJson = require('./app.json');

function applePayEnabled() {
  const flag = process.env.EXPO_PUBLIC_APPLE_PAY_ENABLED;
  if (flag == null || String(flag).trim() === '') return false;
  return /^(1|true|yes)$/i.test(String(flag).trim());
}

module.exports = () => {
  const extra = { ...(appJson.expo.extra || {}) };
  const enableApplePay = applePayEnabled();

  if (process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim()) {
    extra.stripePublishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY.trim();
  }
  if (process.env.EXPO_PUBLIC_API_URL?.trim()) {
    const url = process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/$/, '');
    extra.apiUrl = url;
    extra.devApiUrl = url;
    // bedev / local → useDevApi; production backend → production
    extra.useDevApi = /bedev\.|localhost|127\.0\.0\.1/.test(url);
  }
  if (process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY?.trim()) {
    extra.googlePlacesApiKey = process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY.trim();
  }
  if (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim()) {
    extra.googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID.trim();
  }
  if (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim()) {
    extra.googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID.trim();
  }

  // Expo push tokens need an EAS project id (SDK 53 throws "No projectId found" without one).
  if (process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim()) {
    extra.eas = { ...(extra.eas || {}), projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID.trim() };
  }

  // Only expose a merchant ID when Apple Pay is explicitly enabled for this build.
  if (enableApplePay) {
    const merchant =
      process.env.EXPO_PUBLIC_STRIPE_MERCHANT_IDENTIFIER?.trim() ||
      'merchant.com.rentyourride.ios';
    extra.stripeMerchantIdentifier = merchant;
  } else {
    extra.stripeMerchantIdentifier = '';
  }

  const plugins = (appJson.expo.plugins || []).map((plugin) => {
    if (!Array.isArray(plugin) || plugin[0] !== '@stripe/stripe-react-native') return plugin;
    const opts = { ...(plugin[1] || {}), enableGooglePay: false };
    if (enableApplePay) {
      opts.enableApplePay = true;
      opts.merchantIdentifier =
        extra.stripeMerchantIdentifier || 'merchant.com.rentyourride.ios';
    } else {
      delete opts.enableApplePay;
      delete opts.merchantIdentifier;
    }
    return [plugin[0], opts];
  });

  // PassKit merchant entitlement only when the flag is on (App Store-safe when off).
  if (enableApplePay) {
    plugins.push('./plugins/withApplePayWhenEnabled');
  }

  return {
    ...appJson,
    expo: {
      ...appJson.expo,
      extra,
      plugins,
    },
  };
};
