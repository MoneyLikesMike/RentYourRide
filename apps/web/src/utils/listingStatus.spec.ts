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
  it('keeps unpublished rides with no VIN', () => {
    assert.equal(
      isHostListingRemoved(base({ active: false, published: false, vin: null, draftStep: null })),
      false,
    );
    assert.equal(
      listingStatus(base({ active: false, published: false, vin: null, draftStep: null })),
      'unpublished',
    );
  });

  it('hides when extras.deletedAt is set', () => {
    assert.equal(
      isHostListingRemoved(
        base({
          active: false,
          published: false,
          vin: 'ABC',
          extras: { deletedAt: '2026-01-01' },
        }),
      ),
      true,
    );
  });

  it('keeps drafts visible', () => {
    assert.equal(
      isHostListingRemoved(base({ active: true, published: false, vin: undefined, draftStep: 2 })),
      false,
    );
    assert.equal(
      listingStatus(base({ active: true, published: false, draftStep: 2 })),
      'draft',
    );
  });
});
