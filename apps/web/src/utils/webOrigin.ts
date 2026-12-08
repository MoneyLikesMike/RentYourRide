const FEDEV = 'https://fedev.rentyourride.ca';
/** Canonical public origin while apex stays on Wix. Used for check-in QR and cross-device links. */
const PROD = 'https://www.rentyourride.ca';

/**
 * Origin for links people open on another device (the check-in QR). A phone can't reach localhost,
 * so local builds point at fedev; production always uses www (app/www both serve the site).
 */
export function publicWebOrigin(): string {
  if (typeof window === 'undefined') return FEDEV;
  const { hostname, origin } = window.location;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.local')) return FEDEV;
  if (hostname === 'www.rentyourride.ca' || hostname === 'app.rentyourride.ca') return PROD;
  return origin;
}

export function publicWebUrl(path: string): string {
  return `${publicWebOrigin()}${path.startsWith('/') ? path : `/${path}`}`;
}

/** A computer: 768 px or wider and no touch screen. */
export function isDesktopDevice(): boolean {
  if (typeof window === 'undefined') return true;
  const wide = window.matchMedia?.('(min-width: 768px)').matches ?? true;
  const touch = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  return wide && !touch;
}
