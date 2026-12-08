/**
 * Canonical customer website for shared / referral links.
 * Bare apex (rentyourride.ca / .com) only forwards "/" — deep paths 404.
 */
export const PUBLIC_WEB_ORIGIN = 'https://www.rentyourride.ca';

/** Display / share hostname for invite links (www until apex leaves Wix). */
export const REFERRAL_LINK_HOST = 'www.rentyourride.ca';

export function publicWebUrl(path = '') {
  if (!path) return PUBLIC_WEB_ORIGIN;
  const normalized = String(path).startsWith('/') ? path : `/${path}`;
  return `${PUBLIC_WEB_ORIGIN}${normalized}`;
}

/** Guest invite link shown in the app and share sheet: rentyourride.ca/i/CODE */
export function referralInvitePath(code) {
  const trimmed = String(code || '').trim();
  if (!trimmed) return '/i';
  return `/i/${encodeURIComponent(trimmed)}`;
}

export function referralInviteUrl(code) {
  return `https://${REFERRAL_LINK_HOST}${referralInvitePath(code)}`;
}

/** Legacy landing (session storage + signup ?ref=). */
export const REFERRAL_INVITE_BASE = `${PUBLIC_WEB_ORIGIN}/invite`;