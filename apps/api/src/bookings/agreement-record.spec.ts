import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isServerWrittenLifecycleKey,
  normalizeFuel,
  photoListKey,
  readingsKey,
  readingsLocked,
  stripServerWrittenKeys,
  termsOnAccept,
  termsOnCreate,
  wordCount,
  RENTAL_TERMS_VERSION,
} from './agreement-record';

describe('agreement record', () => {
  it('stamps guest terms at booking and host terms for instant book', () => {
    const stamped = termsOnCreate(100, true);
    assert.equal(stamped.guestTermsAcceptedAt, 100);
    assert.equal(stamped.hostTermsAcceptedAt, 100);
    assert.equal(stamped.hostTermsAcceptedVia, 'instant_book');
    assert.equal(stamped.hostTermsSource, 'legacy_instant');
    assert.equal(stamped.rentalTermsVersion, RENTAL_TERMS_VERSION);
    assert.equal(termsOnCreate(100, false).hostTermsAcceptedAt, undefined);
  });

  it('copies the listing instant-book stamp onto the booking', () => {
    const stamped = termsOnCreate(500, true, { acceptedAt: 100, version: '2026-11-30' });
    assert.equal(stamped.hostTermsAcceptedAt, 100);
    assert.equal(stamped.hostAgreementTermsVersion, '2026-11-30');
    assert.equal(stamped.hostTermsSource, undefined);
  });

  it('stamps the Terms of Service version in force at checkout', () => {
    const before = Date.parse('2026-12-20T12:00:00Z');
    const after = Date.parse('2026-12-29T12:00:00Z');
    const previous = process.env.RENTAL_POLICY_EFFECTIVE_AT;
    try {
      delete process.env.RENTAL_POLICY_EFFECTIVE_AT;
      assert.equal(termsOnCreate(after, false).termsVersion, '2026-12-07', 'no effective date set: old rules');
      process.env.RENTAL_POLICY_EFFECTIVE_AT = '2026-12-28';
      assert.equal(termsOnCreate(before, false).termsVersion, '2026-12-07');
      assert.equal(termsOnCreate(after, false).termsVersion, '2026-12-14');
      assert.equal(termsOnCreate(after, false).termsAcceptedAt, after);
    } finally {
      if (previous === undefined) delete process.env.RENTAL_POLICY_EFFECTIVE_AT;
      else process.env.RENTAL_POLICY_EFFECTIVE_AT = previous;
    }
  });

  it('stamps host terms when a request is accepted', () => {
    const stamped = termsOnAccept(200);
    assert.equal(stamped.hostTermsAcceptedVia, 'accepted_request');
    assert.equal(stamped.rentalTermsVersion, RENTAL_TERMS_VERSION);
  });

  it('drops server-written keys from a lifecycle patch and keeps notes', () => {
    const kept = stripServerWrittenKeys({
      guestCheckInDamageNotes: 'Scratch',
      guestAgreementSignedAt: 1,
      guestTermsAcceptedAt: 2,
      guestCheckInReadings: { odometerKm: 1 },
      guestCheckInPhotos: ['a'],
      afterTripCharges: {},
      reports: [],
      hostTermsAcceptedVia: 'instant_book',
    });
    assert.deepEqual(kept, { guestCheckInDamageNotes: 'Scratch' });
    assert.equal(isServerWrittenLifecycleKey('hostReturnReadings'), true);
    assert.equal(isServerWrittenLifecycleKey('guestCheckedInAt'), false);
  });

  it('names per-person photo and reading keys', () => {
    assert.equal(photoListKey('guest', 'pre'), 'guestCheckInPhotos');
    assert.equal(photoListKey('host', 'post'), 'hostReturnPhotos');
    assert.equal(readingsKey('guest', 'return'), 'guestReturnReadings');
    assert.equal(readingsKey('host', 'check-in'), 'hostCheckInReadings');
  });

  it('locks check-in readings after that person signs and return readings after they end', () => {
    assert.equal(readingsLocked({ guestAgreementSignedAt: 1 }, 'guest', 'check-in'), true);
    assert.equal(readingsLocked({}, 'guest', 'check-in'), false);
    assert.equal(readingsLocked({ hostCheckoutTripEndedAt: 1 }, 'host', 'return'), true);
    assert.equal(readingsLocked({ guestCheckedOutAt: 1 }, 'host', 'return'), false);
  });

  it('does not lock host check-in on a host signature, only on saved host readings or a finished trip', () => {
    const legacySigned = { hostAgreementSignedAt: 1, hostRentalAgreementSignedAt: 1 };
    assert.equal(readingsLocked(legacySigned, 'host', 'check-in', 'confirmed'), false);
    assert.equal(readingsLocked(legacySigned, 'host', 'check-in', 'checkin_pending'), false);
    assert.equal(readingsLocked({}, 'host', 'check-in', 'active'), false);
    assert.equal(readingsLocked({ hostCheckInReadings: { fuel: '3/4', odometerKm: 1 } }, 'host', 'check-in', 'checkin_pending'), true);
    assert.equal(readingsLocked({ guestCheckedOutAt: 1 }, 'host', 'check-in', 'active'), true);
    assert.equal(readingsLocked({ hostCheckoutTripEndedAt: 1 }, 'host', 'check-in'), true);
    for (const status of ['checkout_pending', 'completed', 'cancelled', 'declined', 'no_show']) {
      assert.equal(readingsLocked({}, 'host', 'check-in', status), true, status);
    }
  });

  it('still locks guest check-in on the guest signature', () => {
    assert.equal(readingsLocked({ hostCheckInReadings: { fuel: 'F', odometerKm: 1 } }, 'guest', 'check-in', 'active'), false);
    assert.equal(readingsLocked({ guestAgreementSignedAt: 1 }, 'guest', 'check-in', 'checkin_pending'), true);
  });

  it('accepts the fuel chips and a two-word name', () => {
    assert.equal(normalizeFuel('¾'), '3/4');
    assert.equal(normalizeFuel('nope'), null);
    assert.equal(wordCount('Michael Okoye'), 2);
    assert.equal(wordCount('Michael'), 1);
  });
});
