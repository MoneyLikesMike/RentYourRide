/** Thin wrapper over GA4 (gtag is loaded in index.html). Safe to call when blocked or not loaded. */
export function trackEvent(name: string, params?: Record<string, unknown>): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  window.gtag('event', name, params);
}

export type AuthMethod = 'apple' | 'google' | 'email';
