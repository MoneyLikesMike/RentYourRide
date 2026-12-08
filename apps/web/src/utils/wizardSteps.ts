import type { ListRideDraft } from '../api/hostListings';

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

export function titleCaseType(value: string | null | undefined): string {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}
