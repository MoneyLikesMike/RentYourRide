import { stripServerWrittenKeys } from './agreement-record';
import { tripCompletionRulesEnabled } from '../common/runtime-env';

/**
 * Who may end a trip, and when.
 *
 * - A trip ends through the return flow: the guest returns the ride
 *   (checkout), or the host closes it (charges or no charges). Once the trip
 *   has started the host may close it at any time; the guest cannot complete
 *   a trip on their own.
 * - The host's payout is what waits: it is held until the guest has checked
 *   out or the booked end time has passed, then released automatically.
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

/** Statuses where the trip has started and the guest has not returned the ride yet. */
export const HOST_CLOSABLE_LIVE_STATUSES: ReadonlySet<string> = new Set([
  'active',
  'extended',
  'extension_declined',
]);

/**
 * Extra rules on top of the allowed-from list.
 * - `checkout_pending`: either side may start it once the trip has started.
 * - `completed`: from `checkout_pending` by the host at any time, or by the
 *   guest once both have checked out; from a started trip only by the host.
 *   Money is held separately (see `payoutHeldUntilEnd`).
 */
export function transitionVerdict(
  next: string,
  role: TripRole,
  b: TripLike,
  _now: number,
  enabled: boolean = tripCompletionRulesEnabled(),
): TransitionVerdict {
  if (!enabled) return OK;
  if (next === 'completed') {
    if (b.status === 'checkout_pending') {
      if (role === 'host') return OK;
      const l = life(b);
      const both = l.guestCheckedOutAt != null && l.hostCheckoutTripEndedAt != null;
      return both ? OK : { ok: false, message: 'The host closes the trip after the return check.' };
    }
    if (role === 'host' && HOST_CLOSABLE_LIVE_STATUSES.has(String(b.status))) return OK;
    return { ok: false, message: 'A trip can only be completed after the guest returns the ride.' };
  }
  return OK;
}

/** Can the host close (charges or no charges) a trip in this status? */
export function hostMayCloseStatus(status: string, enabled: boolean = tripCompletionRulesEnabled()): boolean {
  if (!enabled) return false;
  return HOST_CLOSABLE_LIVE_STATUSES.has(status);
}

/**
 * The host's payout waits until the guest has checked out or the booked end
 * time has passed. Returns the time the hold ends (the booked end) while the
 * payout is held, or null when it may be paid.
 */
export function payoutHeldUntilEnd(
  b: TripLike,
  now: number,
  enabled: boolean = tripCompletionRulesEnabled(),
): number | null {
  if (!enabled) return null;
  if (tripMayEnd(b, now)) return null;
  return tripEndMs(b) ?? now;
}

/** Host trip payout for a finished trip only after a real end. */
export function payoutMayRelease(
  b: TripLike,
  now: number,
  enabled: boolean = tripCompletionRulesEnabled(),
): boolean {
  if (b.status !== 'completed') return true; // weekly parts for a live trip follow their own rule
  return payoutHeldUntilEnd(b, now, enabled) == null;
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
 * stamps are written with the server's clock and only by the right person:
 * the guest stamps `guestCheckedOutAt`, the host `hostCheckoutTripEndedAt`.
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
    if (ctx.role === 'host' && HOST_CHECKOUT_STATUSES.has(status)) {
      safe.hostCheckoutTripEndedAt = before.hostCheckoutTripEndedAt ?? ctx.now;
    } else {
      delete safe.hostCheckoutTripEndedAt;
    }
  }
  return safe;
}
