import { useState, type FormEvent } from 'react';
import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import {
  createSetupIntent,
  isStripeClientSecret,
  reportPaymentMethodAdded,
  setDefaultPaymentMethod,
} from '../api/payments';
import { ApiError } from '../api/http';
import { Button, TextField } from './ui';

let stripePromise: Promise<Stripe | null> | null = null;

export function getStripePromise(): Promise<Stripe | null> {
  if (!stripePromise) {
    const key = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim();
    stripePromise = key ? loadStripe(key) : Promise.resolve(null);
  }
  return stripePromise;
}

export function isWebStripeConfigured(): boolean {
  return Boolean(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim());
}

type AddCardFormProps = {
  onSaved: (paymentMethodId: string) => void;
  onCancel: () => void;
  /** Redesigned look (W2 checkout). The older payment modal keeps the original markup. */
  redesigned?: boolean;
};

function readToken(name: string, fallback: string): string {
  if (typeof document === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

function AddCardFormInner({ onSaved, onCancel, redesigned }: AddCardFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [cardholderName, setCardholderName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    const name = cardholderName.trim();
    if (!name) {
      setError('Please enter the cardholder name from your verified license.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const { clientSecret } = await createSetupIntent();
      if (!isStripeClientSecret(clientSecret)) {
        throw new Error('Card payments are not available on the server yet.');
      }
      const card = elements.getElement(CardElement);
      if (!card) throw new Error('Card form is not ready');

      const result = await stripe.confirmCardSetup(clientSecret, {
        payment_method: {
          card,
          billing_details: { name },
        },
      });
      if (result.error) {
        throw new Error(result.error.message || 'Could not save card');
      }
      const pmId = result.setupIntent?.payment_method;
      const id = typeof pmId === 'string' ? pmId : pmId?.id;
      if (!id) throw new Error('No payment method returned from Stripe');

      await reportPaymentMethodAdded(id);
      await setDefaultPaymentMethod(id);
      onSaved(id);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not save card',
      );
    } finally {
      setSaving(false);
    }
  };

  if (redesigned) {
    return (
      <form className="ck-addcard" onSubmit={onSubmit}>
        <TextField
          label="Cardholder name"
          placeholder="Name on your verified licence"
          value={cardholderName}
          onChange={(e) => setCardholderName((e.target as HTMLInputElement).value)}
          autoComplete="cc-name"
          disabled={saving}
        />
        <div className="ck-addcard__element">
          <CardElement
            options={{
              style: {
                base: {
                  fontFamily: readToken('--ui-font', 'Nunito, sans-serif').replace(/^'([^']+)'.*$/, '$1'),
                  fontSize: '16px',
                  fontWeight: '600',
                  color: readToken('--ui-text', '#17252a'),
                  '::placeholder': { color: readToken('--ui-text-3', '#969d9f') },
                },
                invalid: { color: readToken('--ui-error', '#c2412d') },
              },
            }}
          />
        </div>
        {error ? (
          <p className="ck-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="ck-addcard__actions">
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={!stripe}>
            Save card
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form className="checkout-add-card" onSubmit={onSubmit}>
      <label className="checkout-add-card-name">
        <span className="checkout-add-card-label">Cardholder name</span>
        <input
          className="checkout-add-card-input"
          type="text"
          placeholder="Name on your verified license"
          value={cardholderName}
          onChange={(e) => setCardholderName(e.target.value)}
          autoComplete="cc-name"
          disabled={saving}
        />
      </label>
      <div className="checkout-card-element">
        <CardElement
          options={{
            style: {
              base: {
                fontFamily: 'Nunito, sans-serif',
                fontSize: '15px',
                color: '#17252a',
                '::placeholder': { color: '#ababab' },
              },
              invalid: { color: '#f9493a' },
            },
          }}
        />
      </div>
      {error ? <p className="checkout-error">{error}</p> : null}
      <div className="checkout-add-card-actions">
        <button
          type="button"
          className="checkout-link-btn"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="checkout-primary-btn checkout-primary-btn--sm"
          disabled={saving || !stripe}
        >
          {saving ? 'Saving…' : 'Save card'}
        </button>
      </div>
    </form>
  );
}

export default function AddCardPanel(props: AddCardFormProps) {
  if (!isWebStripeConfigured()) {
    return (
      <p className="checkout-error">
        Stripe is not configured. Set VITE_STRIPE_PUBLISHABLE_KEY for local
        checkout.
      </p>
    );
  }

  return (
    <Elements stripe={getStripePromise()}>
      <AddCardFormInner {...props} />
    </Elements>
  );
}
