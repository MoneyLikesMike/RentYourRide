import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';

type StripeCall = { method: string; args: unknown[] };

function buildService(opts: {
  retrieve: (id: string) => Promise<Record<string, unknown>>;
  search?: (query: string) => Promise<{ data: Record<string, unknown>[] }>;
  create?: (
    params: Record<string, unknown>,
    options?: { idempotencyKey?: string },
  ) => Promise<Record<string, unknown>>;
  cancel?: (id: string) => Promise<unknown>;
  refunds?: unknown[];
  chargesRetrieve?: (id: string) => Promise<Record<string, unknown>>;
}) {
  const calls: StripeCall[] = [];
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
    paymentIntents: {
      retrieve: async (id: string, _expand?: unknown) => {
        calls.push({ method: 'retrieve', args: [id] });
        return opts.retrieve(id);
      },
      search: async (q: { query: string }) => {
        calls.push({ method: 'search', args: [q.query] });
        return opts.search ? opts.search(q.query) : { data: [] };
      },
      list: async (params: Record<string, unknown>) => {
        calls.push({ method: 'list', args: [params] });
        return { data: [] };
      },
      create: async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
        calls.push({ method: 'create', args: [params, options] });
        if (!opts.create) throw new Error('create not stubbed');
        return opts.create(params, options);
      },
      cancel: async (id: string) => {
        calls.push({ method: 'cancel', args: [id] });
        return opts.cancel ? opts.cancel(id) : { id, status: 'canceled' };
      },
      update: async () => ({}),
    },
    refunds: {
      create: async (params: Record<string, unknown>) => {
        calls.push({ method: 'refund', args: [params] });
        (opts.refunds || []).push(params);
        return { id: 're_1' };
      },
    },
    charges: {
      retrieve: async (id: string) => {
        calls.push({ method: 'charge.retrieve', args: [id] });
        if (opts.chargesRetrieve) return opts.chargesRetrieve(id);
        return { id, amount: 12000, amount_refunded: 0, refunded: false };
      },
    },
  };
  return { svc, calls };
}

const preauth = {
  id: 'pi_preauth',
  status: 'requires_capture',
  amount: 100,
  amount_received: 0,
  customer: 'cus_1',
  payment_method: { id: 'pm_1', card: { funding: 'credit' } },
  latest_charge: 'ch_preauth',
  metadata: {
    purpose: 'booking_preauth',
    funding: 'credit',
    guestId: 'guest-1',
    fullAmountCents: '12000',
  },
};

const keptCapture = {
  id: 'pi_capture_kept',
  status: 'succeeded',
  amount: 12000,
  amount_received: 12000,
  customer: 'cus_1',
  payment_method: 'pm_1',
  latest_charge: {
    id: 'ch_kept',
    amount: 12000,
    amount_refunded: 0,
    refunded: false,
  },
  metadata: {
    purpose: 'booking_capture',
    funding: 'credit',
    replacedPreauth: 'pi_preauth',
  },
  created: 100,
};

const refundedCapture = {
  ...keptCapture,
  id: 'pi_capture_refunded',
  latest_charge: {
    id: 'ch_refunded',
    amount: 12000,
    amount_refunded: 12000,
    refunded: true,
  },
  metadata: {
    purpose: 'booking_capture',
    funding: 'credit',
    replacedPreauth: 'pi_preauth',
  },
  created: 50,
};

