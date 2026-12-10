import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useStripe, PlatformPay } from '@stripe/stripe-react-native';
import * as paymentsApi from '../services/paymentsApi';
import { isApplePayConfigured, isStripeClientSecret } from '../constants/stripe';

function formatAmount(dollars) {
  return Number(dollars).toFixed(2);
}

/**
 * Apple Pay cart for saving a card (SetupIntent). Uses a Deferred line when the
 * SDK supports PaymentType.Deferred (iOS 15+); otherwise Immediate with $0.
 *
 * Full Apple Pay deferredPaymentRequest / MPAN: as of stripe-react-native 0.76,
 * PlatformPay.PaymentRequestType only has Recurring | AutomaticReload | MultiMerchant
 * — not Deferred. Prefer upgrading past 0.45 toward latest; use Deferred cart items
 * for the sheet copy until Stripe adds deferredPaymentRequest. Keep behind
 * EXPO_PUBLIC_APPLE_PAY_ENABLED.
 */
function buildApplePaySetupParams(label, totalDollars, deferredDateSec) {
  const amount = formatAmount(totalDollars);
  const Deferred = PlatformPay.PaymentType?.Deferred;
  const cartItem = Deferred
    ? {
        label,
        amount,
        paymentType: Deferred,
        deferredDate: deferredDateSec,
      }
    : {
        label,
        amount: '0.00',
        paymentType: PlatformPay.PaymentType.Immediate,
      };
  return {
    applePay: {
      cartItems: [cartItem],
      merchantCountryCode: 'CA',
      currencyCode: 'CAD',
    },
  };
}

/**
 * Apple Pay — save via SetupIntent (off_session). No pay-in-full path.
 * Behind EXPO_PUBLIC_APPLE_PAY_ENABLED for the next build (prepare only).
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
   * Replaces the old payForBooking PaymentIntent path.
   */
  const savePaymentMethod = useCallback(
    async ({ amountDollars, description, deferredPaymentDateMs } = {}) => {
      const { clientSecret } = await paymentsApi.createSetupIntent();
      if (!isStripeClientSecret(clientSecret)) {
        throw new Error('Apple Pay is not available on the server yet.');
      }
      const displayAmount = Number(amountDollars) > 0 ? Number(amountDollars) : 0;
      const deferredSec = Math.floor(
        (Number(deferredPaymentDateMs) > 0
          ? Number(deferredPaymentDateMs)
          : Date.now() + 8 * 60 * 60 * 1000) / 1000,
      );
      const { error, setupIntent } = await confirmPlatformPaySetupIntent(
        clientSecret,
        buildApplePaySetupParams(
          description || 'Rent Your Ride — charged when your host accepts',
          displayAmount,
          deferredSec,
        ),
      );
      if (error) {
        throw new Error(error.message || 'Apple Pay failed');
      }
      const paymentMethodId = setupIntent?.paymentMethodId;
      if (!paymentMethodId) {
        throw new Error('No payment method returned from Apple Pay');
      }
      await paymentsApi.setDefaultPaymentMethod(paymentMethodId);
      return {
        type: 'apple_pay',
        id: paymentMethodId,
        paymentMethodId,
        brand: 'apple_pay',
        last4: 'Pay',
        walletType: 'apple_pay',
      };
    },
    [confirmPlatformPaySetupIntent],
  );

  /** @deprecated Use savePaymentMethod — wallets are saved, not charged at checkout. */
  const payForBooking = useCallback(
    async (opts) => savePaymentMethod(opts),
    [savePaymentMethod],
  );

  return { supported, payForBooking, savePaymentMethod };
}
