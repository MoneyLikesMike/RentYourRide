/** A heart tapped while signed out is kept for 30 minutes and applied after sign-in. */
const KEY = 'ryr.pendingFavorite';
const TTL_MS = 30 * 60 * 1000;

export function rememberPendingFavorite(listingId: string): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ listingId, at: Date.now() }));
  } catch {
    /* storage unavailable: they just save it again after signing in */
  }
}

/** Returns the pending ride id (and clears it). Pass an id to only take a matching one. */
export function takePendingFavorite(onlyId?: string): string | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const pending = JSON.parse(raw) as { listingId?: string; at?: number };
    if (!pending.listingId) return null;
    if (onlyId && pending.listingId !== onlyId) return null;
    sessionStorage.removeItem(KEY);
    return Date.now() - (pending.at ?? 0) < TTL_MS ? pending.listingId : null;
  } catch {
    return null;
  }
}
