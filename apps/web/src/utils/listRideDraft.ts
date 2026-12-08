import type { HostListingBody, ListRideDraft } from '../api/hostListings';
import { draftToListingBody } from '../api/hostListings';

/** Stable JSON for dirty checks (order keys). */
export function draftFingerprint(draft: ListRideDraft): string {
  return JSON.stringify(draftToListingBody(draft));
}

/**
 * Patch body with only fields that differ from the baseline listing body.
 * Always safe to send empty → caller must skip the request.
 */
export function changedListingFields(
  baseline: ListRideDraft,
  current: ListRideDraft,
  draftStep?: number,
): HostListingBody | null {
  const before = draftToListingBody(baseline) as Record<string, unknown>;
  const after = draftToListingBody(current) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      patch[key] = after[key];
    }
  }
  if (draftStep != null) {
    // draftStep alone is not a host content change — only include when something else changed,
    // or when creating (caller handles create). For listed rides, never bump draftStep on open.
    if (Object.keys(patch).length) {
      patch.draftStep = draftStep;
    }
  }
  return Object.keys(patch).length ? (patch as HostListingBody) : null;
}

/** True when the host has edited anything since load. */
export function isDraftDirty(baseline: ListRideDraft | null, current: ListRideDraft): boolean {
  if (!baseline) return false;
  return draftFingerprint(baseline) !== draftFingerprint(current);
}
