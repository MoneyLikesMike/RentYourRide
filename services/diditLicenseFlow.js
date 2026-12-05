import { abandonDiditLicenseSession, createDiditLicenseSession } from './diditApi';
import { getMe } from './usersApi';

/**
 * Creates a bedev Didit session and launches the native verification flow.
 * Status updates arrive via POST /v1/webhooks/didit on the API.
 *
 * Lazy-require the native SDK so importing this module (via license screens on
 * SharedBrowseStacks) cannot crash cold start if Didit isn’t linked yet.
 *
 * @returns {Promise<import('@didit-protocol/sdk-react-native').VerificationResult>}
 */
export async function submitLicenseToDidit() {
  const { startVerification } = require('@didit-protocol/sdk-react-native');
  const session = await createDiditLicenseSession();
  const token = session?.session_token;
  if (!token) {
    throw new Error('Could not start verification session.');
  }

  return startVerification(token, {
    languageCode: 'en',
    closeOnComplete: true,
    showExitConfirmation: true,
  });
}

/**
 * @param {import('@didit-protocol/sdk-react-native').VerificationResult} result
 * @returns {'completed' | 'cancelled' | 'failed'}
 */
export function diditResultKind(result) {
  return result?.type || 'failed';
}

const PENDING_LICENCE = ['pending_review', 'in_progress', 'resubmitted', 'awaiting_user'];

async function licenceLooksPending() {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const me = await getMe();
      const status = (me?.licenseVerificationStatus || '').trim();
      if (me?.licenseVerified) return false;
      if (PENDING_LICENCE.includes(status)) return true;
    } catch (_) {
      /* try again */
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/**
 * Starts Didit immediately. A licence already in review opens the review screen.
 * When the guest finishes Didit and it is not approved yet, opens that same screen.
 * @returns {Promise<{ type: string, approved?: boolean, error?: { message?: string } }>}
 */
export async function beginLicenceCheck(navigation, options = {}) {
  const stay = options.stay === true;
  const force = options.force === true;
  let me = null;
  try {
    me = await getMe();
  } catch (_) {
    me = null;
  }
  const status = (me?.licenseVerificationStatus || '').trim();
  // Profile "Update licence" forces a new Didit session even when already approved.
  if (me?.licenseVerified && !force) return { type: 'already', approved: true };
  if (status === 'pending_review' && !force) {
    if (!stay) navigation?.navigate?.('LicenseVerificationPendingScreen');
    return { type: 'pending' };
  }
  if (force || status === 'in_progress' || status === 'awaiting_user') {
    try {
      await abandonDiditLicenseSession();
    } catch (_) {
      /* still attempt a new session */
    }
  }

  const result = await submitLicenseToDidit();
  if (result?.type === 'cancelled') return result;
  if (result?.type !== 'completed') {
    throw new Error(result?.error?.message || 'Something went wrong. Please try again.');
  }

  let approved = false;
  try {
    approved = Boolean((await getMe())?.licenseVerified);
  } catch (_) {
    approved = false;
  }
  if (!approved && !stay) navigation?.navigate?.('LicenseVerificationPendingScreen');
  if (!approved && stay) {
    const pending = await licenceLooksPending();
    return { ...result, approved: false, type: pending ? 'pending' : result.type };
  }
  return { ...result, approved };
}
