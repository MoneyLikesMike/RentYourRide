import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ListingEntity } from '../entities/listing.entity';
import { UserEntity } from '../entities/user.entity';
import { orderPhotosForGuests, replaceListingPhotos } from './listing-photos';
import { toPublicListingDto } from './public-listing.dto';

const guided = [
  { uri: 'https://cdn.example/front.jpg', slot: 'front', order: 0, cover: true },
  { uri: 'https://cdn.example/back.jpg', slot: 'back', order: 1, cover: false },
  { uri: 'https://cdn.example/extra-a.jpg', slot: null, order: 0, cover: false },
  { uri: 'https://cdn.example/extra-b.jpg', slot: null, order: 1, cover: false },
];

describe('replaceListingPhotos', () => {
  it('replaces the list and keeps one cover when the same photos are saved twice', () => {
    const once = replaceListingPhotos(guided);
    const twice = replaceListingPhotos(once);
    assert.equal(twice.length, 4);
    assert.deepEqual(twice.map((photo) => photo.uri), once.map((photo) => photo.uri));
    assert.equal(twice.filter((photo) => photo.cover).length, 1);
    assert.equal(twice[0].cover, true);
    assert.equal(twice.find((photo) => photo.slot === 'back')?.order, 1);
  });

  it('keeps an extra as the only cover without moving guided slots', () => {
    const saved = replaceListingPhotos(guided.map((photo) => ({
      ...photo,
      cover: photo.uri.endsWith('extra-b.jpg'),
    })));
    assert.equal(saved.filter((photo) => photo.cover).length, 1);
    assert.equal(saved.find((photo) => photo.cover)?.uri, 'https://cdn.example/extra-b.jpg');
    assert.equal(saved.find((photo) => photo.slot === 'front')?.order, 0);
    assert.equal(saved.find((photo) => photo.slot === 'back')?.order, 1);
  });

  it('drops a photo that is still a file on the phone', () => {
    const saved = replaceListingPhotos([
      ...guided,
      { uri: 'file:///tmp/extra.jpg', slot: null, order: 9, cover: false },
    ]);
    assert.equal(saved.some((photo) => String(photo.uri).startsWith('file:')), false);
    assert.equal(saved.length, 4);
  });

  it('drops a second copy of a guided slot', () => {
    const saved = replaceListingPhotos([
      ...guided,
      { uri: 'https://cdn.example/front-again.jpg', slot: 'front', order: 0, cover: false },
    ]);
    assert.equal(saved.filter((photo) => photo.slot === 'front').length, 1);
    assert.equal(saved.find((photo) => photo.slot === 'front')?.uri, 'https://cdn.example/front-again.jpg');
  });
});

describe('orderPhotosForGuests', () => {
  it('lists the cover, then guided photos, then extras', () => {
    const ordered = orderPhotosForGuests(guided.map((photo) => ({
      ...photo,
      cover: photo.uri.endsWith('extra-a.jpg'),
    })));
    assert.deepEqual(ordered.map((photo) => photo.uri), [
      'https://cdn.example/extra-a.jpg',
      'https://cdn.example/front.jpg',
      'https://cdn.example/back.jpg',
      'https://cdn.example/extra-b.jpg',
    ]);
  });

  it('puts that order on the public listing and leaves instructions off it', () => {
    const host = new UserEntity();
    host.firstName = 'Section';
    host.lastName = 'Host';
    const listing = new ListingEntity();
    listing.id = 'listing-1';
    listing.city = 'Winnipeg';
    listing.title = 'Walk';
    listing.description = 'Quiet';
    listing.vehicleType = 'SUV';
    listing.photos = guided.map((photo) => ({ ...photo, cover: photo.uri.endsWith('extra-b.jpg') }));
    listing.pricePerDay = 40 as unknown as ListingEntity['pricePerDay'];
    listing.pickupAddress = 'Winnipeg, MB';
    listing.instantBooking = false;
    listing.checkInInstructions = 'Spot 12';
    listing.checkOutInstructions = 'Lock the box';
    listing.extras = { checkInInstructions: 'Spot 12', checkOutInstructions: 'Lock the box' };
    listing.host = host;
    const dto = toPublicListingDto(listing);
    assert.deepEqual((dto.photos as Array<{ uri: string }>).map((photo) => photo.uri), [
      'https://cdn.example/extra-b.jpg',
      'https://cdn.example/front.jpg',
      'https://cdn.example/back.jpg',
      'https://cdn.example/extra-a.jpg',
    ]);
    assert.equal('checkInInstructions' in dto, false);
    assert.equal('checkOutInstructions' in dto, false);
    assert.equal(JSON.stringify(dto).includes('Spot 12'), false);
  });
});
