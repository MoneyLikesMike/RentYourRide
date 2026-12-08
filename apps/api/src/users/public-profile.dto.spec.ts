/**
 * Unit tests for public profile allowlist.
 * Run: npx tsx --test src/users/public-profile.dto.spec.ts (from apps/api)
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { UserEntity } from '../entities/user.entity';
import {
  assertNoForbiddenPublicProfileKeys,
  publicProfileBaseFromUser,
  type PublicProfileDto,
} from './public-profile.dto';

function fakeUser(overrides: Partial<UserEntity> = {}): UserEntity {
  const user = new UserEntity();
  user.id = '11111111-1111-4111-8111-111111111111';
  user.firstName = 'Dana';
  user.lastName = 'HostSecret';
  user.email = 'dana.secret@example.com';
  user.phone = '+12045559876';
  user.addressLine = '99 Private Ave';
  user.addressCity = 'Winnipeg';
  user.addressProvince = 'MB';
  user.addressPostalCode = 'R3C1A1';
  user.addressCountry = 'CA';
  user.dateOfBirth = '1990-04-12';
  user.licenseNumber = 'LIC-SECRET';
  user.licenseVerified = true;
  user.licenseVerificationStatus = 'approved';
  user.licenseExpiresAt = '2030-01-01';
  user.emailVerified = true;
  user.phoneVerified = true;
  user.aboutBio = 'Friendly host. Joined in 2019.';
  user.avatarUrl = 'https://cdn.example/a.jpg';
  user.referralCode = 'SECRETCODE';
  user.creditsBalance = '25.00' as unknown as UserEntity['creditsBalance'];
  user.passwordHash = 'hash';
  user.googleSub = 'google-sub';
  user.appleSub = null;
  user.createdAt = new Date('2021-03-15');
  user.deletedAt = null;
  Object.assign(user, overrides);
  return user;
}

describe('publicProfileBaseFromUser', () => {
  it('returns only public fields and never private PII keys', () => {
    const base = publicProfileBaseFromUser(fakeUser());
    const dto: PublicProfileDto = {
      ...base,
      tripCount: 3,
      reviewCount: 2,
      rating: 4.5,
      listings: [
        {
          id: 'listing-1',
          title: 'Honda Civic',
          city: 'Winnipeg',
          photos: ['https://cdn.example/p.jpg'],
          pricePerDay: 60,
          hostRating: 4.5,
          guestReviewCount: 2,
        },
      ],
      reviews: [
        {
          id: 'guest-b1',
          rating: 5,
          publicText: 'Great host',
          reviewerName: 'Quinn',
          reviewerRole: 'guest',
          vehicleTitle: 'Honda Civic',
          submittedAt: Date.now(),
        },
      ],
    };

    const leaks = assertNoForbiddenPublicProfileKeys(dto);
    assert.deepEqual(leaks, [], `leaked keys: ${leaks.join(', ')}`);
    assert.equal(dto.firstName, 'Dana');
    assert.equal(dto.city, 'Winnipeg');
    assert.equal(dto.joinedYear, 2021);
    assert.equal(dto.verified.email, true);
    assert.equal(dto.verified.phone, true);
    assert.equal(dto.verified.licence, true);
    assert.ok(!('lastName' in dto));
    assert.ok(!('email' in dto));
    assert.ok(!('phone' in dto));
    assert.ok(!JSON.stringify(dto).includes('HostSecret'));
    assert.ok(!JSON.stringify(dto).includes('dana.secret'));
    assert.ok(!JSON.stringify(dto).includes('LIC-SECRET'));
    assert.ok(!JSON.stringify(dto).includes('99 Private'));
    assert.ok(!JSON.stringify(dto).includes('SECRETCODE'));
  });

  it('strips tenure phrases from about', () => {
    const base = publicProfileBaseFromUser(
      fakeUser({ aboutBio: 'Love hosting.\nJoined in 2019.\nWinnipeg local.' }),
    );
    assert.ok(!/joined in/i.test(base.about));
    assert.ok(base.about.includes('Love hosting'));
  });
});
