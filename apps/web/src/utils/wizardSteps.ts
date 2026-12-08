import type { ListRideDraft } from '../api/hostListings';
import type { ListingDetail } from '../api/listings';
import { isListingVideo } from '../api/listings';
import { rideName } from './rideName';

/** Normalize API dailyKm ("200 km/day") to chip values ("200 km"). */
export function normalizeDailyKmChip(raw: string | null | undefined): string {
  const text = String(raw || '').trim().toLowerCase();
  const match = text.match(/(\d+)\s*km/);
  if (!match) return raw || '200 km';
  return `${match[1]} km`;
}

export function guidedPhotoCount(draft: ListRideDraft): number {
  return draft.photos.slice(0, 6).filter(Boolean).length;
}

function listingGuidedPhotoCount(listing: ListingDetail): number {
  return (listing.photos ?? []).filter((p) => !isListingVideo(p)).length;
}

/** Content-complete for a wizard step (used for rail ticks + Continue gates). */
export function isWizardStepComplete(draft: ListRideDraft, step: number): boolean {
  switch (step) {
    case 1:
      return Boolean(
        draft.vin.trim().length >= 11 &&
          draft.make.trim() &&
          draft.model.trim() &&
          draft.vehicleType.trim() &&
          draft.pickupAddress.trim(),
      );
    case 2:
      return guidedPhotoCount(draft) >= 6;
    case 3:
      return draft.description.trim().length > 0;
    case 4:
      return Number(draft.pricePerDay) > 0;
    case 5:
    case 6:
    case 7:
    case 8:
      return true;
    default:
      return false;
  }
}

/** Same content rules against a host listing DTO (Your rides + preview). */
export function isListingStepComplete(listing: ListingDetail, step: number): boolean {
  const vd = listing.vehicleData || {};
  switch (step) {
    case 1:
      return Boolean(
        String(listing.vin || vd.vin || '').trim().length >= 11 &&
          String(vd.make || '').trim() &&
          String(vd.model || '').trim() &&
          String(listing.vehicleType || '').trim() &&
          String(listing.pickupAddress || '').trim(),
      );
    case 2:
      return listingGuidedPhotoCount(listing) >= 6;
    case 3:
      return String(listing.description || '').trim().length > 0;
    case 4:
      return Number(listing.pricePerDay) > 0;
    case 5:
    case 6:
    case 7:
    case 8:
      return true;
    default:
      return false;
  }
}

/** Tick when the step is actually complete — not merely earlier than the open step. */
export function isWizardStepTicked(
  draft: ListRideDraft,
  step: number,
  draftStep: number | null | undefined,
  listed: boolean,
): boolean {
  if (!isWizardStepComplete(draft, step)) return false;
  if (listed) return true;
  const progress = Math.min(8, Math.max(0, Number(draftStep) || 0));
  return step <= progress;
}

export function isListingStepTicked(
  listing: ListingDetail,
  step: number,
): boolean {
  if (!isListingStepComplete(listing, step)) return false;
  if (listing.published === true) return true;
  const progress = Math.min(8, Math.max(0, Number(listing.draftStep) || 0));
  return step <= progress;
}

/** Same count as rail ticks — content-complete steps within draft progress. */
export function countWizardStepsDone(listing: ListingDetail): number {
  let n = 0;
  for (let step = 1; step <= 8; step += 1) {
    if (isListingStepTicked(listing, step)) n += 1;
  }
  return n;
}

/**
 * Unfinished steps for publish preview — same as rail ticks (content + draftStep),
 * so “How guests book” shows when draftStep hasn’t reached it yet.
 */
export function missingWizardSteps(listing: ListingDetail): Array<{ step: number; label: string }> {
  const labels = [
    'Add your ride details',
    'Add 6 photos',
    'Add a description',
    'Set a price',
    'Review extras and delivery',
    'Set hours and availability',
    'Choose how guests book',
    'Finish Get paid',
  ];
  const missing: Array<{ step: number; label: string }> = [];
  for (let step = 1; step <= 8; step += 1) {
    if (!isListingStepTicked(listing, step)) {
      missing.push({ step, label: labels[step - 1] });
    }
  }
  return missing;
}

/** Preview / wizard card name: host title as written, else tidied YMM. */
export function draftRideName(
  draft: Pick<ListRideDraft, 'year' | 'make' | 'model'> & { title?: string },
): string {
  return rideName(
    {
      title: draft.title || '',
      vehicleData: { year: draft.year, make: draft.make, model: draft.model },
    },
    { emptyLabel: 'New ride' },
  );
}

export function titleCaseType(value: string | null | undefined): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}
