import { RENTAL_POLICY } from './rental-policy.generated';

/**
 * Late return / late extension rules in one place. Amounts come from
 * policy/rental-policy.mjs (generated copy), never typed here.
 *
 * The new rules (late extension fee, automatic late charges, extending after
 * the return time) apply to bookings made on or after the effective date.
 * `RENTAL_POLICY_EFFECTIVE_AT` sets it (an ISO date or date-time). Unset means
 * the new rules are off and everything behaves as before, which is the safe
 * default until a release is approved.
 */

const WINNIPEG_MIDNIGHT_UTC_HOUR = 6; // 00:00 CST (winter), so a date-only value starts the day in Manitoba.

export const GRACE_MS = RENTAL_POLICY.graceMinutes * 60_000;

export function effectiveAtMs(raw: string | undefined = process.env.RENTAL_POLICY_EFFECTIVE_AT): number | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(text);
  const ms = Date.parse(dateOnly ? `${text}T0${WINNIPEG_MIDNIGHT_UTC_HOUR}:00:00Z` : text);
  return Number.isFinite(ms) ? ms : null;
}

export function newRulesInForce(nowMs: number, raw?: string): boolean {
  const at = effectiveAtMs(raw);
  return at != null && nowMs >= at;
}

/** The Terms version in force at that time. Stamped on each booking at checkout. */
export function termsVersionAt(nowMs: number, raw?: string): string {
  return newRulesInForce(nowMs, raw) ? RENTAL_POLICY.terms.version : RENTAL_POLICY.terms.previousVersion;
}

/** True when the booking was made under the new Terms. Older bookings keep the old rules. */
export function bookingUnderNewTerms(lifecycle: Record<string, unknown> | null | undefined): boolean {
  const stamped = lifecycle?.termsVersion;
  return typeof stamped === 'string' && stamped >= RENTAL_POLICY.terms.version;
}

/** Return time plus grace has passed. */
export function pastGrace(returnMs: number, nowMs: number): boolean {
  return Number.isFinite(returnMs) && returnMs > 0 && nowMs > returnMs + GRACE_MS;
}

export function lateExtensionFeeCents(): { feeCents: number; processingCents: number; totalCents: number } {
  const policy = RENTAL_POLICY.lateExtension;
  const processingCents = Math.max(
    policy.processingMinCents,
    Math.round(policy.feeCents * policy.processingRate),
  );
  return {
    feeCents: policy.feeCents,
    processingCents,
    totalCents: policy.feeCents + processingCents,
  };
}

/** Late extension fee applies: new Terms, car not returned, and the grace period is over. */
export function lateExtensionApplies(input: {
  lifecycle: Record<string, unknown> | null | undefined;
  returnMs: number;
  nowMs: number;
}): boolean {
  return bookingUnderNewTerms(input.lifecycle) && pastGrace(input.returnMs, input.nowMs);
}

/** Reminder offsets (ms before the return time) from the policy, longest first. */
export const REMINDER_OFFSETS_MS = [...RENTAL_POLICY.reminders.beforeReturnMinutes]
  .sort((a, b) => b - a)
  .map((minutes) => minutes * 60_000);

export const LATE_NOTICE_AFTER_MS = RENTAL_POLICY.reminders.lateNoticeAfterMinutes * 60_000;
export const LATE_FOLLOW_UP_AFTER_MS = RENTAL_POLICY.reminders.lateFollowUpAfterMinutes * 60_000;
export const AFTER_TRIP_WINDOW_MS = RENTAL_POLICY.afterTrip.windowHours * 3_600_000;
