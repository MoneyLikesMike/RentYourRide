import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException } from '@nestjs/common';
import { PayoutsService } from './payouts.service';

function serviceWith(opts: {
  accountId?: string | null;
  stripe?: {
    accounts: {
      retrieve: (id: string) => Promise<{ type: string; details_submitted: boolean }>;
    };
    accountLinks: {
      create: (params: Record<string, unknown>) => Promise<{ url: string }>;
    };
  } | null;
}) {
  const users = {
    requireById: async () => ({
      id: 'user-1',
      email: 'host@example.com',
      stripeConnectAccountId: opts.accountId ?? null,
    }),
    setStripeConnectAccountId: async () => {
      throw new Error('must not create an account from onboarding-link');
    },
  };
  const config = { get: () => (opts.stripe === null ? '' : 'sk_test_x') };
  const svc = new PayoutsService(
    config as never,
    users as never,
    {} as never,
    {} as never,
    {} as never,
    { transaction: async (fn: (m: unknown) => unknown) => fn({ query: async () => undefined }) } as never,
  );
  if (opts.stripe !== undefined) {
    (svc as unknown as { stripe: unknown }).stripe = opts.stripe;
  }
  return svc;
}

describe('createOnboardingLink', () => {
  it('returns 409 USE_PAYOUT_SETUP_FORM when the host has no Connect account', async () => {
    const svc = serviceWith({ accountId: null, stripe: null });
    await assert.rejects(
      () => svc.createOnboardingLink('user-1', 'https://a/refresh', 'https://a/return'),
      (err: unknown) => {
        assert.ok(err instanceof ConflictException);
        assert.equal(err.getStatus(), 409);
        const body = err.getResponse() as { code?: string };
        assert.equal(body.code, 'USE_PAYOUT_SETUP_FORM');
        return true;
      },
    );
  });

  it('returns a Stripe account link for an existing Express account and never creates one', async () => {
    let createdAccount = false;
    const svc = serviceWith({
      accountId: 'acct_express_1',
      stripe: {
        accounts: {
          create: async () => {
            createdAccount = true;
            return { id: 'acct_new' };
          },
          retrieve: async () => ({ type: 'express', details_submitted: true }),
        },
        accountLinks: {
          create: async (params) => {
            assert.equal(params.account, 'acct_express_1');
            assert.equal(params.type, 'account_update');
            return { url: 'https://connect.stripe.com/setup/e/express' };
          },
        },
      } as never,
    });
    const result = await svc.createOnboardingLink(
      'user-1',
      'https://fedev.rentyourride.ca/r',
      'https://fedev.rentyourride.ca/done',
    );
    assert.equal(result.url, 'https://connect.stripe.com/setup/e/express');
    assert.equal(result.express, true);
    assert.equal(createdAccount, false);
  });
});
