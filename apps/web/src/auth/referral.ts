import { applyReferralCode } from '../api/referrals';

export const REFERRAL_CODE_STORAGE_KEY = 'ryr_referral_code';

export function storeReferralCode(code: string): void {
  const trimmed = code.trim();
  if (!trimmed) return;
  try {
    sessionStorage.setItem(REFERRAL_CODE_STORAGE_KEY, trimmed);
  } catch {
    /* private mode */
  }
}

/** After any new sign-up: apply the stored invite code once, then clear it. Never blocks sign-up. */
export async function applyStoredReferralCode(): Promise<void> {
  let code = '';
  try {
    code = sessionStorage.getItem(REFERRAL_CODE_STORAGE_KEY) || '';
  } catch {
    return;
  }
  if (!code) return;
  try {
    await applyReferralCode(code);
  } catch {
    /* invalid or already used code: sign-up still succeeds */
  } finally {
    try {
      sessionStorage.removeItem(REFERRAL_CODE_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}
