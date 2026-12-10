/** Shared listing status used by host DTOs and search filtering. */

export type ListingStatusKind = 'draft' | 'listed' | 'snoozed' | 'unpublished';

export type SmartPricingDto = {
  enabled: boolean;
  belowPct: 5 | 10 | 15;
  minDaily: number | null;
  maxDaily: number | null;
};

export function listingStatus(listing: {
  published?: boolean | null;
  active?: boolean | null;
  snoozedUntil?: Date | string | null;
  draftStep?: number | null;
}): ListingStatusKind {
  const snoozedUntil = listing.snoozedUntil ? new Date(listing.snoozedUntil).getTime() : 0;
  if (listing.published === true && Number.isFinite(snoozedUntil) && snoozedUntil > Date.now()) {
    return 'snoozed';
  }
  if (listing.published === true && listing.active !== false) return 'listed';
  if (listing.draftStep != null && listing.published !== true) return 'draft';
  return 'unpublished';
}

/** Soft-deleted host rides: Remove listing clears VIN and sets active/published false. */
export function isListingRemoved(listing: {
  published?: boolean | null;
  active?: boolean | null;
  vin?: string | null;
  extras?: Record<string, unknown> | null;
}): boolean {
  const extras = listing.extras && typeof listing.extras === 'object' ? listing.extras : null;
  if (extras && (extras.deletedAt || extras.removedAt)) return true;
  // Drafts stay active=true until removed; unpublished after publish keep their VIN.
  return listing.published !== true && listing.active === false && !listing.vin;
}

export function normalizeSmartPricingDto(raw: unknown): SmartPricingDto | null {
  if (raw == null) return null;
  if (raw === true) return { enabled: true, belowPct: 10, minDaily: null, maxDaily: null };
  if (raw === false) return { enabled: false, belowPct: 10, minDaily: null, maxDaily: null };
  if (typeof raw === 'object') {
    const value = raw as Partial<SmartPricingDto>;
    if (typeof value.enabled === 'boolean') {
      const below = value.belowPct === 5 || value.belowPct === 15 ? value.belowPct : 10;
      return {
        enabled: value.enabled,
        belowPct: below,
        minDaily: value.minDaily ?? null,
        maxDaily: value.maxDaily ?? null,
      };
    }
  }
  return { enabled: true, belowPct: 10, minDaily: null, maxDaily: null };
}
