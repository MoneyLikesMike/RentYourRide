import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isListingRemoved } from './listing-status';

describe('isListingRemoved', () => {
  it('keeps unpublished rides with no VIN (no deletedAt)', () => {
    assert.equal(isListingRemoved({ extras: null }), false);
    assert.equal(isListingRemoved({ extras: {} }), false);
    assert.equal(
      isListingRemoved({
        extras: { fuel: 40 },
      }),
      false,
    );
  });

  it('hides only when extras.deletedAt or removedAt is set', () => {
    assert.equal(
      isListingRemoved({ extras: { deletedAt: '2026-01-01T00:00:00.000Z' } }),
      true,
    );
    assert.equal(isListingRemoved({ extras: { removedAt: '2026-01-01T00:00:00.000Z' } }), true);
  });
});
