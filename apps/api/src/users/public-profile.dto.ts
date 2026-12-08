/**
 * Public profile projection for GET /v1/users/:id/public-profile.
 * Explicit allowlist — never spread toPublicDto() and strip.
 */

import { sanitizeHostBioForDisplay } from '../common/host-bio-display';
import { UserEntity } from '../entities/user.entity';

/** Keys that must never appear in a public profile JSON response. */
export const PUBLIC_PROFILE_FORBIDDEN_KEYS = [
  'lastName',
  'email',
  'phone',
  'addressLine',
  'addressPostalCode',
  'addressCountry',
  'dateOfBirth',
  'licenseNumber',
  'licenseExpiresAt',
  'licenseVerificationStatus',
  'referralCode',
  'creditsBalance',
  'notificationSettings',
  'passwordHash',
  'googleSub',
  'appleSub',
  'stripeCustomerId',
  'stripeConnectAccountId',
  'hasPassword',
  'passwordChangedAt',
  'deletionRequestedAt',
  'deletedAt',
  'termsAcceptedAt',
  'onboardingCompletedAt',
  'fullName',
] as const;

export type PublicProfileReview = {
  id: string;
  rating: number;
  publicText: string;
  reviewerName: string;
  /** Present when we can link to `/u/:id`. */
  reviewerUserId?: string | null;
  reviewerRole: 'guest' | 'host';
  vehicleTitle: string;
  submittedAt: number | null;
};

export type PublicProfileListing = {
  id: string;
  title: string;
  city: string;
  photos: unknown[];
  pricePerDay: number;
  hostRating: number | null;
  guestReviewCount: number;
};

export type PublicProfileDto = {
  id: string;
  firstName: string;
  city: string | null;
  joinedYear: number | null;
  about: string;
  avatarUrl: string | null;
  verified: {
    email: boolean;
    phone: boolean;
    licence: boolean;
  };
  tripCount: number;
  reviewCount: number;
  rating: number | null;
  listings: PublicProfileListing[];
  reviews: PublicProfileReview[];
};

export function publicProfileBaseFromUser(user: UserEntity): Omit<
  PublicProfileDto,
  'tripCount' | 'reviewCount' | 'rating' | 'listings' | 'reviews'
> {
  const first = (user.firstName || '').trim() || 'Guest';
  const city = (user.addressCity || '').trim() || null;
  const year = user.createdAt ? new Date(user.createdAt).getFullYear() : null;
  return {
    id: user.id,
    firstName: first,
    city,
    joinedYear: Number.isFinite(year) ? year : null,
    about: sanitizeHostBioForDisplay(user.aboutBio),
    avatarUrl: user.avatarUrl?.trim() || null,
    verified: {
      email: !!user.emailVerified,
      phone: !!user.phoneVerified,
      licence: !!user.licenseVerified,
    },
  };
}

/** Recursively collect every object key in a JSON value (for leak tests). */
export function collectJsonKeys(
  value: unknown,
  into: Set<string> = new Set(),
): Set<string> {
  if (value == null) return into;
  if (Array.isArray(value)) {
    for (const item of value) collectJsonKeys(item, into);
    return into;
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      into.add(k);
      collectJsonKeys(v, into);
    }
  }
  return into;
}

/**
 * Fail if a forbidden key appears anywhere except under `verified`
 * (where email/phone/licence are boolean flags, not contact PII).
 */
export function assertNoForbiddenPublicProfileKeys(payload: unknown): string[] {
  const top =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};
  const leaks = new Set<string>();
  for (const key of PUBLIC_PROFILE_FORBIDDEN_KEYS) {
    if (Object.prototype.hasOwnProperty.call(top, key)) leaks.add(key);
  }
  // Recurse into nested objects, skipping the verified boolean bag.
  const walk = (value: unknown) => {
    if (value == null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === 'verified' && value === payload) continue;
      if ((PUBLIC_PROFILE_FORBIDDEN_KEYS as readonly string[]).includes(k)) {
        leaks.add(k);
      }
      walk(v);
    }
  };
  walk(payload);
  return [...leaks];
}
