import type { GuestListingReview, ListingSummary } from '../api/listings';

type ListingForRating = Pick<ListingSummary, 'hostTrips' | 'hostRating'> & {
  guestReviews?: GuestListingReview[] | unknown[] | null;
  trips?: number;
  /** When set (public detail / host cards), prefer over host-wide trips for this ride. */
  listingTrips?: number;
  hostTrustRating?: number;
};

/** Completed trips for this ride when listingTrips is present; else host-wide (search cards). */
export function getListingTripCount(listing: ListingForRating): number {
  if (listing.listingTrips != null) {
    const n = Number(listing.listingTrips);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  const trips = Number(listing.hostTrips ?? listing.trips ?? 0);
  return Number.isFinite(trips) && trips > 0 ? Math.floor(trips) : 0;
}

/** Host-wide completed trips for the Hosted by card. */
export function getHostTripCount(listing: ListingForRating): number {
  const trips = Number(listing.hostTrips ?? listing.trips ?? 0);
  return Number.isFinite(trips) && trips > 0 ? Math.floor(trips) : 0;
}

export function getListingReviewCount(listing: ListingForRating): number {
  const reviews = Array.isArray(listing.guestReviews) ? listing.guestReviews : [];
  return reviews.length;
}

export function listingHasGuestReviews(listing: ListingForRating): boolean {
  return getListingReviewCount(listing) > 0;
}

/**
 * Display rating only from real guest reviews.
 * Returns null when review_count === 0 — never fall back to DB default 5.0.
 */
export function getListingDisplayRating(
  listing: ListingForRating,
): number | null {
  const reviews = Array.isArray(listing.guestReviews) ? listing.guestReviews : [];
  if (reviews.length === 0) return null;
  const scores = reviews
    .map((r) => Number((r as { rating?: unknown }).rating))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
}

/** Host-wide average for Hosted by when hostTrustRating is present. */
export function getHostDisplayRating(listing: ListingForRating): number | null {
  const trust = Number(listing.hostTrustRating);
  if (Number.isFinite(trust) && trust > 0) return Math.round(trust * 10) / 10;
  // Search cards still send host-scoped reviews on hostRating.
  if (listing.listingTrips == null) return getListingDisplayRating(listing);
  return null;
}

export function isNewHostListing(listing: ListingForRating): boolean {
  return getHostTripCount(listing) === 0;
}

/** Card / detail copy when there are no reviews yet. */
export function formatNoReviewsLabel(listing: ListingForRating): string {
  if (getListingTripCount(listing) === 0) return 'New · No reviews yet';
  return 'No reviews yet';
}

export function formatListingTripLabel(listing: ListingForRating): string {
  const trips = getListingTripCount(listing);
  if (trips === 1) return '1 trip';
  if (trips > 1) return `${trips} trips`;
  return 'No trips yet';
}
