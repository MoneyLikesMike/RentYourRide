import { randomBytes } from 'crypto';

/** Secrets that must never sign tokens outside a throwaway local run. */
const KNOWN_WEAK_JWT_SECRETS = new Set([
  'dev-jwt-secret-change-me',
  'change-me',
  'changeme',
  'secret',
  'jwt-secret',
  'jwt_secret',
  'password',
]);

// 24+ random characters is far beyond brute force for HS256. (Production today
// has a 31 character secret, so a higher floor would stop it from starting.)
export const MIN_JWT_SECRET_LENGTH = 24;

type Env = Record<string, string | undefined>;

function hostOf(url: string | undefined): string {
  const raw = (url || '').trim().toLowerCase();
  if (!raw) return '';
  try {
    return new URL(raw).host;
  } catch {
    return raw.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  }
}

/** bedev (the shared test API). It also runs with NODE_ENV=production. */
export function isBedevApi(env: Env = process.env): boolean {
  return hostOf(env.PUBLIC_BASE_URL) === 'bedev.rentyourride.ca';
}

/**
 * The real customer API. Anything running with NODE_ENV=production that is not
 * bedev counts, including a missing PUBLIC_BASE_URL, so a misconfigured box
 * fails closed.
 */
export function isLiveProduction(env: Env = process.env): boolean {
  return env.NODE_ENV === 'production' && !isBedevApi(env);
}

/**
 * Test-only shortcuts (finish a trip instantly, short reply windows). Needs
 * ALLOW_DEV_SHORTCUTS and is never on for the live customer API, even if the
 * variable is set there by mistake.
 */
export function devShortcutsEnabled(env: Env = process.env): boolean {
  const flag = env.ALLOW_DEV_SHORTCUTS === '1' || env.ALLOW_DEV_SHORTCUTS === 'true';
  return flag && !isLiveProduction(env);
}

/**
 * Trip completion rules (who may end a trip and when, server-stamped
 * check-out times, payout held until a real end). Off unless
 * TRIP_COMPLETION_RULES is 1 or true. The lifecycle key allowlist is not part
 * of this switch and is always on.
 */
export function tripCompletionRulesEnabled(env: Env = process.env): boolean {
  return env.TRIP_COMPLETION_RULES === '1' || env.TRIP_COMPLETION_RULES === 'true';
}

export function jwtSecretProblem(secret: string | undefined | null): string | null {
  const value = (secret ?? '').trim();
  if (!value) return 'JWT_SECRET is not set';
  if (KNOWN_WEAK_JWT_SECRETS.has(value.toLowerCase())) {
    return 'JWT_SECRET is a known placeholder value';
  }
  if (value.length < MIN_JWT_SECRET_LENGTH) {
    return `JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters`;
  }
  if (new Set(value).size < 8) {
    return 'JWT_SECRET has too little variety';
  }
  return null;
}

let ephemeralSecret: string | null = null;

/**
 * The signing secret for access tokens.
 *
 * In production a missing or weak secret is fatal. Outside production a missing
 * secret gets a random per-process one, so there is no guessable default and
 * tokens simply stop working after a restart.
 */
export function resolveJwtSecret(
  configured: string | undefined | null,
  env: Env = process.env,
): string {
  const problem = jwtSecretProblem(configured);
  if (!problem) return (configured as string).trim();
  if (env.NODE_ENV === 'production') {
    throw new Error(`Refusing to start: ${problem}.`);
  }
  if ((configured ?? '').trim()) {
    // Set but weak outside production: still refuse the known placeholders.
    if (KNOWN_WEAK_JWT_SECRETS.has((configured as string).trim().toLowerCase())) {
      throw new Error(`Refusing to start: ${problem}.`);
    }
    return (configured as string).trim();
  }
  if (!ephemeralSecret) ephemeralSecret = randomBytes(48).toString('hex');
  return ephemeralSecret;
}

/** Test hook. */
export function resetEphemeralJwtSecretForTests(): void {
  ephemeralSecret = null;
}

const BASE_CORS_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*rentyourride\.(ca|com)$/i;
const LOCAL_CORS_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

/**
 * Browser origins allowed to call the API. Our own domains (any subdomain, so
 * www / app / admin / fedev / festage / admindev), plus CORS_ORIGINS, plus
 * localhost everywhere except live production. Requests with no Origin header
 * (the mobile app, curl, server to server) are not CORS requests at all.
 */
export function isAllowedCorsOrigin(
  origin: string | undefined | null,
  env: Env = process.env,
): boolean {
  if (!origin) return true;
  const value = origin.trim();
  if (BASE_CORS_ORIGIN.test(value)) return true;
  const extra = (env.CORS_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean);
  if (extra.includes(value.replace(/\/$/, ''))) return true;
  if (!isLiveProduction(env) && LOCAL_CORS_ORIGIN.test(value)) return true;
  return false;
}
