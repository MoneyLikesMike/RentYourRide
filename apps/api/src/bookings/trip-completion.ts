import { stripServerWrittenKeys } from './agreement-record';
import { tripCompletionRulesEnabled } from '../common/runtime-env';

/**
 * Who may end a trip, and when.
 *
 * - A trip ends through the return flow: the guest returns the ride
 *   (checkout), the host closes it (charges or no charges), or the return day
 *   passes and the host closes it.
 * - The host cannot end a trip before its end time unless the guest has
 *   checked out.
 * - Nobody can jump to `completed` from check-in or an active trip.
 * - Host payout follows a real end only.
 */

export type TripRole = 'guest' | 'host';

type TripLike = {
  status?: string | null;
  bookingDates?: unknown;
  lifecycle?: unknown;
};

function life(b: TripLike): Record<string, unknown> {
  return (b.lifecycle ?? {}) as Record<string, unknown>;
}

export function tripEndMs(b: TripLike): number | null {
  const end = Number((b.bookingDates as { end?: unknown } | null | undefined)?.end);
  return Number.isFinite(end) && end > 0 ? end : null;
}

export function guestHasCheckedOut(b: TripLike): boolean {
  return life(b).guestCheckedOutAt != null;
}

/** The scheduled end has passed. */
export function tripEndTimePassed(b: TripLike, now: number): boolean {
  const end = tripEndMs(b);
  return end != null && end <= now;
}

/** A real end: the guest has returned the ride, or the scheduled end time has passed. */
export function tripMayEnd(b: TripLike, now: number): boolean {
  return guestHasCheckedOut(b) || tripEndTimePassed(b, now);
}

export type TransitionVerdict = { ok: true } | { ok: false; message: string };

const OK: TransitionVerdict = { ok: true };

/**
 * Extra rules on top of the allowed-from list.
 * - `checkout_pending`: the guest can end their own trip any time; the host
 *   only when the trip may end.
 * - `completed`: only from `checkout_pending`, by the host once the trip may
 *   end, or by either side once both have checked out.
 */
export function transitionVerdict(
  next: string,
  role: TripRole,
  b: TripLike,
  now: number,
  enabled: boolean = tripCompletionRulesEnabled(),
): TransitionVerdict {
  if (!enabled) return OK;
  if (next === 'checkout_pending') {
    if (role === 'host' && !tripMayEnd(b, now)) {
      return { ok: false, message: "The trip hasn't ended yet. The guest ends it, or it ends at the return time." };
    }
    return OK;
  }
  if (next === 'completed') {
    if (b.status !== 'checkout_pending') {
      return { ok: false, message: 'A trip can only be completed after the guest returns the ride.' };
    }
    const l = life(b);
    const both = l.guestCheckedOutAt != null && l.hostCheckoutTripEndedAt != null;
    if (role === 'host') {
      return tripMayEnd(b, now)
        ? OK
        : { ok: false, message: "The trip hasn't ended yet. The guest ends it, or it ends at the return time." };
    }
    return both ? OK : { ok: false, message: 'The host closes the trip after the return check.' };
  }
  return OK;
}

/** Charges and no-charge closes also end the trip, so they follow the same rule. */
export function hostMayCloseTrip(
  b: TripLike,
  now: number,
  enabled: boolean = tripCompletionRulesEnabled(),
): TransitionVerdict {
  if (!enabled) return OK;
  return tripMayEnd(b, now)
    ? OK
    : { ok: false, message: "The trip hasn't ended yet. Charges open after the guest returns the ride or the return time passes." };
}

/** Host payout for a finished trip only after a real end. */
export function payoutMayRelease(
  b: TripLike,
  now: number,
  enabled: boolean = tripCompletionRulesEnabled(),
): boolean {
  if (!enabled) return true;
  if (b.status !== 'completed') return true; // weekly parts for a live trip follow their own rule
  return tripMayEnd(b, now);
}

/**
 * Keys the apps are allowed to send to POST /bookings/:id/lifecycle: trip
 * timestamps, notes and photo lists. Everything else (payment ids, payout
 * state, charge records, server stamps) is server-owned.
 */
export const CLIENT_LIFECYCLE_KEYS: ReadonlySet<string> = new Set([
  'guestCheckedInAt',
  'hostCheckedInAt',
  'guestTripStartedAt',
  'hostTripStartedAt',
  'guestCheckoutStartedAt',
  'hostCheckoutStartedAt',
  'guestCheckedOutAt',
  'hostCheckoutTripEndedAt',
  'rentalAgreementSignedAt',
  'rentalAgreementSignerName',
  'rentalAgreementCompletedAt',
  'rentalAgreementDamageNotes',
  'guestCheckInDamageNotes',
  'hostRentalAgreementSignedAt',
  'hostRentalAgreementSignerName',
  'hostRentalAgreementCompletedAt',
  'hostRentalAgreementDamageNotes',
  'hostCheckInDamageNotes',
  'guestCheckoutRentalAgreementSignedAt',
  'guestCheckoutRentalAgreementSignerName',
  'guestCheckoutDamageNotes',
  'hostCheckoutRentalAgreementSignedAt',
  'hostCheckoutRentalAgreementSignerName',
  'hostCheckoutDamageNotes',
  'checkInConditionPhotos',
  'guestCheckoutConditionPhotos',
  'hostCheckInConditionPhotos',
  'hostCheckoutConditionPhotos',
]);

const GUEST_CHECKOUT_STATUSES = new Set([
  'active',
  'extended',
  'extension_declined',
  'extension_pending',
  'checkout_pending',
  'completed',
]);
const HOST_CHECKOUT_STATUSES = new Set([
  'active',
  'extended',
  'extension_declined',
  'checkout_pending',
  'completed',
]);

/**
 * What a guest or host may write through /lifecycle. The two "trip over"
 * stamps are written with the server's clock, only by the right person, and
 * only when that person really can end the trip.
 */
export function sanitizeLifecyclePatch(
  patch: Record<string, unknown>,
  ctx: { role: TripRole; booking: TripLike; now: number; rules?: boolean },
): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(patch || {})) {
    if (CLIENT_LIFECYCLE_KEYS.has(key) && value !== undefined) picked[key] = value;
  }
  const safe = stripServerWrittenKeys(picked);
  // The key allowlist and server-written-key stripping above are always on.
  // Who may stamp the two "trip over" times is part of the trip completion rules.
  if (!(ctx.rules ?? tripCompletionRulesEnabled())) return safe;
  const before = life(ctx.booking);
  const status = String(ctx.booking.status || '');

  if ('guestCheckedOutAt' in safe) {
    if (ctx.role === 'guest' && GUEST_CHECKOUT_STATUSES.has(status)) {
      safe.guestCheckedOutAt = before.guestCheckedOutAt ?? ctx.now;
    } else {
      delete safe.guestCheckedOutAt;
    }
  }
  if ('hostCheckoutTripEndedAt' in safe) {
    if (ctx.role === 'host' && HOST_CHECKOUT_STATUSES.has(status) && tripMayEnd(ctx.booking, ctx.now)) {
      safe.hostCheckoutTripEndedAt = before.hostCheckoutTripEndedAt ?? ctx.now;
    } else {
      delete safe.hostCheckoutTripEndedAt;
    }
  }
  return safe;
}
