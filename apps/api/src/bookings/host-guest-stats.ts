/**
 * What a host sees about the guest on a request or a trip: their average rating from this host's reviews and
 * how many trips they have finished with this host. One definition, computed on the server, so the request
 * page and the trip page can never disagree (they used to count whatever list the browser had loaded).
 */
export type GuestStatsRow = { id: string; status: string; lifecycle?: Record<string, unknown> | null };
export type GuestStats = { rating: string | null; trips: number | null };

export function hostGuestStats(thisBookingId: string, rows: GuestStatsRow[]): GuestStats {
  const others = rows.filter((r) => r.id !== thisBookingId);
  const completed = others.filter((r) => r.status === 'completed').length;
  const scores = others
    .map((r) => Number((r.lifecycle?.hostReview as { rating?: unknown } | undefined)?.rating))
    .filter((n) => Number.isFinite(n) && n > 0);
  const average = scores.length ? scores.reduce((sum, n) => sum + n, 0) / scores.length : null;
  return { rating: average != null ? average.toFixed(1) : null, trips: completed > 0 ? completed : null };
}
