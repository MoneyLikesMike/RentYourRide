import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyListRideDraft } from '../api/hostListings';
import type { ListingDetail } from '../api/listings';
import { rideName } from './rideName';
import {
  countWizardStepsDone,
  draftRideName,
  guidedPhotoCount,
  isListingStepTicked,
  isWizardStepComplete,
  isWizardStepTicked,
  normalizeDailyKmChip,
  titleCaseType,
} from './wizardSteps';

describe('wizardSteps', () => {
  it('normalizes km chips', () => {
    assert.equal(normalizeDailyKmChip('200 km/day'), '200 km');
    assert.equal(normalizeDailyKmChip('200 km'), '200 km');
  });

  it('requires 6 guided photos for step 2', () => {
    const draft = emptyListRideDraft();
    assert.equal(isWizardStepComplete(draft, 2), false);
    draft.photos = ['a', 'b', 'c', 'd', 'e', 'f'];
    assert.equal(guidedPhotoCount(draft), 6);
    assert.equal(isWizardStepComplete(draft, 2), true);
  });

  it('does not tick photos from draftStep alone without photos', () => {
    const draft = emptyListRideDraft();
    assert.equal(isWizardStepTicked(draft, 2, 4, false), false);
    draft.photos = ['a', 'b', 'c', 'd', 'e', 'f'];
    assert.equal(isWizardStepTicked(draft, 2, 4, false), true);
  });

  it('title-cases vehicle type', () => {
    assert.equal(titleCaseType('SEDAN'), 'Sedan');
  });

  it('keeps host-typed titles and only tidies VIN make/model', () => {
    assert.equal(
      rideName({ title: 'Walk hours check', vehicleData: { year: 2018, make: 'ACURA', model: 'TLX' } }),
      'Walk hours check',
    );
    assert.equal(
      rideName({ title: 'Section 3 QA Ride', vehicleData: {} }),
      'Section 3 QA Ride',
    );
    assert.equal(
      rideName({ title: 'My vehicle', vehicleData: { year: 2018, make: 'ACURA', model: 'TLX' } }),
      '2018 Acura TLX',
    );
    assert.equal(
      rideName({ title: '2003 HONDA Accord', vehicleData: { year: 2003, make: 'HONDA', model: 'Accord' } }),
      '2003 Honda Accord',
    );
    assert.equal(draftRideName({ year: '', make: '', model: '', title: '' }), 'New ride');
  });

  it('counts done steps with the same tick rule', () => {
    const listing = {
      title: 'Walk hours check',
      draftStep: 6,
      published: false,
      vin: '1HGCM82633A004352',
      vehicleType: 'Sedan',
      pickupAddress: '123 Main St',
      description: 'Nice ride',
      pricePerDay: 58,
      photos: [],
      vehicleData: { year: 2003, make: 'HONDA', model: 'Accord', vin: '1HGCM82633A004352' },
    } as ListingDetail;
    assert.equal(isListingStepTicked(listing, 2), false);
    assert.equal(countWizardStepsDone(listing) < 6, true);
  });
});
