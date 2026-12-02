import { UserEntity } from '../entities/user.entity';
import { identityVerificationMissing } from '../common/user-verification';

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

export function hostReplyClock(nowMs: number): { sentToHostAt: number; hostReplyDeadline: number } {
  return {
    sentToHostAt: nowMs,
    hostReplyDeadline: nowMs + HOST_REPLY_WINDOW_MS,
  };
}
