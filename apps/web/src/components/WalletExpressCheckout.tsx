import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  // Stripe says a wallet is available (onReady), and the button really has height. Apple Pay set to
  // 'always' can be reported on browsers that render nothing, and "or pay with card" would hang
  // under an empty gap.
  const [available, setAvailable] = useState(false);
  const [hasButton, setHasButton] = useState(false);
  const visible = available && hasButton;
  const boxRef = useRef<HTMLDivElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const amountCents = Math.max(
    0,
    Math.round(Number(tripTotalDollars || 0) * 100),
  );
  const deferredDate = useMemo(() => {
    const ms = deferredPaymentDateMs || Date.now() + 8 * 60 * 60 * 1000;
    return new Date(ms);
  }, [deferredPaymentDateMs]);

  const fail = useCallback(
    (message: string, event?: StripeExpressCheckoutElementConfirmEvent) => {
      setLocalError(message);
      onError?.(message);
      event?.paymentFailed?.({ reason: 'fail' });
    },
    [onError],
  );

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
    setAvailable(Boolean(methods?.applePay || methods?.googlePay));
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box || !available) {
      setHasButton(false);
      return;
    }
    const measure = () => setHasButton(box.getBoundingClientRect().height > 8);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(box);
    return () => watcher.disconnect();
  }, [available]);

  const onConfirm = useCallback(
    async (event: StripeExpressCheckoutElementConfirmEvent) => {
      if (!stripe || !elements) return;
      setBusy(true);
      setLocalError(null);
      try {
        // Must run before any other await — Stripe needs the wallet payload first.
        const { error: submitError } = await elements.submit();
        if (submitError) {
          fail(submitError.message || 'Could not save wallet', event);
          return;
        }

        const { clientSecret } = await createSetupIntent();
        if (!isStripeClientSecret(clientSecret)) {
          fail('Wallet payments aren’t available right now.', event);
          return;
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
          fail(result.error.message || 'Could not save wallet', event);
          return;
        }
        const pm = result.setupIntent?.payment_method;
        const paymentMethodId = typeof pm === 'string' ? pm : pm?.id;
        if (!paymentMethodId) {
          fail('No payment method from wallet', event);
          return;
        }

        // Server reads card.wallet.type for the label / default.
        const def = await setDefaultPaymentMethod(paymentMethodId);
        await reportPaymentMethodAdded(paymentMethodId).catch(() => undefined);

        onSaved({
          paymentMethodId,
          walletType: def.walletType ?? null,
        });
      } catch (err) {
        fail(
          err instanceof Error ? err.message : 'Could not save wallet payment method',
          event,
        );
      } finally {
        setBusy(false);
      }
    },
    [stripe, elements, onSaved, fail],
  );

  return (
    <div
      className={className}
      // Hidden until a button really shows; out of the flow (not display:none) so it can be measured.
      style={visible ? undefined : { position: 'absolute', visibility: 'hidden', pointerEvents: 'none', width: '100%', maxWidth: 420 }}
      aria-busy={busy || undefined}
      aria-hidden={visible ? undefined : true}
      data-wallet-express=""
    >
      <div ref={boxRef}>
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
      </div>
      {visible && footer === 'or-card' ? (
        <p className="ck-hint ck-hint--center ck-wallet-or">or pay with card</p>
      ) : null}
      {visible && footer === 'payments-hint' ? (
        <p className="acct-muted acct-wallet-hint">
          Add Apple Pay or Google Pay where your browser supports it. Or add a card below.
        </p>
      ) : null}
      {localError ? (
        <p className="ck-error" role="alert">
          {localError}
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
        // Match the SetupIntent (payment_method_types: ['card'], usage: off_session).
        // usage lives on the SetupIntent; setupFutureUsage is for payment mode.
        paymentMethodTypes: ['card'],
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
