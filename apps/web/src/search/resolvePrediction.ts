import {
  formatLocationLabel,
  parsePlaceDetails,
  placeDetails,
  placesAutocomplete,
  provinceCode,
  type PlacePrediction,
} from '../api/maps';
import type { PlacesAutocompleteBias } from '../api/placesAutocompleteParams';
import type { SearchPlace } from './searchState';

/**
 * Soft bias for place suggestions: a circle over Manitoba and Saskatchewan.
 * The API already limits results to Canada; this only ranks the prairies first,
 * so "Bran" finds Brandon, MB before anything in Ontario.
 */
export const PRAIRIE_BIAS: PlacesAutocompleteBias = {
  latitude: 52.0,
  longitude: -101.0,
  radiusMeters: 900_000,
};

export function newSessionToken(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `s-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Turn a picked suggestion into a full search place (fetches details; falls back to the description). */
export async function placeFromPrediction(row: PlacePrediction, token: string): Promise<SearchPlace> {
  let parsed;
  try {
    parsed = parsePlaceDetails(await placeDetails(row.place_id, token), row.description);
  } catch {
    parsed = parsePlaceDetails(null, row.description);
  }
  const city = parsed.city.trim() || row.description.split(',')[0]!.trim();
  const label =
    parsed.postalCode || parsed.street
      ? parsed.query
      : formatLocationLabel({ city, region: parsed.region, regionCode: parsed.regionCode, fallback: parsed.query });
  return {
    label: label || row.description,
    city,
    region: provinceCode(parsed.regionCode || parsed.region || ''),
    latitude: parsed.latitude,
    longitude: parsed.longitude,
  };
}

/**
 * Search was submitted with typed text and no pick: use the top suggestion, or null when there isn't one.
 * Free text is never searched as a place on its own.
 */
export async function firstPlaceFor(query: string): Promise<SearchPlace | null> {
  const token = newSessionToken();
  try {
    const [row] = await placesAutocomplete(query, { sessionToken: token, bias: PRAIRIE_BIAS });
    return row ? await placeFromPrediction(row, token) : null;
  } catch {
    return null;
  }
}
