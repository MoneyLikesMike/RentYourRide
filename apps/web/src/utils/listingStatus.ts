import type { ListingDetail } from '../api/listings';
import { rideName } from './rideName';
import { countWizardStepsDone } from './wizardSteps';

export type HostListingStatus = 'draft' | 'listed' | 'snoozed' | 'unpublished';

/**
 * Soft-deleted rides stay out of Your rides (same rule as the app ListingsContext).
 * Drafts stay active=true until removed; unpublished-after-publish keep their VIN.
 */
export function isHostListingRemoved(listing: ListingDetail | null | undefined): boolean {
  if (!listing) return true;
  const extras = listing.extras && typeof listing.extras === 'object' ? listing.extras : null;
  if (extras && (extras.deletedAt || extras.removedAt)) return true;
  return listing.published !== true && listing.active === false && !listing.vin;
}

/** Same rules as the app `utils/listingStatus.js`. */
export function listingStatus(listing: ListingDetail | null | undefined): HostListingStatus {
  if (!listing) return 'draft';
  const snoozedUntil = listing.snoozedUntil ? new Date(listing.snoozedUntil).getTime() : 0;
  if (listing.published === true && Number.isFinite(snoozedUntil) && snoozedUntil > Date.now()) {
    return 'snoozed';
  }
  if (listing.published === true && listing.active !== false) return 'listed';
  if (listing.draftStep != null && listing.published !== true) return 'draft';
  return 'unpublished';
}

export function listingStatusLabel(listing: ListingDetail, { instantBook = true } = {}): string {
  const status = listingStatus(listing);
  if (status === 'draft') return 'Draft';
  if (status === 'unpublished') return 'Unpublished';
  if (status === 'snoozed') return 'Snoozed';
  if (instantBook && listing.instantBooking) return 'Listed · Instant book';
  return 'Listed';
}

export function listingWeekPriceRange(
  listing: ListingDetail,
  now = new Date(),
): { min: number; max: number; smart: boolean } | null {
  const smart = listing.smartPricing;
  const enabled = smart === true || (typeof smart === 'object' && smart?.enabled === true);
  const daily = Number(listing.pricePerDay);
  if (!enabled) {
    if (Number.isFinite(daily) && daily > 0) return { min: Math.round(daily), max: Math.round(daily), smart: false };
    return null;
  }
  const map = listing.dailyPrices && typeof listing.dailyPrices === 'object' ? listing.dailyPrices : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const keys = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + index);
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  });
  const prices = keys
    .map((key) => Number(map?.[key]))
    .filter((value) => Number.isFinite(value) && value > 0);
  if (prices.length) {
    return { min: Math.round(Math.min(...prices)), max: Math.round(Math.max(...prices)), smart: true };
  }
  if (Number.isFinite(daily) && daily > 0) return { min: Math.round(daily), max: Math.round(daily), smart: true };
  return null;
}

export function listingPriceSummary(
  listing: ListingDetail & { suggestLow?: number; suggestHigh?: number },
  now = new Date(),
): string {
  const suggestLow = Number(listing.suggestLow);
  const suggestHigh = Number(listing.suggestHigh);
  const smart = listing.smartPricing;
  const smartOn = smart === true || (typeof smart === 'object' && smart?.enabled === true);
  if (
    smartOn &&
    Number.isFinite(suggestLow) &&
    suggestLow > 0 &&
    Number.isFinite(suggestHigh) &&
    suggestHigh > 0
  ) {
    const lo = Math.round(suggestLow);
    const hi = Math.round(suggestHigh);
    if (lo === hi) return `Smart price · $${lo} a day`;
    return `Smart price · $${lo}–$${hi} a day`;
  }
  const range = listingWeekPriceRange(listing, now);
  if (!range) return 'Set a price';
  if (!range.smart) return `$${range.min} a day`;
  if (range.min === range.max) return `Smart price · $${range.min} a day`;
  return `Smart price · $${range.min}–$${range.max} a day`;
}

/** Host title as written, else tidied Year Make Model, else "New ride". */
export function rideLabel(listing: ListingDetail, { emptyLabel = 'New ride' } = {}): string {
  return rideName(listing, { emptyLabel });
}

/** Same rule as the wizard rail ticks (pass payoutReady so Get paid matches). */
export function draftStepsDone(
  listing: ListingDetail,
  opts: { payoutReady?: boolean } = {},
): number {
  return countWizardStepsDone(listing, opts);
}
