import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emptyListRideDraft } from '../api/hostListings';
import {
  guidedPhotoCount,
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
});
