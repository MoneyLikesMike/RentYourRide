import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PaymentsService } from './payments.service';
import { PaymentAuthenticationRequiredException } from './authentication-required';

type Created = { params: Record<string, unknown>; options?: { idempotencyKey?: string } };

function service(piStatus: string, created: Created[]) {
  const users = {
    requireById: async () => ({ id: 'guest-1', stripeCustomerId: 'cus_1', email: 'g@example.com' }),
  };
  const svc = new PaymentsService(
    { get: () => 'sk_test_fake' } as never,
    users as never,
    {} as never,
    {} as never,
  );
  (svc as unknown as { stripe: unknown }).stripe = {
    paymentMethods: {
      retrieve: async () => ({
        id: 'pm_1',
        customer: 'cus_1',
        card: { funding: 'debit', last4: '3155' },
      }),
    },
    paymentIntents: {
      create: async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
        created.push({ params, options });
        return { id: 'pi_ext', status: piStatus, client_secret: 'pi_ext_secret', latest_charge: null };
      },
    },
  };
  (svc as unknown as { ensureStripeCustomer: unknown }).ensureStripeCustomer = async () => ({
    customerId: 'cus_1',
  });
  return svc;
}

const opts = {
  guestUserId: 'guest-1',
  paymentMethodId: 'pm_1',
  amountCents: 8500,
  description: 'Trip extension',
  metadata: { bookingId: 'booking-1', purpose: 'extension_hold' },
  idempotencyKey: 'booking-1_ext_1_pm_1',
};

describe('extension hold and bank verification', () => {
  it('the app (no flag) keeps the off-session hold and today\'s failure', async () => {
    const created: Created[] = [];
    await assert.rejects(() => service('requires_action', created).createExtensionHold(opts), (err: Error) => {
      assert.ok(!(err instanceof PaymentAuthenticationRequiredException));
      return true;
    });
    assert.equal(created[0]?.params.off_session, true);
    assert.equal(created[0]?.params.use_stripe_sdk, undefined);
    assert.equal(created[0]?.options?.idempotencyKey, 'booking-1_ext_1_pm_1');
  });

  it('clients that can verify get a 402 with the client secret and their own Stripe key', async () => {
    const created: Created[] = [];
    await assert.rejects(
      () => service('requires_action', created).createExtensionHold({ ...opts, supportsAuthentication: true }),
      (err: PaymentAuthenticationRequiredException) => {
        assert.equal(err.getStatus(), 402);
        const body = err.getResponse() as Record<string, unknown>;
        assert.equal(body.code, 'PAYMENT_AUTHENTICATION_REQUIRED');
        assert.equal(body.clientSecret, 'pi_ext_secret');
        assert.equal(body.paymentIntentId, 'pi_ext');
        return true;
      },
    );
    assert.equal(created[0]?.params.use_stripe_sdk, true);
    assert.deepEqual(created[0]?.params.payment_method_types, ['card']);
    assert.equal(created[0]?.params.off_session, undefined);
    assert.equal(created[0]?.params.capture_method, 'manual');
    assert.equal(created[0]?.options?.idempotencyKey, 'booking-1_ext_1_pm_1_auth');
  });
});

describe('extension retry after bank verification', () => {
  const pi = (over: Record<string, unknown> = {}) => ({
    id: 'pi_ext',
    status: 'requires_capture',
    amount: 8500,
    latest_charge: 'ch_ext',
    metadata: { purpose: 'extension_hold', guestId: 'guest-1', bookingId: 'booking-1' },
    ...over,
  });
  const withPi = (value: unknown) => {
    const svc = service('requires_capture', []);
    (svc as unknown as { retrievePaymentIntent: unknown }).retrievePaymentIntent = async () => value;
    return svc;
  };

  it('accepts the authorised hold', async () => {
    const hold = await withPi(pi()).verifyAuthorizedExtensionHold('pi_ext', 'guest-1', 'booking-1', 8500);
    assert.equal(hold.paymentIntentId, 'pi_ext');
    assert.equal(hold.chargeId, 'ch_ext');
  });

  it('rejects another guest, another booking, a booking hold, an unfinished hold or a different amount', async () => {
    await assert.rejects(() => withPi(pi()).verifyAuthorizedExtensionHold('pi_ext', 'other', 'booking-1', 8500));
    await assert.rejects(() => withPi(pi()).verifyAuthorizedExtensionHold('pi_ext', 'guest-1', 'booking-2', 8500));
    await assert.rejects(() =>
      withPi(pi({ metadata: { purpose: 'booking_preauth', guestId: 'guest-1', bookingId: 'booking-1' } }))
        .verifyAuthorizedExtensionHold('pi_ext', 'guest-1', 'booking-1', 8500),
    );
    await assert.rejects(() =>
      withPi(pi({ status: 'requires_action' })).verifyAuthorizedExtensionHold('pi_ext', 'guest-1', 'booking-1', 8500),
    );
    await assert.rejects(() => withPi(pi()).verifyAuthorizedExtensionHold('pi_ext', 'guest-1', 'booking-1', 9000));
  });
});