describe('captureOrChargeBooking', () => {
  it('double accept returns the same kept capture PI (no second charge)', async () => {
    const creates: unknown[] = [];
    const { svc, calls } = buildService({
      retrieve: async (id) => {
        if (id === 'pi_preauth') return preauth;
        if (id === 'pi_capture_kept') return keptCapture;
        throw new Error(`unexpected retrieve ${id}`);
      },
      search: async () => ({ data: [keptCapture] }),
      create: async (params) => {
        creates.push(params);
        return { ...keptCapture, id: 'pi_should_not_create' };
      },
    });

    const first = await svc.captureOrChargeBooking({
      paymentIntentId: 'pi_preauth',
      fullAmountCents: 12000,
      description: 'Rental',
      paymentMethodId: 'pm_1',
    });
    const second = await svc.captureOrChargeBooking({
      paymentIntentId: 'pi_preauth',
      fullAmountCents: 12000,
      description: 'Rental',
      paymentMethodId: 'pm_1',
    });

    assert.equal(first.paymentIntentId, 'pi_capture_kept');
    assert.equal(second.paymentIntentId, 'pi_capture_kept');
    assert.equal(first.chargeId, 'ch_kept');
    assert.equal(creates.length, 0);
    assert.equal(calls.filter((c) => c.method === 'refund').length, 0);
    assert.equal(calls.filter((c) => c.method === 'cancel').length, 0);
  });

  it('does not reuse a fully refunded booking_capture', async () => {
    const creates: unknown[] = [];
    const { svc, calls } = buildService({
      retrieve: async (id) => {
        if (id === 'pi_preauth') return preauth;
        if (id === 'pi_capture_refunded') return refundedCapture;
        throw new Error(`unexpected retrieve ${id}`);
      },
      search: async () => ({ data: [refundedCapture] }),
      create: async (params, options) => {
        creates.push({ params, options });
        return {
          id: 'pi_capture_new',
          status: 'succeeded',
          amount: 12000,
          amount_received: 12000,
          latest_charge: 'ch_new',
          metadata: { purpose: 'booking_capture', replacedPreauth: 'pi_preauth' },
        };
      },
      chargesRetrieve: async (id) => {
        if (id === 'ch_new') {
          return { id, amount: 12000, amount_refunded: 0, refunded: false };
        }
        return { id, amount: 12000, amount_refunded: 12000, refunded: true };
      },
    });

    const result = await svc.captureOrChargeBooking({
      paymentIntentId: 'pi_preauth',
      fullAmountCents: 12000,
      description: 'Rental',
      paymentMethodId: 'pm_1',
    });

    assert.equal(result.paymentIntentId, 'pi_capture_new');
    assert.equal(creates.length, 1);
    assert.equal(
      (creates[0] as { options?: { idempotencyKey?: string } }).options?.idempotencyKey,
      'booking_capture_pi_preauth_12000',
    );
    // Preauth hold may be cancelled; a booking_capture must never be refunded here.
    assert.equal(calls.filter((c) => c.method === 'refund').length, 0);
  });

  it('never refunds or cancels an existing booking_capture PI', async () => {
    const refunds: unknown[] = [];
    const { svc, calls } = buildService({
      retrieve: async () => keptCapture,
      search: async () => ({ data: [] }),
      create: async () => {
        throw new Error('should not create');
      },
      refunds,
    });

    const result = await svc.captureOrChargeBooking({
      paymentIntentId: 'pi_capture_kept',
      fullAmountCents: 12000,
      description: 'Rental',
    });

    assert.equal(result.paymentIntentId, 'pi_capture_kept');
    assert.equal(calls.filter((c) => c.method === 'refund').length, 0);
    assert.equal(calls.filter((c) => c.method === 'cancel').length, 0);
    assert.equal(calls.filter((c) => c.method === 'create').length, 0);
  });

  it('idempotency-key parameter mismatch reuses the existing capture instead of failing accept', async () => {
    const { svc } = buildService({
      retrieve: async (id) => {
        if (id === 'pi_preauth') return preauth;
        throw new Error(`unexpected retrieve ${id}`);
      },
      search: async () => ({ data: [keptCapture] }),
      create: async () => {
        const err = new Error(
          'Keys for idempotent requests can only be used with the same parameters they were first used with',
        );
        (err as { code?: string }).code = 'idempotency_error';
        throw err;
      },
    });

    // First call finds kept via search before create.
    const ok = await svc.captureOrChargeBooking({
      paymentIntentId: 'pi_preauth',
      fullAmountCents: 12000,
      description: 'Rental',
      paymentMethodId: 'pm_1',
    });
    assert.equal(ok.paymentIntentId, 'pi_capture_kept');

    // Force create path: search empty first, then create throws, search finds kept on retry.
    let searchPass = 0;
    const forced = buildService({
      retrieve: async () => preauth,
      search: async () => {
        searchPass += 1;
        return searchPass === 1 ? { data: [] } : { data: [keptCapture] };
      },
      create: async () => {
        throw new Error(
          'Keys for idempotent requests can only be used with the same parameters they were first used with',
        );
      },
    });
    const recovered = await forced.svc.captureOrChargeBooking({
      paymentIntentId: 'pi_preauth',
      fullAmountCents: 12000,
      description: 'Different description that would mismatch idempotency params',
      paymentMethodId: 'pm_1',
    });
    assert.equal(recovered.paymentIntentId, 'pi_capture_kept');
  });

  it('idempotency mismatch with no reusable capture is a clear error (not a silent empty accept)', async () => {
    const { svc } = buildService({
      retrieve: async () => preauth,
      search: async () => ({ data: [] }),
      create: async () => {
        throw new Error(
          'Keys for idempotent requests can only be used with the same parameters they were first used with',
        );
      },
    });
    await assert.rejects(
      () =>
        svc.captureOrChargeBooking({
          paymentIntentId: 'pi_preauth',
          fullAmountCents: 12000,
          description: 'Rental',
          paymentMethodId: 'pm_1',
        }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        assert.match(String((err as BadRequestException).message), /already exists|could not be reused/i);
        return true;
      },
    );
  });
});
