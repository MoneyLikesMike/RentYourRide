export const RENTAL_TERMS_VERSION = '2026-11-30';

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
  'rentalTermsVersion',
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

export function termsOnCreate(now: number, instant: boolean): Record<string, unknown> {
  return {
    guestTermsAcceptedAt: now,
    rentalTermsVersion: RENTAL_TERMS_VERSION,
    ...(instant
      ? { hostTermsAcceptedAt: now, hostTermsAcceptedVia: 'instant_book' }
      : {}),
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

export function readingsLocked(
  life: Record<string, unknown>,
  person: TripPerson,
  phase: ReadingPhase,
): boolean {
  if (phase === 'check-in') {
    const signed = person === 'guest' ? life.guestAgreementSignedAt : life.hostAgreementSignedAt;
    return signed != null;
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
