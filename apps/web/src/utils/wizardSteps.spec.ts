import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyListRideDraft } from '../api/hostListings';
import type { ListingDetail } from '../api/listings';
import { rideName } from './rideName';
import {
  blockingWizardSteps,
  countWizardStepsDone,
  draftRideName,
  guidedPhotoCount,
  isListingStepTicked,
  isWizardStepComplete,
  isWizardStepTicked,
  normalizeDailyKmChip,
  formatListingVehicleType,
  missingWizardSteps,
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

  it('keeps SUV all caps and maps SEDAN to Sedan', () => {
    assert.equal(formatListingVehicleType('SUV'), 'SUV');
    assert.equal(formatListingVehicleType('suv'), 'SUV');
    assert.equal(formatListingVehicleType('SEDAN'), 'Sedan');
    assert.equal(formatListingVehicleType('Sedan'), 'Sedan');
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

  it('missing steps match rail ticks (Walk hours style)', () => {
    const listing = {
      title: 'Walk hours check',
      draftStep: 6,
      published: false,
      vin: '',
      vehicleType: 'Sedan',
      pickupAddress: '',
      description: 'Nice ride',
      pricePerDay: 58,
      photos: [],
      vehicleData: { year: 2003, make: 'HONDA', model: 'Accord' },
      extras: {},
    } as ListingDetail;
    const missing = missingWizardSteps(listing).map((row) => row.label);
    assert.deepEqual(missing, [
      'Your ride',
      'Photos and video',
      'How guests book',
      'Get paid',
    ]);
    assert.equal(isListingStepTicked(listing, 3), true);
    assert.equal(isListingStepTicked(listing, 4), true);
    assert.equal(isListingStepTicked(listing, 5), true);
    assert.equal(isListingStepTicked(listing, 6), true);
  });

  it('shared completeness: draftStep 8 without photos/payout is 6 of 8', () => {
    const listing = {
      title: '1993 Acura Legend',
      draftStep: 8,
      published: false,
      vin: 'JH4KA7650PC000000',
      vehicleType: 'Sedan',
      pickupAddress: '123 Main St',
      description: 'Nice ride',
      pricePerDay: 58,
      photos: [],
      vehicleData: { year: 1993, make: 'ACURA', model: 'Legend', vin: 'JH4KA7650PC000000' },
    } as ListingDetail;
    assert.equal(countWizardStepsDone(listing, { payoutReady: false }), 6);
    assert.deepEqual(
      missingWizardSteps(listing, { payoutReady: false }).map((row) => row.label),
      ['Photos and video', 'Get paid'],
    );
    assert.deepEqual(
      blockingWizardSteps(listing).map((row) => row.label),
      ['Photos and video'],
    );
    assert.equal(isListingStepTicked(listing, 8, { payoutReady: true }), true);
  });

  it('unpublished after publish (draftStep null) ticks finished content, not only Get paid', () => {
    const listing = {
      title: '1993 Acura Legend',
      draftStep: null,
      published: false,
      vin: 'JH4KA7650PC000000',
      vehicleType: 'Sedan',
      pickupAddress: '123 Main St',
      description: 'Nice ride',
      pricePerDay: 58,
      photos: ['a', 'b', 'c', 'd', 'e', 'f'],
      vehicleData: { year: 1993, make: 'ACURA', model: 'Legend', vin: 'JH4KA7650PC000000' },
    } as ListingDetail;
    assert.equal(isListingStepTicked(listing, 1), true);
    assert.equal(isListingStepTicked(listing, 2), true);
    assert.equal(isListingStepTicked(listing, 6), true);
    assert.equal(isListingStepTicked(listing, 8, { payoutReady: false }), false);
    assert.equal(isListingStepTicked(listing, 8, { payoutReady: true }), true);
    const draft = emptyListRideDraft();
    draft.vin = 'JH4KA7650PC000000';
    draft.year = '1993';
    draft.make = 'Acura';
    draft.model = 'Legend';
    draft.vehicleType = 'Sedan';
    draft.pickupAddress = '123 Main St';
    assert.equal(isWizardStepTicked(draft, 1, null, false, { setupComplete: true }), true);
    assert.equal(isWizardStepTicked(draft, 1, null, false, { setupComplete: false }), false);
  });
});
