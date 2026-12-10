import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { PayoutsService } from './payouts.service';

const dto = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@example.com',
  dateOfBirth: '1990-01-15',
  addressLine1: '1 Test St',
  city: 'Winnipeg',
  region: 'MB',
  postalCode: 'R3C1A1',
  country: 'CA' as const,
  phone: '2045550100',
  currency: 'CAD' as const,
  bankCountry: 'CA' as const,
  accountNumber: '000123456789',
  transitNumber: '11000',
  institutionNumber: '000',
  refreshUrl: 'https://bedev.rentyourride.ca/r',
  returnUrl: 'https://bedev.rentyourride.ca/d',
  tosAccepted: true as const,
  businessType: 'individual' as const,
};

describe('submitPayoutDetails create lock', () => {
  it('creates at most one Stripe account when two setups race for the same user', async () => {
    let accountId: string | null = null;
    let createCalls = 0;

    const users = {
      requireById: async () => ({
        id: 'user-race',
        email: 'ada@example.com',
        stripeConnectAccountId: accountId,
      }),
      setStripeConnectAccountId: async (_id: string, id: string) => {
        accountId = id;
      },
      setStripeTos: async () => undefined,
    };

    const stripe = {
      accounts: {
        create: async (_params: unknown, opts?: { idempotencyKey?: string }) => {
          createCalls += 1;
          assert.equal(opts?.idempotencyKey, 'connect-setup:user-race');
          return {
            id: 'acct_only_one',
            details_submitted: false,
            payouts_enabled: false,
            requirements: {},
          };
        },
        retrieve: async (id: string) => ({
          id,
          type: 'custom',
          details_submitted: false,
          payouts_enabled: false,
          requirements: { currently_due: [], eventually_due: [] },
        }),
        createPerson: async () => ({}),
        createExternalAccount: async () => ({}),
        update: async () => ({}),
      },
      accountLinks: { create: async () => ({ url: 'https://stripe.test' }) },
    };

    let lockHeld = false;
    const waiters: Array<() => void> = [];
    const dataSource = {
      transaction: async (
        fn: (manager: { query: (sql: string, params?: unknown[]) => Promise<unknown> }) => Promise<unknown>,
      ) => {
        if (lockHeld) await new Promise<void>((resolve) => waiters.push(resolve));
        lockHeld = true;
        try {
          return await fn({ query: async () => undefined });
        } finally {
          lockHeld = false;
          waiters.shift()?.();
        }
      },
    };

    const svc = new PayoutsService(
      { get: () => 'sk_test_x' } as never,
      users as never,
      { findOne: async () => null } as never,
      {} as never,
      {} as never,
      dataSource as never,
    );
    (svc as unknown as { stripe: unknown }).stripe = stripe;

    const [a, b] = await Promise.all([
      svc.submitPayoutDetails('user-race', dto as never, '127.0.0.1'),
      svc.submitPayoutDetails('user-race', dto as never, '127.0.0.1'),
    ]);

    assert.equal(createCalls, 1);
    assert.equal(accountId, 'acct_only_one');
    assert.equal(a.express, false);
    assert.equal(b.express, false);
  });
});
