import { UserEntity } from '../entities/user.entity';
import { identityVerificationMissing } from '../common/user-verification';
import {
  formatZonedClock,
  formatZonedWeekdayShort,
  ymdInZone,
} from './booking-time';

/** Didit has the licence and has not approved or declined it yet. */
const PENDING_LICENCE_STATUSES = new Set([
  'pending_review',
  'in_progress',
  'resubmitted',
  'awaiting_user',
]);

export const HOST_REPLY_WINDOW_MS = 8 * 60 * 60 * 1000;

export function licensePendingForSavedRequest(status: string | null | undefined): boolean {
  return PENDING_LICENCE_STATUSES.has((status || '').trim().toLowerCase());
}

/**
 * A saved request is only for a guest whose email and phone are done and
 * whose licence is sitting with Didit. Anything else stays blocked.
 */
export function savedRequestGate(user: UserEntity): 'ready' | 'awaiting' | 'blocked' {
  const missing = identityVerificationMissing(user);
  if (!missing.length) return 'ready';
  if (
    missing.length === 1 &&
    missing[0] === 'license' &&
    !user.licenseVerified &&
    licensePendingForSavedRequest(user.licenseVerificationStatus)
  ) {
    return 'awaiting';
  }
  return 'blocked';
}

/** Earlier of created + 8 hours and the pickup time. */
export function replyDeadlineMs(
  createdMs: number,
  pickupMs?: number | null,
  windowMs: number = HOST_REPLY_WINDOW_MS,
): number {
  const windowEnd = createdMs + windowMs;
  if (pickupMs == null || !Number.isFinite(pickupMs)) return windowEnd;
  return Math.min(windowEnd, pickupMs);
}

function zonedDay(ms: number, timeZone: string): string {
  return ymdInZone(ms, timeZone);
}

/**
 * Clock the host sees while a request is still waiting, in the ride's timezone.
 * A deadline on another day includes the weekday: "Reply by Sat 3:58 AM".
 */
export function replyByLabel(
  deadlineMs: number,
  timeZone = 'America/Winnipeg',
  nowMs = Date.now(),
): string {
  if (!Number.isFinite(deadlineMs)) return 'Reply soon';
  const clock = formatZonedClock(deadlineMs, timeZone);
  const sameDay = Number.isFinite(nowMs) && zonedDay(deadlineMs, timeZone) === zonedDay(nowMs, timeZone);
  if (sameDay) return `Reply by ${clock}`;
  const weekday = formatZonedWeekdayShort(deadlineMs, timeZone);
  return `Reply by ${weekday} ${clock}`;
}

export function hostReplyClock(
  nowMs: number,
  pickupMs?: number | null,
  windowMs?: number,
): { sentToHostAt: number; hostReplyDeadline: number } {
  return {
    sentToHostAt: nowMs,
    hostReplyDeadline: replyDeadlineMs(nowMs, pickupMs, windowMs),
  };
}
