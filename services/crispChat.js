import { Linking } from 'react-native';
import { getCrispWebsiteId, isCrispConfigured } from '../constants/crisp';

const SUPPORT_MAILTO =
  'mailto:support@rentyourride.ca?subject=' +
  encodeURIComponent('Rent Your Ride - Support');

let configured = false;

function loadSdk() {
  return require('crisp-sdk-react-native');
}

/**
 * Lazy configure — never call from cold-start App mount.
 * Native CrispSDK.configure has aborted TestFlight launches when run at boot.
 */
export function configureCrisp() {
  if (!isCrispConfigured() || configured) return;
  try {
    const { configure } = loadSdk();
    configure(getCrispWebsiteId());
    configured = true;
  } catch (err) {
    console.warn('[Crisp] configure failed', err?.message || err);
  }
}

/**
 * Identify the signed-in member and push §11 session segments/data.
 * Optional `signature` is the HMAC from GET /v1/users/me/crisp-signature.
 */
export function identifyCrispUser({
  id,
  email,
  nickname,
  phone,
  avatarUrl,
  signature,
  segments,
  data,
} = {}) {
  if (!isCrispConfigured()) return;
  // Only identify after a successful configure (Help/chat or explicit call).
  if (!configured) return;
  try {
    const {
      setTokenId,
      setUserEmail,
      setUserNickname,
      setUserPhone,
      setUserAvatar,
      setSessionSegments,
      setSessionString,
    } = loadSdk();
    if (id) setTokenId(String(id));
    if (email) {
      const trimmed = String(email).trim();
      if (signature && typeof setUserEmail === 'function') {
        try {
          setUserEmail(trimmed, String(signature));
        } catch {
          setUserEmail(trimmed);
        }
      } else if (email) {
        setUserEmail(trimmed);
      }
    }
    if (nickname) setUserNickname(String(nickname).trim());
    if (phone) setUserPhone(String(phone).trim());
    if (avatarUrl) setUserAvatar(String(avatarUrl).trim());
    if (Array.isArray(segments) && segments.length && typeof setSessionSegments === 'function') {
      setSessionSegments(segments, true);
    } else if (typeof setSessionSegments === 'function') {
      setSessionSegments(['mobile-app'], true);
    }
    if (data && typeof data === 'object' && typeof setSessionString === 'function') {
      for (const [key, value] of Object.entries(data)) {
        if (value != null && value !== '') setSessionString(String(key), String(value));
      }
    }
  } catch (err) {
    console.warn('[Crisp] identify failed', err?.message || err);
  }
}

export function resetCrispSession() {
  if (!isCrispConfigured() || !configured) return;
  try {
    loadSdk().resetSession();
  } catch (err) {
    console.warn('[Crisp] reset failed', err?.message || err);
  }
}

/**
 * Opens native Crisp chat. Falls back to email if the SDK isn’t linked yet.
 * @param {{ topic?: string, note?: string }} [opts]
 */
export function openCrispChat(opts = {}) {
  if (!isCrispConfigured()) {
    Linking.openURL(SUPPORT_MAILTO).catch(() => {});
    return;
  }
  try {
    configureCrisp();
    const { setSessionString, openChat, show } = loadSdk();
    if (opts.topic) setSessionString('topic', String(opts.topic));
    if (opts.note) setSessionString('note', String(opts.note));
    if (typeof openChat === 'function') openChat();
    else show();
  } catch (err) {
    console.warn('[Crisp] open failed', err?.message || err);
    Linking.openURL(SUPPORT_MAILTO).catch(() => {});
  }
}
