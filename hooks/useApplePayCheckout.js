import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useStripe, PlatformPay } from '@stripe/stripe-react-native';
import * as paymentsApi from '../services/paymentsApi';
import { isApplePayConfigured, isStripeClientSecret } from '../constants/stripe';
import {
  APPLE_PAY_DEFERRED_TOTAL_LABEL,
  APPLE_PAY_MANAGEMENT_URL,
  APPLE_PAY_MERCHANT_CART_LABEL,
  APPLE_PAY_PAYMENT_DESCRIPTION,
  formatPaymentMethodLabel,
  hostReplyDeadlineMs,
  normalizeWalletType,
} from '../utils/walletLabels';

function formatAmount(dollars) {
  const n = Number(dollars);
  if (!Number.isFinite(n) || n <= 0) return '0.00';
  return n.toFixed(2);
}

/**
 * Apple Pay cart for SetupIntent.
 *
 * Apple uses the LAST cart item's label as the payee ("Pay <label>"), so the
 * merchant name is always last. Checkout / extension: trip line + Rent Your
 * Ride (both Deferred). Payments (no trip): single pending Immediate line.
 *
 * Full deferredPaymentRequest / merchant-token is still NOT in PlatformPay as
 * of stripe-react-native 0.77. managementURL is ready when Stripe adds it:
 * {@link APPLE_PAY_MANAGEMENT_URL}.
 */
function buildApplePaySetupParams(totalDollars, deferredDateSec) {
  const amount = formatAmount(totalDollars);
  const hasTripAmount = Number(totalDollars) > 0;
  const Deferred = PlatformPay.PaymentType?.Deferred;
  let cartItems;
  if (!hasTripAmount) {
    cartItems = [
      {
        label: APPLE_PAY_MERCHANT_CART_LABEL,
        amount: '0.00',
        paymentType: PlatformPay.PaymentType.Immediate,
        isPending: true,
      },
    ];
  } else if (Deferred) {
    cartItems = [
      {
        label: APPLE_PAY_DEFERRED_TOTAL_LABEL,
        amount,
        paymentType: Deferred,
        deferredDate: deferredDateSec,
      },
      {
        label: APPLE_PAY_MERCHANT_CART_LABEL,
        amount,
        paymentType: Deferred,
        deferredDate: deferredDateSec,
      },
    ];
  } else {
    cartItems = [
      {
        label: APPLE_PAY_MERCHANT_CART_LABEL,
        amount,
        paymentType: PlatformPay.PaymentType.Immediate,
        isPending: true,
      },
    ];
  }
  return {
    applePay: {
      cartItems,
      merchantCountryCode: 'CA',
      currencyCode: 'CAD',
    },
  };
}

function methodFromSetDefault(paymentMethodId, saved) {
  const walletType =
    normalizeWalletType(saved?.walletType) ||
    normalizeWalletType(saved?.type) ||
    'apple_pay';
  const brand = saved?.brand && !normalizeWalletType(saved.brand) ? saved.brand : 'card';
  const last4 = saved?.last4 ? String(saved.last4).replace(/\D/g, '').slice(-4) : null;
  const method = {
    id: paymentMethodId,
    paymentMethodId,
    type: 'card',
    brand,
    last4,
    walletType,
    isDefault: true,
  };
  return {
    ...method,
    label: formatPaymentMethodLabel(method),
  };
}

/**
 * Apple Pay — save via SetupIntent (off_session). No pay-in-full path.
 * Behind EXPO_PUBLIC_APPLE_PAY_ENABLED. iOS only.
 */
export function useApplePayCheckout() {
  const { isPlatformPaySupported, confirmPlatformPaySetupIntent } = useStripe();
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios' || !isApplePayConfigured()) {
      setSupported(false);
      return undefined;
    }
    let mounted = true;
    isPlatformPaySupported()
      .then((result) => {
        if (mounted) setSupported(Boolean(result));
      })
      .catch(() => {
        if (mounted) setSupported(false);
      });
    return () => {
      mounted = false;
    };
  }, [isPlatformPaySupported]);

  /**
   * Save Apple Pay as the guest’s default payment method (SetupIntent).
   * Returns the set-default snapshot (walletType + brand + last4) for labels.
   */
  const savePaymentMethod = useCallback(
    async ({
      amountDollars,
      deferredPaymentDateMs,
      instantBooking,
      pickupMs,
    } = {}) => {
      const { clientSecret } = await paymentsApi.createSetupIntent();
      if (!isStripeClientSecret(clientSecret)) {
        throw new Error('Apple Pay is not available on the server yet.');
      }
      const displayAmount = Number(amountDollars) > 0 ? Number(amountDollars) : 0;
      const deferredMs =
        Number(deferredPaymentDateMs) > 0
          ? Number(deferredPaymentDateMs)
          : hostReplyDeadlineMs({ instantBooking, pickupMs });
      const deferredSec = Math.floor(deferredMs / 1000);
      const { error, setupIntent } = await confirmPlatformPaySetupIntent(
        clientSecret,
        buildApplePaySetupParams(displayAmount, deferredSec),
      );
      if (error) {
        throw new Error(error.message || 'Apple Pay failed');
      }
      const paymentMethodId = setupIntent?.paymentMethodId;
      if (!paymentMethodId) {
        throw new Error('No payment method returned from Apple Pay');
      }
      await paymentsApi.reportPaymentMethodAdded(paymentMethodId);
      const saved = await paymentsApi.setDefaultPaymentMethod(paymentMethodId);
      return methodFromSetDefault(paymentMethodId, saved);
    },
    [confirmPlatformPaySetupIntent],
  );

  /** @deprecated Use savePaymentMethod — wallets are saved, not charged at checkout. */
  const payForBooking = useCallback(
    async (opts) => savePaymentMethod(opts),
    [savePaymentMethod],
  );

  return {
    supported: Platform.OS === 'ios' && isApplePayConfigured() && supported,
    payForBooking,
    savePaymentMethod,
    managementURL: APPLE_PAY_MANAGEMENT_URL,
    paymentDescription: APPLE_PAY_PAYMENT_DESCRIPTION,
  };
}
