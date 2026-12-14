import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planMergeIntoExtension, type MergeFacts } from './merge-into-extension';

const H = 3600000;
const D = 24 * H;
const T0 = Date.UTC(2026, 11, 14, 15); // parent ends here
const PARENT = 'aaaa1111-0000-4000-8000-000000000001';
const DAILY = 'bbbb2222-0000-4000-8000-000000000002';

function pricing(grand = 55, extra: Record<string, unknown> = {}) {
  return {
    tripDays: 1,
    pricePerDay: 50,
    subtotal: 50,
    discountedTripSubtotal: 50,
    baseTripSubtotal: 50,
    tripFee: 5,
    grandTotal: grand,
    ...extra,
  };
}

function facts(over: Partial<MergeFacts> = {}): MergeFacts {
  return {
    nowMs: T0 - 2 * D,
    daily: {
      id: DAILY,
      status: 'confirmed',
      guestUserId: 'guest-1',
      hostUserId: 'host-1',
      listingId: 'ride-1',
      stripePaymentIntentId: 'pi_daily',
      bookingDates: { start: T0, end: T0 + D, endDate: '2026-12-15', endTime: '10:00 AM' },
      pricing: pricing(),
      lifecycle: { stripeChargeId: 'ch_daily' },
    },
    parent: {
      id: PARENT,
      status: 'confirmed',
      guestUserId: 'guest-1',
      hostUserId: 'host-1',
      listingId: 'ride-1',
      stripePaymentIntentId: 'pi_parent',
      bookingDates: { start: T0 - 3 * D, end: T0 },
      pricing: pricing(165, { tripDays: 3 }),
      lifecycle: {},
    },
    parentExtensions: [],
    otherBookingsOnPayment: [],
    extensionsOnPayment: [],
    overlappingBookings: [],
    payment: {
      id: 'pi_daily',
      status: 'succeeded',
      amountCents: 5500,
      amountReceivedCents: 5500,
      currency: 'cad',
      chargeId: 'ch_daily',
      metadataGuestId: 'guest-1',
    },
    stripeConfigured: true,
    ...over,
  };
}

const withDaily = (patch: Record<string, unknown>) => {
  const f = facts();
  return facts({ daily: { ...f.daily, ...patch } as MergeFacts['daily'] });
};
const withParent = (patch: Record<string, unknown>) => {
  const f = facts();
  return facts({ parent: { ...f.parent, ...patch } as MergeFacts['parent'] });
};

