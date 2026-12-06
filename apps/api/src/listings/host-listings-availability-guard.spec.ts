import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ListingEntity } from '../entities/listing.entity';
import { HostListingsController } from './host-listings.controller';
import { ListingsService } from './listings.service';

const HOST_ID = 'host-1';
const LISTING_ID = '5e122b9b-f449-4f65-a5bf-30a64f74e631';
const user = { id: HOST_ID } as never;

function setup(initialBlocks: Array<{ start: string; end: string }> | null) {
  const listing = Object.assign(new ListingEntity(), {
    id: LISTING_ID,
    hostUserId: HOST_ID,
    title: 'Chevrolet Equinox',
    description: 'Old description',
    photos: [],
    pricePerDay: '50',
    extras: {},
    availability: initialBlocks,
    published: true,
    active: true,
  });
  const repo = {
    findOne: async () => listing,
    save: async (row: ListingEntity) => row,
  };
  const service = new ListingsService(
    repo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const controller = new HostListingsController(service, {} as never);
  return { controller, listing };
}

const DEC_3_12 = [{ start: '2026-12-03T05:00:00.000Z', end: '2026-12-12T05:00:00.000Z' }];

describe('host listing PATCH ignores availability', () => {
  it('a step save carrying a stale availability array leaves stored blocks unchanged', async () => {
    const { controller, listing } = setup([]);
    const dto = await controller.patch(user, LISTING_ID, {
      description: 'New description',
      availability: DEC_3_12,
    });
    assert.deepEqual(listing.availability, []);
    assert.equal(listing.description, 'New description');
    assert.deepEqual(dto.calendarData.blockedRanges, []);
  });

  it('a step save carrying an empty availability does not clear stored blocks', async () => {
    const { controller, listing } = setup(DEC_3_12);
    await controller.patch(user, LISTING_ID, { title: 'Renamed', availability: [] });
    assert.deepEqual(listing.availability, DEC_3_12);
    assert.equal(listing.title, 'Renamed');
  });

  it('PATCH :id/availability still changes the stored blocks', async () => {
    const { controller, listing } = setup(DEC_3_12);
    const saved = await controller.avail(user, LISTING_ID, { availability: [] });
    assert.deepEqual(saved, []);
    assert.deepEqual(listing.availability, []);
  });
});
