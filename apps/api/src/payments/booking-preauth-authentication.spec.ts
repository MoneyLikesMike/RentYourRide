import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PaymentsService } from './payments.service';
import { PaymentAuthenticationRequiredException } from './authentication-required';

type Created = Record<string, unknown>;

/** A PaymentsService wired to a fake Stripe that answers like a card needing 3D Secure. */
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
      retrieve: async () => ({ id: 'pm_1', customer: 'cus_1', card: { funding: 'debit', last4: '3155' } }),
    },
    paymentIntents: {
      create: async (params: Created) => {
        created.push(params);
        return { id: 'pi_1', status: piStatus, client_secret: 'pi_1_secret', latest_charge: null };
      },
    },
  };
  return svc;
}

const opts = {
  guestUserId: 'guest-1',
  paymentMethodId: 'pm_1',
  fullAmountCents: 12000,
  description: 'Rental',
};

describe('booking hold and bank verification', () => {
  it('older clients keep the off-session hold and today\'s failure', async () => {
    const created: Created[] = [];
    const svc = service('requires_action', created);
    await assert.rejects(() => svc.createBookingPreauth(opts), (err: Error) => {
      assert.ok(!(err instanceof PaymentAuthenticationRequiredException));
      return true;
    });
    assert.equal(created[0]?.off_session, true);
    assert.equal(created[0]?.use_stripe_sdk, undefined);
  });

  it('clients that can verify get a 402 with the client secret', async () => {
    const created: Created[] = [];
    const svc = service('requires_action', created);
    await assert.rejects(
      () => svc.createBookingPreauth({ ...opts, supportsAuthentication: true }),
      (err: PaymentAuthenticationRequiredException) => {
        assert.equal(err.getStatus(), 402);
        const body = err.getResponse() as Record<string, unknown>;
        assert.equal(body.code, 'PAYMENT_AUTHENTICATION_REQUIRED');
        assert.equal(body.clientSecret, 'pi_1_secret');
        assert.equal(body.paymentIntentId, 'pi_1');
        return true;
      },
    );
    assert.equal(created[0]?.use_stripe_sdk, true);
    // Stripe asks for a return_url unless the hold is card-only.
    assert.deepEqual((created[0] as { payment_method_types?: string[] }).payment_method_types, ['card']);
    assert.equal(created[0]?.off_session, undefined);
    assert.equal(created[0]?.capture_method, 'manual');
  });

  it('cards that need nothing extra are held as before', async () => {
    const created: Created[] = [];
    const svc = service('requires_capture', created);
    const hold = await svc.createBookingPreauth({ ...opts, supportsAuthentication: true });
    assert.equal(hold.paymentIntentId, 'pi_1');
    assert.equal(hold.amountCents, 12000);
  });
});

describe('retry after bank verification', () => {
  const pi = (over: Record<string, unknown> = {}) => ({
    id: 'pi_1',
    status: 'requires_capture',
    amount: 12000,
    latest_charge: 'ch_1',
    metadata: { purpose: 'booking_preauth', guestId: 'guest-1', fullAmountCents: '12000', funding: 'debit' },
    ...over,
  });
  const withPi = (value: unknown) => {
    const svc = service('requires_capture', []);
    (svc as unknown as { retrievePaymentIntent: unknown }).retrievePaymentIntent = async () => value;
    return svc;
  };

  it('accepts the authorised hold', async () => {
    const hold = await withPi(pi()).verifyAuthorizedPreauth('pi_1', 'guest-1', 12000);
    assert.equal(hold.chargeId, 'ch_1');
    assert.equal(hold.amountCents, 12000);
  });

  it('rejects someone else\'s hold, an unfinished hold, or a different amount', async () => {
    await assert.rejects(() => withPi(pi()).verifyAuthorizedPreauth('pi_1', 'other', 12000));
    await assert.rejects(() =>
      withPi(pi({ status: 'requires_action' })).verifyAuthorizedPreauth('pi_1', 'guest-1', 12000),
    );
    await assert.rejects(() => withPi(pi()).verifyAuthorizedPreauth('pi_1', 'guest-1', 15000));
  });

  it('a credit card hold is $1', async () => {
    const credit = pi({ amount: 100, metadata: { purpose: 'booking_preauth', guestId: 'guest-1', fullAmountCents: '12000', funding: 'credit' } });
    const hold = await withPi(credit).verifyAuthorizedPreauth('pi_1', 'guest-1', 12000);
    assert.equal(hold.amountCents, 100);
  });
});
