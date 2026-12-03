import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CREDIT_REASON,
  REFERRAL_APPLY_WINDOW_MS,
  REFERRAL_SIGNUP_BONUS_DOLLARS,
  computeTravelCreditApplication,
  evaluateApplyReferral,
  firstTripCompletedReferrerAward,
  tripSubtotalForCredit,
} from './referral-credits';

describe('evaluateApplyReferral', () => {
  const base = {
    applicantId: 'guest-1',
    referrerId: 'host-1',
    alreadyReferred: false,
    nowMs: 1_000_000,
    accountCreatedMs: 1_000_000 - REFERRAL_APPLY_WINDOW_MS + 1000,
    hasAnyBooking: false,
  };

  it('rejects invalid or self codes', () => {
    assert.equal(evaluateApplyReferral({ ...base, referrerId: null }).ok, false);
    assert.equal(
      evaluateApplyReferral({ ...base, referrerId: base.applicantId }).ok,
      false,
    );
  });

  it('refuses a second code', () => {
    const result = evaluateApplyReferral({ ...base, alreadyReferred: true });
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.message, /already applied/i);
  });

  it('refuses accounts with bookings or outside the window', () => {
    assert.equal(evaluateApplyReferral({ ...base, hasAnyBooking: true }).ok, false);
    assert.equal(
      evaluateApplyReferral({
        ...base,
        nowMs: base.accountCreatedMs + REFERRAL_APPLY_WINDOW_MS + 1,
      }).ok,
      false,
    );
  });

  it('accepts eligible new accounts', () => {
    assert.equal(evaluateApplyReferral(base).ok, true);
  });
});

describe('firstTripCompletedReferrerAward', () => {
  it('pays referrer once on the friend’s first completed trip only', () => {
    const first = firstTripCompletedReferrerAward({
      guestCompletedTripCount: 1,
      guestReferredByUserId: 'referrer-1',
      existingReferrerAwardForFriend: false,
    });
    assert.equal(first.awardReferrer, true);
    assert.equal(first.amount, REFERRAL_SIGNUP_BONUS_DOLLARS);

    const second = firstTripCompletedReferrerAward({
      guestCompletedTripCount: 2,
      guestReferredByUserId: 'referrer-1',
      existingReferrerAwardForFriend: false,
    });
    assert.equal(second.awardReferrer, false);

    const duplicate = firstTripCompletedReferrerAward({
      guestCompletedTripCount: 1,
      guestReferredByUserId: 'referrer-1',
      existingReferrerAwardForFriend: true,
    });
    assert.equal(duplicate.awardReferrer, false);
  });
});

describe('checkout travel credit', () => {
  const pricing = {
    subtotal: 120,
    tripFee: 12,
    grandTotal: 132,
  };

  it('applies credit to trip subtotal only and reduces grand total', () => {
    const { applied, pricingPatch } = computeTravelCreditApplication({
      creditsBalance: 25,
      pricing,
      useTravelCredit: true,
    });
    assert.equal(applied, 25);
    assert.equal(pricingPatch.travelCreditApplied, 25);
    assert.equal(pricingPatch.grandTotal, 107);
    assert.equal(tripSubtotalForCredit(pricing), 120);
  });

  it('refund path is represented by positive ledger reason constant', () => {
    assert.equal(CREDIT_REASON.CHECKOUT_REFUND, 'checkout_refund');
    assert.equal(CREDIT_REASON.CHECKOUT_APPLIED, 'checkout_applied');
  });

  it('honours explicit creditsToApply cap', () => {
    const { applied } = computeTravelCreditApplication({
      creditsBalance: 40,
      pricing,
      creditsToApply: 10,
    });
    assert.equal(applied, 10);
  });
});