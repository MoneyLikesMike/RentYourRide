import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isHostListingRemoved, listingStatus } from './listingStatus';
import type { ListingDetail } from '../api/listings';

function base(partial: Partial<ListingDetail>): ListingDetail {
  return {
    id: 'x',
    city: 'Winnipeg',
    title: 'Ride',
    pricePerDay: 50,
    ...partial,
  } as ListingDetail;
}

describe('isHostListingRemoved', () => {
  it('hides soft-deleted (inactive, unpublished, no VIN)', () => {
    assert.equal(
      isHostListingRemoved(base({ active: false, published: false, vin: null })),
      true,
    );
  });

  it('keeps unpublished rides that still have a VIN', () => {
    assert.equal(
      isHostListingRemoved(base({ active: false, published: false, vin: 'ABC' })),
      false,
    );
    assert.equal(
      listingStatus(base({ active: false, published: false, vin: 'ABC', draftStep: null })),
      'unpublished',
    );
  });

  it('keeps drafts (active true, no VIN yet)', () => {
    assert.equal(
      isHostListingRemoved(base({ active: true, published: false, vin: undefined, draftStep: 2 })),
      false,
    );
  });

  it('hides extras.deletedAt even if VIN remains', () => {
    assert.equal(
      isHostListingRemoved(
        base({ active: false, published: false, vin: 'ABC', extras: { deletedAt: '2026-01-01' } }),
      ),
      true,
    );
  });
});
