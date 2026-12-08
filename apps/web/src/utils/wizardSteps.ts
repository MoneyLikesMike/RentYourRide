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

export type WizardTickOpts = {
  /** Step 8 (Get paid) only ticks when payouts are ready — same as the live board. */
  payoutReady?: boolean;
};

/**
 * Tick from what’s actually complete.
 * - Listed / snoozed / unpublished (draftStep cleared): content-complete steps tick.
 * - Draft: content-complete and within draftStep.
 * - Get paid: only when payouts are ready (same as the live board).
 */
export function isWizardStepTicked(
  draft: ListRideDraft,
  step: number,
  draftStep: number | null | undefined,
  listed: boolean,
  opts: WizardTickOpts & { setupComplete?: boolean } = {},
): boolean {
  if (!isWizardStepComplete(draft, step)) return false;
  if (step === 8) return opts.payoutReady === true;
  if (listed || opts.setupComplete) return true;
  const progress = Math.min(8, Math.max(0, Number(draftStep) || 0));
  return step <= progress;
}

export function isListingStepTicked(
  listing: ListingDetail,
  step: number,
  opts: WizardTickOpts = {},
): boolean {
  if (!isListingStepComplete(listing, step)) return false;
  if (step === 8) return opts.payoutReady === true;
  // Published, or unpublished after publish (draftStep cleared) — tick finished content.
  if (listing.published === true || listing.draftStep == null) return true;
  const progress = Math.min(8, Math.max(0, Number(listing.draftStep) || 0));
  return step <= progress;
}

/** Same count as rail ticks — content-complete steps within draft progress (+ payout for step 8). */
export function countWizardStepsDone(
  listing: ListingDetail,
  opts: WizardTickOpts = {},
): number {
  let n = 0;
  for (let step = 1; step <= 8; step += 1) {
    if (isListingStepTicked(listing, step, opts)) n += 1;
  }
  return n;
}

/** Same labels as the wizard rail / “N of 8”. */
export const WIZARD_STEP_LABELS = [
  'Your ride',
  'Photos and video',
  'Describe it',
  'Price',
  'Extras and delivery',
  'Hours and availability',
  'How guests book',
  'Get paid',
] as const;

/**
 * Checklist for preview: unfinished rail steps (incl. Get paid when payouts aren’t ready).
 * Use {@link blockingWizardSteps} for the Publish gate — Get paid is reminder-only.
 */
export function missingWizardSteps(
  listing: ListingDetail,
  opts: WizardTickOpts = {},
): Array<{ step: number; label: string }> {
  const missing: Array<{ step: number; label: string }> = [];
  for (let step = 1; step <= 8; step += 1) {
    if (!isListingStepTicked(listing, step, opts)) {
      missing.push({ step, label: WIZARD_STEP_LABELS[step - 1] });
    }
  }
  return missing;
}

/**
 * Steps that must be finished before Publish (app rule: payouts can wait).
 * Steps 1–7 only — Get paid never blocks.
 */
export function blockingWizardSteps(
  listing: ListingDetail,
): Array<{ step: number; label: string }> {
  const blocking: Array<{ step: number; label: string }> = [];
  for (let step = 1; step <= 7; step += 1) {
    if (!isListingStepTicked(listing, step)) {
      blocking.push({ step, label: WIZARD_STEP_LABELS[step - 1] });
    }
  }
  return blocking;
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

/**
 * Wizard / preview type labels. Matches TYPE_TILES (Sedan, SUV, …).
 * Stored values like "SEDAN" → "Sedan"; SUV stays all caps.
 */
export function formatListingVehicleType(value: string | null | undefined): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const upper = raw.toUpperCase().replace(/\s+/g, ' ');
  const map: Record<string, string> = {
    CARS: 'Car',
    CAR: 'Car',
    SEDAN: 'Sedan',
    SUVS: 'SUV',
    SUV: 'SUV',
    PICKUP: 'Truck',
    '4DR PICKUP': 'Truck',
    '2DR PICKUP': 'Truck',
    'PICKUP TRUCK': 'Truck',
    VAN: 'Van',
    'COMMERCIAL TRUCK': 'Truck',
    TRUCK: 'Truck',
    MOTORHOME: 'RV',
    RV: 'RV',
    'MOPEDS AND MOTORCYCLES': 'Moped',
    MOTORCYCLE: 'Moped',
    MOPED: 'Moped',
    BUSES: 'Van',
    BUS: 'Van',
    HATCHBACK: 'Hatchback',
    COUPE: 'Coupe',
    WAGON: 'Wagon',
    CONVERTIBLE: 'Convertible',
  };
  if (map[upper]) return map[upper];
  if (/pickup|truck/i.test(upper)) return 'Truck';
  if (/\bsuv\b/i.test(upper)) return 'SUV';
  if (/sedan/i.test(upper)) return 'Sedan';
  if (/van|bus/i.test(upper)) return 'Van';
  if (/motorhome|rv/i.test(upper)) return 'RV';
  if (/moped|motor/i.test(upper)) return 'Moped';
  return raw
    .toLowerCase()
    .split(/[\s\n]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** @deprecated Use formatListingVehicleType — kept for call sites mid-rename. */
export function titleCaseType(value: string | null | undefined): string {
  return formatListingVehicleType(value);
}
