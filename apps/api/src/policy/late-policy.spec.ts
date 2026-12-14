import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RENTAL_POLICY } from './rental-policy.generated';
import {
  GRACE_MS,
  LATE_FOLLOW_UP_AFTER_MS,
  LATE_NOTICE_AFTER_MS,
  REMINDER_OFFSETS_MS,
  bookingUnderNewTerms,
  effectiveAtMs,
  lateExtensionApplies,
  lateExtensionFeeCents,
  newRulesInForce,
  pastGrace,
  termsVersionAt,
} from './late-policy';

const H = 3600000;
const MIN = 60000;

describe('late policy', () => {
  it('reads the amounts from the shared policy', () => {
    assert.equal(GRACE_MS, 30 * MIN);
    assert.deepEqual(lateExtensionFeeCents(), { feeCents: 2000, processingCents: 200, totalCents: 2200 });
    assert.deepEqual(REMINDER_OFFSETS_MS, [2 * H, 30 * MIN]);
    assert.equal(LATE_NOTICE_AFTER_MS, 30 * MIN);
    assert.equal(LATE_FOLLOW_UP_AFTER_MS, 2 * H);
  });

  it('is off until an effective date is set', () => {
    assert.equal(effectiveAtMs(''), null);
    assert.equal(effectiveAtMs('not a date'), null);
    assert.equal(newRulesInForce(Date.now(), ''), false);
  });

  it('a date-only value starts the day in Manitoba and switches the terms version', () => {
    const at = effectiveAtMs('2026-12-28');
    assert.equal(at, Date.UTC(2026, 11, 28, 6));
    assert.equal(termsVersionAt(at! - 1, '2026-12-28'), RENTAL_POLICY.terms.previousVersion);
    assert.equal(termsVersionAt(at!, '2026-12-28'), RENTAL_POLICY.terms.version);
    assert.equal(termsVersionAt(Date.now(), ''), RENTAL_POLICY.terms.previousVersion);
  });

  it('only bookings stamped with the new version keep the new rules', () => {
    assert.equal(bookingUnderNewTerms(null), false);
    assert.equal(bookingUnderNewTerms({}), false);
    assert.equal(bookingUnderNewTerms({ termsVersion: RENTAL_POLICY.terms.previousVersion }), false);
    assert.equal(bookingUnderNewTerms({ termsVersion: RENTAL_POLICY.terms.version }), true);
  });

  it('the grace period is 30 minutes after the return time', () => {
    const end = 1_000_000_000_000;
    assert.equal(pastGrace(end, end + 30 * MIN), false);
    assert.equal(pastGrace(end, end + 30 * MIN + 1), true);
    assert.equal(pastGrace(0, end), false);
  });

  it('the late extension fee needs the new terms and the grace period gone', () => {
    const end = 1_000_000_000_000;
    const fresh = { termsVersion: RENTAL_POLICY.terms.version };
    const old = { termsVersion: RENTAL_POLICY.terms.previousVersion };
    assert.equal(lateExtensionApplies({ lifecycle: fresh, returnMs: end, nowMs: end - H }), false);
    assert.equal(lateExtensionApplies({ lifecycle: fresh, returnMs: end, nowMs: end + 10 * MIN }), false);
    assert.equal(lateExtensionApplies({ lifecycle: fresh, returnMs: end, nowMs: end + 31 * MIN }), true);
    assert.equal(lateExtensionApplies({ lifecycle: old, returnMs: end, nowMs: end + 5 * H }), false);
  });
});
