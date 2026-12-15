import { termsVersionAt } from '../policy/late-policy';

/** Version of the rental agreement text the apps show. Bump with constants/rentalTerms.js and apps/web/src/content/rentalTerms.ts. */
export const RENTAL_TERMS_VERSION = '2026-12-14';

export const FUEL_LEVELS = ['E', '1/4', '1/2', '3/4', 'F'] as const;
export type FuelLevel = (typeof FUEL_LEVELS)[number];
export type TripPerson = 'guest' | 'host';
export type PhotoPhase = 'pre' | 'post';
export type ReadingPhase = 'check-in' | 'return';

const EXACT_SERVER_KEYS = new Set([
  'guestCheckInPhotos',
  'hostCheckInPhotos',
  'guestReturnPhotos',
  'hostReturnPhotos',
  'afterTripCharges',
  'reports',
  'hostTermsAcceptedVia',
  'hostTermsSource',
  'rentalTermsVersion',
  'termsVersion',
  'guestAgreementTermsVersion',
  'hostAgreementTermsVersion',
  'agreementSignedAt',
  'agreementSignerRole',
  'agreementSignature',
]);

/** Keys the client must not write. The server sets these itself. */
export function isServerWrittenLifecycleKey(key: string): boolean {
  if (EXACT_SERVER_KEYS.has(key)) return true;
  if (/AgreementSigned/i.test(key)) return true;
  if (/AgreementSignerName$/i.test(key)) return true;
  if (/TermsAccepted/i.test(key)) return true;
  if (/Readings$/.test(key)) return true;
  return false;
}

export function stripServerWrittenKeys(
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch || {})) {
    if (!isServerWrittenLifecycleKey(key)) next[key] = value;
  }
  return next;
}

function termsInstantMs(value: Date | string | number | null | undefined, fallback: number): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

/**
 * Guest terms are stamped at booking time.
 * Instant book copies the host's stamp from the listing. A legacy instant
 * listing with no stamp uses the booking time and hostTermsSource legacy_instant.
 */
export function termsOnCreate(
  now: number,
  instant: boolean,
  listingTerms?: { acceptedAt?: Date | string | number | null; version?: string | null },
): Record<string, unknown> {
  const guest = {
    guestTermsAcceptedAt: now,
    rentalTermsVersion: RENTAL_TERMS_VERSION,
    // The Terms of Service in force when the guest booked. The late extension fee and extending after
    // the return time only apply to bookings stamped with the new version; older bookings keep the old rules.
    termsVersion: termsVersionAt(now),
    termsAcceptedAt: now,
  };
  if (!instant) return guest;
  const stamped = listingTerms?.acceptedAt != null;
  return {
    ...guest,
    hostTermsAcceptedAt: stamped ? termsInstantMs(listingTerms?.acceptedAt, now) : now,
    hostTermsAcceptedVia: 'instant_book',
    hostAgreementTermsVersion: listingTerms?.version || RENTAL_TERMS_VERSION,
    ...(stamped ? {} : { hostTermsSource: 'legacy_instant' }),
  };
}

export function termsOnAccept(now: number): Record<string, unknown> {
  return {
    hostTermsAcceptedAt: now,
    hostTermsAcceptedVia: 'accepted_request',
    rentalTermsVersion: RENTAL_TERMS_VERSION,
  };
}

export function photoListKey(person: TripPerson, phase: PhotoPhase): string {
  if (person === 'guest') return phase === 'post' ? 'guestReturnPhotos' : 'guestCheckInPhotos';
  return phase === 'post' ? 'hostReturnPhotos' : 'hostCheckInPhotos';
}

export function readingsKey(person: TripPerson, phase: ReadingPhase): string {
  if (person === 'guest') return phase === 'return' ? 'guestReturnReadings' : 'guestCheckInReadings';
  return phase === 'return' ? 'hostReturnReadings' : 'hostCheckInReadings';
}

const TRIP_OVER_STATUSES = new Set(['checkout_pending', 'completed', 'cancelled', 'declined', 'no_show']);

export function readingsLocked(
  life: Record<string, unknown>,
  person: TripPerson,
  phase: ReadingPhase,
  status?: string | null,
): boolean {
  if (phase === 'check-in') {
    if (person === 'guest') return life.guestAgreementSignedAt != null;
    // A host signature can exist before check-in, so it must not lock the host's photos and readings.
    const tripOver =
      life.guestCheckedOutAt != null ||
      life.hostCheckoutTripEndedAt != null ||
      (status != null && TRIP_OVER_STATUSES.has(status));
    return life.hostCheckInReadings != null || tripOver;
  }
  const ended = person === 'guest' ? life.guestCheckedOutAt : life.hostCheckoutTripEndedAt;
  return ended != null;
}

export function normalizeFuel(value: unknown): FuelLevel | null {
  const raw = String(value ?? '').trim();
  if (raw === '¼' || raw === '1/4') return '1/4';
  if (raw === '½' || raw === '1/2') return '1/2';
  if (raw === '¾' || raw === '3/4') return '3/4';
  if (raw === 'E' || raw === 'F') return raw;
  return null;
}

export function wordCount(name: string): number {
  return name.trim().split(/\s+/).filter(Boolean).length;
}