describe('merge into extension', () => {
  it('plans a clean one-day merge that reuses the payment', () => {
    const v = planMergeIntoExtension(facts());
    assert.equal(v.ok, true, v.problems.join('; '));
    const p = v.plan!;
    assert.equal(p.daysAdded, 1);
    assert.equal(p.previousEndMs, T0);
    assert.equal(p.newEndMs, T0 + D);
    assert.equal(p.paymentIntentId, 'pi_daily');
    assert.equal(p.chargeId, 'ch_daily');
    assert.equal(p.amountCents, 5500);
    assert.equal(p.payout.mode, 'schedule');
    assert.ok(p.hostShareCents > 0 && p.hostShareCents < 5500);
    assert.equal(p.parentDaysAfter, 4);
    assert.equal(p.parentStatusAfter, 'confirmed');
    assert.equal(p.extensionPricing.grandTotal, 55);
    assert.equal(p.extensionPricing.mergedFromBookingId, DAILY);
  });

  it('a live parent becomes extended', () => {
    assert.equal(planMergeIntoExtension(withParent({ status: 'active' })).plan?.parentStatusAfter, 'extended');
  });

  it('a zero-day daily still counts one day', () => {
    const f = facts();
    const v = planMergeIntoExtension(withDaily({ bookingDates: { start: T0, end: T0 + H, endDate: '2026-12-14' } }));
    assert.equal(v.plan?.daysAdded, 1);
    assert.equal(f.nowMs < T0, true);
  });

  it('refuses when the dates overlap time the parent covers', () => {
    const v = planMergeIntoExtension(withDaily({ bookingDates: { start: T0 - D, end: T0 + D } }));
    assert.equal(v.ok, false);
    assert.match(v.problems.join(' '), /overlaps time/);
  });

  it('refuses when the daily ends before the parent does', () => {
    const v = planMergeIntoExtension(withDaily({ bookingDates: { start: T0 - 3 * D, end: T0 - 2 * D } }));
    assert.match(v.problems.join(' '), /adds no days|overlaps/);
    assert.equal(v.ok, false);
  });

  it('refuses a gap that would add days the guest did not pay for', () => {
    const v = planMergeIntoExtension(withDaily({ bookingDates: { start: T0 + 3 * D, end: T0 + 4 * D } }));
    assert.match(v.problems.join(' '), /does not start where/);
  });

  it('refuses when the payment is already used by another booking or extension', () => {
    const a = planMergeIntoExtension(facts({ otherBookingsOnPayment: ['cccc3333-0000-4000-8000-000000000003'] }));
    assert.match(a.problems.join(' '), /already used by RYR-CCCC/);
    const b = planMergeIntoExtension(facts({ extensionsOnPayment: ['ext-1'] }));
    assert.match(b.problems.join(' '), /already used by an extension/);
  });

  it('refuses when the daily is not paid (authorised only, or no payment)', () => {
    const f = facts();
    const authorised = planMergeIntoExtension(facts({ payment: { ...f.payment!, status: 'requires_capture' } }));
    assert.match(authorised.problems.join(' '), /not paid/);
    assert.equal(authorised.ok, false);
    const none = planMergeIntoExtension(withDaily({ stripePaymentIntentId: null }));
    assert.match(none.problems.join(' '), /no payment on file/);
    const unreadable = planMergeIntoExtension(facts({ payment: null }));
    assert.match(unreadable.problems.join(' '), /could not be read/);
  });

  it('refuses when the amount paid is not the daily total (credits, partial)', () => {
    const f = facts();
    const v = planMergeIntoExtension(facts({ payment: { ...f.payment!, amountCents: 4000, amountReceivedCents: 4000 } }));
    assert.match(v.problems.join(' '), /\$40\.00 but .* totals \$55\.00/);
  });

  it('refuses a different guest or ride', () => {
    assert.match(planMergeIntoExtension(withParent({ guestUserId: 'guest-2' })).problems.join(' '), /different guests/);
    assert.match(planMergeIntoExtension(withParent({ listingId: 'ride-2' })).problems.join(' '), /different rides/);
  });

  it('refuses a completed, cancelled or extension-pending parent', () => {
    for (const status of ['completed', 'cancelled', 'declined', 'no_show', 'checkout_pending']) {
      assert.equal(planMergeIntoExtension(withParent({ status })).ok, false, status);
    }
    assert.match(
      planMergeIntoExtension(withParent({ status: 'extension_pending' })).problems.join(' '),
      /waiting for the host/,
    );
  });

  it('refuses a daily that is not confirmed, has started, or is already merged', () => {
    assert.equal(planMergeIntoExtension(withDaily({ status: 'active' })).ok, false);
    assert.equal(planMergeIntoExtension(withDaily({ lifecycle: { guestCheckedInAt: 5, stripeChargeId: 'ch' } })).ok, false);
    const merged = planMergeIntoExtension(withDaily({ lifecycle: { mergedIntoBookingId: PARENT, stripeChargeId: 'ch' } }));
    assert.match(merged.problems.join(' '), /already merged/);
  });

  it('refuses another booking inside the days being added', () => {
    const v = planMergeIntoExtension(facts({ overlappingBookings: [{ id: 'dddd4444-0000-4000-8000-000000000004', startMs: T0, endMs: T0 + D }] }));
    assert.match(v.problems.join(' '), /Another booking \(RYR-DDDD\)/);
  });

  it('attaches the daily’s host transfer instead of scheduling a second payout', () => {
    const v = planMergeIntoExtension(withDaily({ lifecycle: { stripeChargeId: 'ch_daily', hostTransferId: 'tr_1' } }));
    assert.equal(v.ok, true);
    assert.equal(v.plan?.payout.mode, 'attach');
    assert.equal((v.plan?.payout as { transferId: string }).transferId, 'tr_1');
    assert.match(v.warnings.join(' '), /not paid again/);
  });

  it('refuses when weekly host payout parts were already sent', () => {
    const v = planMergeIntoExtension(
      withDaily({ lifecycle: { stripeChargeId: 'ch_daily', hostPayoutParts: [{ n: 1, transferId: 'tr_a' }] } }),
    );
    assert.equal(v.ok, false);
    assert.match(v.problems.join(' '), /weekly host payouts/);
  });

  it('refuses when Stripe is not configured', () => {
    assert.equal(planMergeIntoExtension(facts({ stripeConfigured: false })).ok, false);
  });
});
