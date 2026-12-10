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
  walletType: 'apple_pay' | 'google_pay' | null;
};

type Footer = 'or-card' | 'payments-hint';

type Props = {
  /** Trip total in dollars — shown as an Apple Pay deferred info line. */
  tripTotalDollars?: number;
  /** Host reply deadline / charge-by time (ms). Instant book: pickup. Else min(now+8h, pickup). */
  deferredPaymentDateMs?: number;
  onSaved: (saved: WalletSaved) => void;
  onError?: (message: string) => void;
  /** Dark UI uses the dark wallet button variant. */
  dark?: boolean;
  className?: string;
  /**
   * Shown under the buttons only when Apple Pay or Google Pay is available
   * (from Express Checkout onReady).
   */
  footer?: Footer;
};

function WalletExpressInner({
  tripTotalDollars,
  deferredPaymentDateMs,
  onSaved,
  onError,
  dark,
  className,
  footer,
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
    if (import.meta.env.MODE !== 'production') {
      console.info('[wallet] ECE ready', {
        applePay: Boolean(methods?.applePay),
        googlePay: Boolean(methods?.googlePay),
        link: Boolean(methods?.link),
        paypal: Boolean(methods?.paypal),
        amazonPay: Boolean(methods?.amazonPay),
      });
    }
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

        const def = await setDefaultPaymentMethod(paymentMethodId);
        await reportPaymentMethodAdded(paymentMethodId).catch(() => undefined);

        onSaved({
          paymentMethodId,
          walletType: def.walletType ?? null,
        });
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

  return (
    <div
      className={className}
      style={visible ? undefined : { display: 'none' }}
      aria-busy={busy || undefined}
      data-wallet-express=""
      hidden={!visible}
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
            // Apple Pay stays 'always' so Safari / the iOS Simulator still show it
            // without a card already in Wallet. Google Pay stays 'auto' so it only
            // appears where the browser reports it available (not iPhone Safari).
            applePay: 'always',
            googlePay: 'auto',
          },
          layout: { maxColumns: 2, maxRows: 1, overflow: 'auto' },
          applePay: {
            deferredPaymentRequest: {
              paymentDescription: 'Rent Your Ride — charged when your host accepts',
              managementURL: `${window.location.origin}/profile/payments`,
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
      {visible && footer === 'or-card' ? (
        <p className="ck-hint ck-hint--center ck-wallet-or">or pay with card</p>
      ) : null}
      {visible && footer === 'payments-hint' ? (
        <p className="acct-muted acct-wallet-hint">
          Add Apple Pay or Google Pay where your browser supports it. Or add a card below.
        </p>
      ) : null}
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

/** Host reply / charge-by time for Apple Pay deferredPaymentDate. */
export function hostReplyDeadlineMs(opts: {
  instantBooking?: boolean;
  pickupMs?: number | null;
  nowMs?: number;
}): number {
  const now = Number.isFinite(opts.nowMs) ? Number(opts.nowMs) : Date.now();
  const pickup =
    opts.pickupMs != null && Number.isFinite(opts.pickupMs) ? Number(opts.pickupMs) : null;
  if (opts.instantBooking && pickup != null) return pickup;
  const windowEnd = now + 8 * 60 * 60 * 1000;
  if (pickup == null) return windowEnd;
  return Math.min(windowEnd, pickup);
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
