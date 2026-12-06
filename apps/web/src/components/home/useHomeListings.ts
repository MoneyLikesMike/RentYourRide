import { useEffect, useState } from 'react';
import {
  listingPhotoUrl,
  searchListings,
  type ListingSummary,
} from '../../api/listings';
import {
  DEFAULT_MARKET,
  haversineKm,
  MAX_RESULT_DISTANCE_KM,
  resolveLocalOrigin,
  SEARCH_RADIUS_KM,
} from '../../utils/searchLocation';

export type StripItem = {
  listing: ListingSummary;
  distanceKm?: number | null;
  badge?: 'new';
};

export type HomeStrips = {
  nearYou: StripItem[];
  bestValue: StripItem[];
  newHosts: StripItem[];
};

export type HomeListings = {
  strips: HomeStrips;
  /** Real listing photos, used by the phone and browser scenes and the photo cards. */
  photos: string[];
  loaded: boolean;
};

const EMPTY: HomeStrips = { nearYou: [], bestValue: [], newHosts: [] };

function tripCount(listing: ListingSummary): number {
  const n = Number(listing.hostTrips ?? 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function buildStrips(
  listings: ListingSummary[],
  origin: { latitude: number; longitude: number } | null,
  limit = 4,
): HomeStrips {
  // A card without a photo looks broken, so rides without one stay out of the strips.
  const pool = listings.filter((l) => l && l.id && listingPhotoUrl(l));
  const used = new Set<string>();

  const claim = (
    candidates: ListingSummary[],
    mapItem: (listing: ListingSummary) => StripItem,
  ): StripItem[] => {
    const out: StripItem[] = [];
    for (const listing of candidates) {
      const id = String(listing.id);
      if (used.has(id)) continue;
      used.add(id);
      out.push(mapItem(listing));
      if (out.length >= limit) break;
    }
    return out;
  };

  const newHosts = claim(
    pool.filter((l) => tripCount(l) === 0),
    (listing) => ({ listing, badge: 'new' }),
  );

  const remainingNear = pool
    .filter((l) => !used.has(String(l.id)))
    .map((listing) => {
      const lat = Number(listing.latitude);
      const lon = Number(listing.longitude);
      let dist: number | null = null;
      if (origin && Number.isFinite(lat) && Number.isFinite(lon)) {
        dist = haversineKm(origin.latitude, origin.longitude, lat, lon);
      }
      return { listing, distanceKm: dist };
    })
    .filter((row) => {
      // Near-you never shows continental distances.
      if (row.distanceKm == null) return false;
      return row.distanceKm <= MAX_RESULT_DISTANCE_KM;
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));

  const nearYou: StripItem[] = [];
  for (const row of remainingNear) {
    const id = String(row.listing.id);
    if (used.has(id)) continue;
    used.add(id);
    nearYou.push({ listing: row.listing, distanceKm: row.distanceKm });
    if (nearYou.length >= limit) break;
  }

  const bestValue = claim(
    pool
      .filter((l) => !used.has(String(l.id)))
      .sort(
        (a, b) => (Number(a.pricePerDay) || 0) - (Number(b.pricePerDay) || 0),
      ),
    (listing) => ({ listing }),
  );

  return { nearYou, bestValue, newHosts };
}

/**
 * Home discovery data. Always local-first: GPS when allowed, otherwise
 * Winnipeg, never an unbounded nationwide browse.
 */
export function useHomeListings(): HomeListings {
  const [state, setState] = useState<HomeListings>({
    strips: EMPTY,
    photos: [],
    loaded: false,
  });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const resolved = await resolveLocalOrigin();
      const origin = resolved.origin;
      const city =
        resolved.source === 'default'
          ? DEFAULT_MARKET.city
          : resolved.city || undefined;

      let listings: ListingSummary[] = [];
      try {
        listings = await searchListings({
          city,
          latitude: origin.latitude,
          longitude: origin.longitude,
          radiusKm: SEARCH_RADIUS_KM,
        });
      } catch {
        listings = [];
      }

      if (cancelled) return;
      const photos: string[] = [];
      // Listings with the most photos are the best-presented: they lead the pool.
      const byPhotos = [...listings].sort(
        (a, b) => (b.photos?.length ?? 0) - (a.photos?.length ?? 0),
      );
      for (const l of byPhotos) {
        const url = listingPhotoUrl(l);
        if (url && !photos.includes(url)) photos.push(url);
        if (photos.length >= 12) break;
      }
      setState({
        strips: buildStrips(listings, origin, 4),
        photos,
        loaded: true,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
