import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyListRideDraft, type ListRideDraft } from '../api/hostListings';
import { changedListingFields, isDraftDirty } from './listRideDraft';

function sampleListingDraft(): ListRideDraft {
  return {
    ...emptyListRideDraft(),
    year: '2017',
    make: 'Ford',
    model: 'Escape',
    pricePerDay: '58',
    smartPricingOn: false,
    smartFloor: '',
    smartCeiling: '',
    neverHadSalvageTitle: false,
    instantBooking: true,
    dailyKm: '200 km',
    weeklyDiscount: '10%',
    monthlyDiscount: '20%',
  };
}

describe('listRideDraft dirty save', () => {
  for (const step of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`step ${step}: open then leave with no edits sends nothing`, () => {
      const baseline = sampleListingDraft();
      const current = { ...baseline };
      assert.equal(isDraftDirty(baseline, current), false);
      assert.equal(changedListingFields(baseline, current, step), null);
    });
  }

  it('only sends fields the host changed', () => {
    const baseline = sampleListingDraft();
    const current = { ...baseline, pricePerDay: '62' };
    const patch = changedListingFields(baseline, current, 4);
    assert.ok(patch);
    assert.equal(patch!.pricePerDay, 62);
    assert.equal(Object.keys(patch!).sort().join(','), 'draftStep,pricePerDay');
  });

  it('handles null smart floor/ceiling without inventing values', () => {
    const baseline = sampleListingDraft();
    baseline.smartPricingOn = true;
    baseline.smartFloor = '';
    baseline.smartCeiling = '';
    const current = { ...baseline };
    assert.equal(changedListingFields(baseline, current, 4), null);
  });
});
