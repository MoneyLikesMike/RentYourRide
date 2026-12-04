/** One-tap QA sign-in exists only on the bedev API. Production must 404. */
export function qaToolsAllowed(publicBaseUrl: string | undefined): boolean {
  const base = (publicBaseUrl || '').trim().replace(/\/$/, '').toLowerCase();
  return base === 'https://bedev.rentyourride.ca';
}

/**
 * Tokens are issued only for RentYourRide QA accounts (qa-…@rentyourride.ca).
 * Returns the normalised email, or null for anything else.
 */
export function qaAccountEmail(email: string | null | undefined): string | null {
  const value = String(email || '').trim().toLowerCase();
  if (!/^qa-[a-z0-9][a-z0-9+._-]*@rentyourride\.ca$/.test(value)) return null;
  return value;
}
