/**
 * Canonical customer website origin for user-facing links (emails, admin,
 * referrals). Bare apex domains (rentyourride.ca / .com) only forward "/" via
 * GoDaddy — any path 404s — so generated links must always use www.
 *
 * Override with an env var (no trailing slash). First one set wins:
 *   1. PUBLIC_WEB_ORIGIN  (what the deploy scripts set: prod https://www.rentyourride.ca,
 *                          bedev https://fedev.rentyourride.ca)
 *   2. WEB_BASE_URL       (the name Michael/Claude use for the same thing)
 *   3. WEB_PUBLIC_ORIGIN  (older alias)
 * Never derive website links from PUBLIC_BASE_URL: that is the API's own origin (backend / bedev).
 */
export const DEFAULT_PUBLIC_WEB_ORIGIN = 'https://www.rentyourride.ca';

type EnvReader =
  | { get: (key: string) => string | undefined }
  | Record<string, string | undefined>
  | undefined;

function readEnv(env: EnvReader, key: string): string | undefined {
  if (!env) return process.env[key];
  if (typeof (env as { get?: unknown }).get === 'function') {
    return (env as { get: (k: string) => string | undefined }).get(key);
  }
  const value = (env as Record<string, string | undefined>)[key];
  return typeof value === 'string' ? value : undefined;
}

/** Public marketing / customer website origin (no trailing slash). */
export function publicWebOrigin(env?: EnvReader): string {
  const raw =
    readEnv(env, 'PUBLIC_WEB_ORIGIN')?.trim() ||
    readEnv(env, 'WEB_BASE_URL')?.trim() ||
    readEnv(env, 'WEB_PUBLIC_ORIGIN')?.trim() ||
    '';
  return (raw || DEFAULT_PUBLIC_WEB_ORIGIN).replace(/\/$/, '');
}

/** Absolute URL on the public website (`path` may or may not start with `/`). */
export function publicWebUrl(path: string, env?: EnvReader): string {
  const origin = publicWebOrigin(env);
  if (!path) return origin;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${origin}${normalized}`;
}

/** CTA URLs for the post-verify Welcome email (Pinpoint `Url.*` variables). */
export function welcomeEmailCtaUrls(env?: EnvReader): {
  searchYourCity: string;
  listYourRide: string;
} {
  return {
    searchYourCity: publicWebUrl('/find-your-car', env),
    listYourRide: publicWebUrl('/profile/list-your-ride', env),
  };
}
