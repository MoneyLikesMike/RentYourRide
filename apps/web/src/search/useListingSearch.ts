import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../api/http';
import { searchListings } from '../api/listings';
import { forwardGeocode, provinceCode } from '../api/maps';
import { hasSearchOrigin } from '../utils/searchLocation';
import type { SearchListing } from './filters';
import type { SearchState } from './searchState';

export type SearchStatus = 'idle' | 'needs-location' | 'loading' | 'ok' | 'error';

export type ResolvedPlace = {
  latitude: number | null;
  longitude: number | null;
  province: string;
};

/** The API caps the radius at 100 km. */
export const API_MAX_RADIUS_KM = 100;

/**
 * Loads rides for a place and trip window. The API returns every ride in the
 * radius in one response (no paging), so filters and counts run in the browser.
 * Distances over 100 km (and province / national) re-query without a location
 * and are cut by distance afterwards in `filterListings`.
 */
export function useListingSearch(state: SearchState) {
  const { place, start, end, filters } = state;
  const [rows, setRows] = useState<SearchListing[]>([]);
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [geocoded, setGeocoded] = useState<{ key: string; latitude: number; longitude: number; province: string } | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  /** When a dated search finds nothing: does this place have any rides at all? */
  const [placeHasRides, setPlaceHasRides] = useState<boolean | null>(null);

  const hasCoords = hasSearchOrigin(place.latitude, place.longitude);
  const cityKey = place.city.trim().toLowerCase();

  // Shared links often carry only a city. Resolve it once, like a Places pick.
  useEffect(() => {
    if (hasCoords || !place.city.trim()) return;
    if (geocoded?.key === cityKey) return;
    let cancelled = false;
    forwardGeocode(place.city)
      .then((r) => {
        if (!cancelled) {
          setGeocoded({ key: cityKey, latitude: r.latitude, longitude: r.longitude, province: provinceCode(r.region || '') });
        }
      })
      .catch(() => {
        /* the city name alone still works for the search */
      });
    return () => {
      cancelled = true;
    };
  }, [hasCoords, place.city, cityKey, geocoded?.key]);

  const resolved: ResolvedPlace = useMemo(() => {
    if (hasCoords) {
      return {
        latitude: place.latitude,
        longitude: place.longitude,
        province: provinceCode(place.region || ''),
      };
    }
    if (geocoded?.key === cityKey) {
      return { latitude: geocoded.latitude, longitude: geocoded.longitude, province: geocoded.province };
    }
    return { latitude: null, longitude: null, province: provinceCode(place.region || '') };
  }, [hasCoords, place.latitude, place.longitude, place.region, geocoded, cityKey]);

  const wide = filters.distance !== '50' && filters.distance !== '100';
  const radiusKm = Math.min(API_MAX_RADIUS_KM, Number(filters.distance) || API_MAX_RADIUS_KM);
  const hasPlace = Boolean(place.city.trim()) || hasCoords;

  useEffect(() => {
    if (!hasPlace) {
      setRows([]);
      setStatus('needs-location');
      setError(null);
      return;
    }
    const ctrl = new AbortController();
    setStatus('loading');
    setError(null);
    (async () => {
      try {
        const data = await searchListings({
          ...(wide
            ? {}
            : {
                city: place.city || undefined,
                latitude: resolved.latitude,
                longitude: resolved.longitude,
                radiusKm,
              }),
          start,
          end,
          signal: ctrl.signal,
        });
        if (ctrl.signal.aborted) return;
        setRows(Array.isArray(data) ? (data as SearchListing[]) : []);
        setStatus('ok');
      } catch (err) {
        if (ctrl.signal.aborted) return;
        setStatus('error');
        setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Search failed');
      }
    })();
    return () => ctrl.abort();
    // resolved lat/lng intentionally included: a late geocode refines the radius.
  }, [hasPlace, wide, place.city, resolved.latitude, resolved.longitude, radiusKm, start, end, reloadToken]);

  // Zero rides for the chosen dates is not the same as a city with no hosts.
  useEffect(() => {
    setPlaceHasRides(null);
    if (status !== 'ok' || rows.length > 0) return;
    if (start == null || end == null) {
      setPlaceHasRides(false);
      return;
    }
    let cancelled = false;
    searchListings({
      city: place.city || undefined,
      latitude: resolved.latitude,
      longitude: resolved.longitude,
      radiusKm,
    })
      .then((all) => {
        if (!cancelled) setPlaceHasRides(Array.isArray(all) && all.length > 0);
      })
      .catch(() => {
        if (!cancelled) setPlaceHasRides(true);
      });
    return () => {
      cancelled = true;
    };
  }, [status, rows.length, start, end, place.city, resolved.latitude, resolved.longitude, radiusKm]);

  return { rows, status, error, resolved, placeHasRides, reload: () => setReloadToken((n) => n + 1) };
}
