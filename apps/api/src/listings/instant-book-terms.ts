import { RENTAL_TERMS_VERSION } from '../bookings/agreement-record';

type TermsListing = {
  instantBookTermsAcceptedAt: Date | null;
  instantBookTermsVersion: string | null;
};

/**
 * Stamp only when instant book turns on, or it is already on and has no stamp.
 * Turning it off clears the stamp. Saving again while it is on keeps the original.
 */
export function applyInstantBookTerms(
  listing: TermsListing,
  patch: { instantBooking?: boolean },
  wasOn: boolean,
  now = new Date(),
): void {
  if (patch.instantBooking === false) {
    listing.instantBookTermsAcceptedAt = null;
    listing.instantBookTermsVersion = null;
    return;
  }
  if (patch.instantBooking !== true) return;
  if (!wasOn || listing.instantBookTermsAcceptedAt == null) {
    listing.instantBookTermsAcceptedAt = now;
    listing.instantBookTermsVersion = RENTAL_TERMS_VERSION;
  }
}
