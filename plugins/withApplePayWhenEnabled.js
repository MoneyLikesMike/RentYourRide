const {
  withEntitlementsPlist,
  createRunOncePlugin,
} = require('@expo/config-plugins');

/**
 * Adds PassKit merchant entitlement only when EXPO_PUBLIC_APPLE_PAY_ENABLED is on.
 * Keeps App Store / TestFlight builds without the entitlement when the flag is off
 * (Guideline 2.1 PassKit).
 */
function withApplePayWhenEnabled(config) {
  const flag = process.env.EXPO_PUBLIC_APPLE_PAY_ENABLED;
  const enabled = flag != null && /^(1|true|yes)$/i.test(String(flag).trim());
  if (!enabled) return config;

  const merchant =
    process.env.EXPO_PUBLIC_STRIPE_MERCHANT_IDENTIFIER?.trim() ||
    config.extra?.stripeMerchantIdentifier ||
    'merchant.com.rentyourride.ios';

  return withEntitlementsPlist(config, (cfg) => {
    cfg.modResults['com.apple.developer.in-app-payments'] = [merchant];
    return cfg;
  });
}

module.exports = createRunOncePlugin(
  withApplePayWhenEnabled,
  'withApplePayWhenEnabled',
  '1.0.0',
);
