import { useCallback, useMemo, useState } from 'react';
import {
  Elements,
  ExpressCheckoutElement,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import type {
  StripeExpressCheckoutElementConfirmEvent,
  StripeExpressCheckoutElementReadyEvent,
} from '@stripe/stripe-js';
import {
  createSetupIntent,
  isStripeClientSecret,
  reportPaymentMethodAdded,
  setDefaultPaymentMethod,
} from '../api/payments';
import { getStripePromise, isWebStripeConfigured } from './AddCardPanel';

export type WalletSaved = {
  paymentMethodId: string;
  walletType: 'apple_pay' | 'google_pay';
};

type Props = {
  /** Trip total in dollars — shown as an Apple Pay deferred info line. */
  tripTotalDollars?: number;
  /** When the host must accept by (ms). Defaults ~8 hours from now. */
  deferredPaymentDateMs?: number;
  onSaved: (saved: WalletSaved) => void;
  onError?: (message: string) => void;
  /** Dark UI uses the dark wallet button variant. */
  dark?: boolean;
  className?: string;
};

function WalletExpressInner({
  tripTotalDollars,
  deferredPaymentDateMs,
  onSaved,
  onError,
  dark,
  className,
}: Props) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

  const amountCents = Math.max(
    0,
    Math.round(Number(tripTotalDollars || 0) * 100),
  );
  const deferredDate = useMemo(() => {
    const ms = deferredPaymentDateMs || Date.now() + 8 * 60 * 60 * 1000;
    return new Date(ms);
  }, [deferredPaymentDateMs]);

  const onReady = useCallback((event: StripeExpressCheckoutElementReadyEvent) => {
    const methods = event.availablePaymentMethods;
    setVisible(Boolean(methods?.applePay || methods?.googlePay));
  }, []);

  const onConfirm = useCallback(
    async (event: StripeExpressCheckoutElementConfirmEvent) => {
      if (!stripe || !elements) return;
      setBusy(true);
      try {
        const { clientSecret } = await createSetupIntent();
        if (!isStripeClientSecret(clientSecret)) {
          throw new Error('Wallet payments aren’t available right now.');
        }
        const result = await stripe.confirmSetup({
          elements,
          clientSecret,
          confirmParams: {
            return_url: window.location.href,
          },
          redirect: 'if_required',
        });
        if (result.error) {
          throw new Error(result.error.message || 'Could not save wallet');
        }
        const pm = result.setupIntent?.payment_method;
        const paymentMethodId = typeof pm === 'string' ? pm : pm?.id;
        if (!paymentMethodId) throw new Error('No payment method from wallet');

        await setDefaultPaymentMethod(paymentMethodId);
        await reportPaymentMethodAdded(paymentMethodId).catch(() => undefined);

        const expressType = String(event.expressPaymentType || '').toLowerCase();
        const walletType: 'apple_pay' | 'google_pay' =
          expressType.includes('google') ? 'google_pay' : 'apple_pay';
        onSaved({ paymentMethodId, walletType });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not save wallet payment method';
        onError?.(message);
        event.paymentFailed?.({ reason: 'fail' });
      } finally {
        setBusy(false);
      }
    },
    [stripe, elements, onSaved, onError],
  );

  if (!visible && !busy) {
    // Still mount ECE so onReady can fire; hide the empty chrome until a wallet is available.
  }

  return (
    <div
      className={className}
      style={visible ? undefined : { display: 'none' }}
      aria-busy={busy || undefined}
      data-wallet-express=""
    >
      <ExpressCheckoutElement
        options={{
          buttonTheme: {
            applePay: dark ? 'white' : 'black',
            googlePay: dark ? 'white' : 'black',
          },
          buttonType: {
            applePay: 'plain',
            googlePay: 'plain',
          },
          paymentMethodOrder: ['applePay', 'googlePay'],
          wallets: {
            applePay: 'auto',
            googlePay: 'auto',
          },
          layout: { maxColumns: 2, maxRows: 1, overflow: 'auto' },
          applePay: {
            deferredPaymentRequest: {
              paymentDescription: 'Rent Your Ride — charged when your host accepts',
              managementURL: 'https://rentyourride.ca/profile/payments',
              deferredBilling: {
                amount: amountCents > 0 ? amountCents : 100,
                label: 'Trip total (if approved)',
                deferredPaymentDate: deferredDate,
              },
            },
          },
        }}
        onReady={onReady}
        onConfirm={onConfirm}
      />
    </div>
  );
}

/** Express Checkout Element in setup mode — saves Apple Pay / Google Pay for off-session charges. */
export default function WalletExpressCheckout(props: Props) {
  if (!isWebStripeConfigured()) return null;

  return (
    <Elements
      stripe={getStripePromise()}
      options={{
        mode: 'setup',
        currency: 'cad',
        setupFutureUsage: 'off_session',
        appearance: {
          variables: {
            borderRadius: '999px',
          },
        },
      }}
    >
      <WalletExpressInner {...props} />
    </Elements>
  );
}

export function walletMethodLabel(opts: {
  walletType?: string | null;
  brand?: string | null;
  last4?: string | null;
}): string {
  const brand = String(opts.brand || 'Card');
  const pretty = brand.charAt(0).toUpperCase() + brand.slice(1);
  const last4 = opts.last4 ? String(opts.last4).replace(/\D/g, '').slice(-4) : '';
  const card = last4 ? `${pretty} •••• ${last4}` : pretty;
  const w = String(opts.walletType || '')
    .toLowerCase()
    .replace(/-/g, '_');
  if (w === 'apple_pay' || w === 'applepay') return `Apple Pay · ${card}`;
  if (w === 'google_pay' || w === 'googlepay') return `Google Pay · ${card}`;
  return last4 ? `${pretty} ending ${last4}` : pretty;
}
