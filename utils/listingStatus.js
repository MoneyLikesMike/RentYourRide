/**
 * Shared listing status for Your rides, Manage, search and the API.
 * Draft = still in the wizard (draftStep set, never cleared by publish).
 * Listed = live on the marketplace.
 * Snoozed = published but hidden until snoozedUntil.
 * Unpublished = finished the wizard (or was live) and is off the marketplace.
 */
export function listingStatus(listing) {
  if (!listing) return 'draft';
  if (listing.status === 'draft' || listing.status === 'listed' || listing.status === 'snoozed' || listing.status === 'unpublished') {
    return listing.status;
  }
  const snoozedUntil = listing.snoozedUntil ? new Date(listing.snoozedUntil).getTime() : 0;
  if (listing.published === true && Number.isFinite(snoozedUntil) && snoozedUntil > Date.now()) {
    return 'snoozed';
  }
  if (listing.published === true && listing.active !== false) return 'listed';
  if (listing.draftStep != null && listing.published !== true) return 'draft';
  return 'unpublished';
}

export function listingStatusLabel(listing, { instantBook = true } = {}) {
  const status = listingStatus(listing);
  if (status === 'draft') return 'Draft';
  if (status === 'unpublished') return 'Unpublished';
  if (status === 'snoozed') return 'Snoozed';
  if (instantBook && listing?.instantBooking) return 'Listed · Instant book';
  return 'Listed';
}

/** Next seven calendar days of stored smart prices for this listing. */
export function listingWeekPriceRange(listing, now = new Date()) {
  const smart = listing?.smartPricing;
  const enabled = smart === true || smart?.enabled === true;
  const daily = Number(listing?.pricePerDay);
  if (!enabled) {
    if (Number.isFinite(daily) && daily > 0) return { min: Math.round(daily), max: Math.round(daily), smart: false };
    return null;
  }
  const map = listing?.dailyPrices && typeof listing.dailyPrices === 'object' ? listing.dailyPrices : null;
  const pad = (n) => String(n).padStart(2, '0');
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

export function listingPriceSummary(listing, now = new Date()) {
  const range = listingWeekPriceRange(listing, now);
  if (!range) return 'Set a price';
  if (!range.smart) return `$${range.min} a day`;
  if (range.min === range.max) return `Smart price · $${range.min} a day`;
  return `Smart price · $${range.min}–$${range.max} a day`;
}
