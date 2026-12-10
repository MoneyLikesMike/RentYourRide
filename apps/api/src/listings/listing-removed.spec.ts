import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isListingRemoved } from './listing-status';

describe('isListingRemoved', () => {
  it('matches soft-delete shape', () => {
    assert.equal(isListingRemoved({ published: false, active: false, vin: null }), true);
    assert.equal(isListingRemoved({ published: false, active: false, vin: 'X' }), false);
    assert.equal(isListingRemoved({ published: false, active: true, vin: null }), false);
    assert.equal(
      isListingRemoved({
        published: false,
        active: false,
        vin: 'X',
        extras: { deletedAt: '2026-01-01T00:00:00.000Z' },
      }),
      true,
    );
  });
});
