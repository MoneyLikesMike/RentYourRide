import type { ListingDetail } from '../api/listings';

export type HostListingStatus = 'draft' | 'listed' | 'snoozed' | 'unpublished';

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

function titleWord(word: string): string {
  if (/^\d+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Year Make Model title-cased. Drafts with no car yet → "New ride". */
export function rideLabel(listing: ListingDetail, { emptyLabel = 'New ride' } = {}): string {
  const title = String(listing.title || '').trim();
  if (title && !/^my vehicle$/i.test(title) && !/^your ride$/i.test(title)) {
    // Prefer vehicleData when title is just noisy ALLCAPS make/model.
    const vd = listing.vehicleData || {};
    const parts = [vd.year, vd.make, vd.model].filter(Boolean).map(String);
    if (parts.length) {
      return parts.join(' ').split(/\s+/).map(titleWord).join(' ');
    }
    return title.split(/\s+/).map(titleWord).join(' ');
  }
  const vd = listing.vehicleData || {};
  const parts = [vd.year, vd.make, vd.model].filter(Boolean).map(String);
  if (!parts.length) return emptyLabel;
  return parts.join(' ').split(/\s+/).map(titleWord).join(' ');
}

export function draftStepsDone(listing: ListingDetail): number {
  return Math.min(8, Math.max(0, Number(listing.draftStep) || 0));
}
