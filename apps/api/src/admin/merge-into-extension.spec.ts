import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mergeExtensionIntoTrip } from '../bookings/extension-quote';
import { dailyKmOf, planMergeIntoExtension, type MergeFacts } from './merge-into-extension';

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
    savedPaymentMethodId: 'pm_saved',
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

  describe('gap between the trips is charged (rule B)', () => {
    const withGap = (gapHours: number, over: Partial<MergeFacts> = {}) => {
      const f = facts(over);
      const start = T0 + gapHours * H;
      return facts({
        ...over,
        daily: { ...f.daily, bookingDates: { start, end: start + D, endDate: '2026-12-15', endTime: '10:00 AM' } },
      });
    };

    it('gap 0h: no extra charge, the daily payment covers it', () => {
      const v = planMergeIntoExtension(withGap(0));
      assert.equal(v.ok, true, v.problems.join('; '));
      assert.equal(v.plan!.daysAdded, 1);
      assert.equal(v.plan!.extra, null);
      assert.equal(v.plan!.totalCents, 5500);
      assert.equal(v.plan!.dailyPreviousEndMs, T0);
    });

    it('a gap inside the one-hour leftover is not charged', () => {
      const v = planMergeIntoExtension(withGap(0.5));
      assert.equal(v.ok, true);
      assert.equal(v.plan!.daysAdded, 1);
      assert.equal(v.plan!.extra, null);
    });

    it('gap 3h: one extra day, charged with the trip fee; host earns the day after the 25% service fee', () => {
      const v = planMergeIntoExtension(withGap(3));
      assert.equal(v.ok, true, v.problems.join('; '));
      const p = v.plan!;
      assert.equal(p.daysAdded, 2);
      assert.equal(p.parentDaysAfter, 5);
      assert.ok(p.extra);
      assert.equal(p.extra!.days, 1);
      assert.equal(p.extra!.gapHours, 3);
      assert.equal(p.extra!.cents, 5500); // $50 day + $5 trip fee
      assert.equal(p.extra!.hostShareCents, 3750); // $50 less 25%
      assert.equal(p.extra!.serviceFeeCents, 1250);
      assert.equal(p.extra!.paymentMethodId, 'pm_saved');
      assert.equal(p.extra!.startMs, T0);
      assert.equal(p.extra!.endMs, T0 + 3 * H);
      assert.equal(p.amountCents, 5500);
      assert.equal(p.totalCents, 11000);
      assert.equal(p.hostShareCents, 7500);
      assert.equal(p.dailyHostShareCents, 3750);
      assert.equal(p.dailyPreviousEndMs, T0 + 3 * H);
      assert.equal(p.extensionPricing.tripDays, 2);
      assert.equal(p.extensionPricing.grandTotal, 110);
      assert.equal(p.dailyExtensionPricing.tripDays, 1);
      assert.equal(p.dailyExtensionPricing.grandTotal, 55);
      assert.match(v.warnings.join(' '), /3 hours after .* ends\. Those hours are paid/);
    });

    it('gap 23h: one extra day', () => {
      const v = planMergeIntoExtension(withGap(23));
      assert.equal(v.ok, true, v.problems.join('; '));
      assert.equal(v.plan!.daysAdded, 2);
      assert.equal(v.plan!.extra!.days, 1);
      assert.equal(v.plan!.extra!.cents, 5500);
    });

    it('gap exactly 24h is still inside the auto-extend window', () => {
      const v = planMergeIntoExtension(withGap(24));
      assert.equal(v.ok, true, v.problems.join('; '));
      assert.equal(v.plan!.extra!.days, 1);
    });

    it('gap 25h: refused with a clear message', () => {
      const v = planMergeIntoExtension(withGap(25));
      assert.equal(v.ok, false);
      assert.equal(v.plan, null);
      assert.match(v.problems.join(' '), /starts 25 hours after RYR-AAAA ends\. A gap over 24 hours is a separate booking/);
    });

    it('a charged gap needs a saved card', () => {
      const v = planMergeIntoExtension(withGap(3, { savedPaymentMethodId: null }));
      assert.equal(v.ok, false);
      assert.match(v.problems.join(' '), /no saved card to charge \$55\.00/);
    });

    it('with no gap charge the saved card is not needed', () => {
      assert.equal(planMergeIntoExtension(withGap(0, { savedPaymentMethodId: null })).ok, true);
    });

    it('a gap day takes the weekly discount tier of the whole trip', () => {
      const f = withGap(3);
      const v = planMergeIntoExtension(
        facts({
          daily: { ...f.daily, pricing: pricing(55, { weeklyDiscountPct: 10 }) },
          parent: { ...f.parent, pricing: pricing(330, { tripDays: 6 }) },
          savedPaymentMethodId: 'pm_saved',
        }),
      );
      // 6 days + 2 added = 8 days: the weekly tier applies to the gap day too.
      assert.equal(v.plan!.extra!.pricing.appliesWeeklyDiscount, true);
      assert.equal(v.plan!.extra!.cents, 4950); // $45 + $4.50 trip fee
    });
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

describe('kilometres after a merge', () => {
  it('reads the daily allowance from the stored figure, else from the saved total and days', () => {
    assert.equal(dailyKmOf({ kmPerDay: 200 }), 200);
    assert.equal(dailyKmOf({ kmIncludedLabel: '600 km', tripDays: 3 }), 200);
    assert.equal(dailyKmOf({ kmIncludedLabel: 'Unlimited kms', tripDays: 3 }), 0);
    assert.equal(dailyKmOf(null), 0);
  });

  it('the combined trip includes the ride\'s allowance for every day, not the booking-time total', () => {
    const f = facts();
    const old = (p: Record<string, unknown>, label: string) => ({ ...p, kmIncludedLabel: label });
    const v = planMergeIntoExtension(
      facts({
        daily: { ...f.daily, pricing: old(pricing(), '200 km') } as MergeFacts['daily'],
        parent: { ...f.parent, pricing: old(pricing(165, { tripDays: 3 }), '600 km') } as MergeFacts['parent'],
      }),
    );
    assert.equal(v.ok, true, v.problems.join('; '));
    const folded = mergeExtensionIntoTrip(old(pricing(165, { tripDays: 3 }), '600 km'), v.plan!.extensionPricing);
    assert.equal(folded.tripDays, 4);
    assert.equal(folded.kmIncludedLabel, '800 km');
  });
});

