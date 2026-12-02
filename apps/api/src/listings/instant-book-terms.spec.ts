import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RENTAL_TERMS_VERSION } from '../bookings/agreement-record';
import { applyInstantBookTerms } from './instant-book-terms';

describe('instant book terms stamp', () => {
  const now = new Date('2026-12-02T18:00:00.000Z');
  const earlier = new Date('2026-11-01T12:00:00.000Z');

  it('stamps when instant book turns on', () => {
    const listing = { instantBookTermsAcceptedAt: null, instantBookTermsVersion: null };
    applyInstantBookTerms(listing, { instantBooking: true }, false, now);
    assert.equal(listing.instantBookTermsAcceptedAt, now);
    assert.equal(listing.instantBookTermsVersion, RENTAL_TERMS_VERSION);
  });

  it('keeps the original stamp when instant book stays on', () => {
    const listing = { instantBookTermsAcceptedAt: earlier, instantBookTermsVersion: '2026-11-30' };
    applyInstantBookTerms(listing, { instantBooking: true }, true, now);
    assert.equal(listing.instantBookTermsAcceptedAt, earlier);
    assert.equal(listing.instantBookTermsVersion, '2026-11-30');
  });

  it('stamps a legacy instant listing that has no stamp yet', () => {
    const listing = { instantBookTermsAcceptedAt: null, instantBookTermsVersion: null };
    applyInstantBookTerms(listing, { instantBooking: true }, true, now);
    assert.equal(listing.instantBookTermsAcceptedAt, now);
  });

  it('clears the stamp when instant book turns off', () => {
    const listing = { instantBookTermsAcceptedAt: earlier, instantBookTermsVersion: '2026-11-30' };
    applyInstantBookTerms(listing, { instantBooking: false }, true, now);
    assert.equal(listing.instantBookTermsAcceptedAt, null);
    assert.equal(listing.instantBookTermsVersion, null);
  });
});