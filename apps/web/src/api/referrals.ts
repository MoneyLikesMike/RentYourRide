import { apiFetch } from './http';
import { SITE_ORIGIN } from '../components/PageMeta';

export type ReferralSummary = {
  referralCode: string;
  creditsBalance: string | number;
  stats?: {
    invitedCount: number;
    earnedCount: number;
    pendingCount: number;
    earnedDollars: number;
  };
  invites?: Array<{
    userId: string;
    name: string;
    appliedAt: string | null;
    status: 'pending' | 'earned' | 'invited';
  }>;
  ledger?: Array<{
    id: string;
    amount: string;
    reason: string;
    bookingId: string | null;
    friendUserId: string | null;
    createdAt: string;
  }>;
};

export async function getReferralsSummary(): Promise<ReferralSummary> {
  return apiFetch<ReferralSummary>('v1/referrals', { method: 'GET' });
}

export async function applyReferralCode(
  code: string,
): Promise<ReferralSummary> {
  return apiFetch<ReferralSummary>('v1/referrals/apply-code', {
    method: 'POST',
    json: { code },
  });
}

export type InviteLookup = {
  valid: boolean;
  firstName: string | null;
};

/** Public — invite landing uses this to show the inviter’s first name. */
export async function lookupInvite(code: string): Promise<InviteLookup> {
  return apiFetch<InviteLookup>(
    `v1/referrals/invite/${encodeURIComponent(code.trim())}`,
    { method: 'GET', auth: false },
  );
}

/** Shareable invite URL on the canonical www origin (apex deep links 404). */
export function inviteLink(code: string): string {
  return `${SITE_ORIGIN}/i/${encodeURIComponent(code)}`;
}
