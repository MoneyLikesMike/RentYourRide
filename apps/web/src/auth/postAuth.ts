import type { Location } from 'react-router-dom';

const KEY = 'ryr.postAuthReturn';

export type PostAuthTarget = { path: string; state?: unknown };

/** Remember where to send someone once sign-up (including phone verification) finishes. */
export function rememberPostAuthTarget(target: PostAuthTarget | null): void {
  try {
    if (!target) sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(target));
  } catch {
    /* private mode */
  }
}

export function consumePostAuthTarget(): PostAuthTarget | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    return JSON.parse(raw) as PostAuthTarget;
  } catch {
    return null;
  }
}

export function locationToTarget(loc: Pick<Location, 'pathname' | 'search' | 'hash' | 'state'>): PostAuthTarget {
  return { path: `${loc.pathname}${loc.search}${loc.hash}`, state: loc.state ?? undefined };
}
