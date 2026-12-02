import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@ryr/recent-searches';
const MAX = 5;

function clean(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const label = typeof entry.label === 'string' ? entry.label.trim() : '';
  const query = typeof entry.query === 'string' ? entry.query.trim() : '';
  const city = typeof entry.city === 'string' ? entry.city.trim() : '';
  if (!label && !query && !city) return null;
  const dates =
    entry.dates && entry.dates.start != null && entry.dates.end != null ? entry.dates : null;
  return {
    label: label || city || query,
    query: query || label,
    city,
    country: typeof entry.country === 'string' ? entry.country : '',
    region: typeof entry.region === 'string' ? entry.region : '',
    latitude: Number.isFinite(Number(entry.latitude)) ? Number(entry.latitude) : null,
    longitude: Number.isFinite(Number(entry.longitude)) ? Number(entry.longitude) : null,
    dates,
  };
}

function samePlace(a, b) {
  const key = (entry) => `${entry.city}|${entry.query}`.trim().toLowerCase();
  return key(a) === key(b);
}

export async function loadRecentSearches() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(clean).filter(Boolean).slice(0, MAX);
  } catch (_) {
    return [];
  }
}

/** Newest first. The same place replaces its older row. Keeps five. */
export async function saveRecentSearch(entry) {
  const next = clean(entry);
  if (!next) return loadRecentSearches();
  const current = await loadRecentSearches();
  const merged = [next, ...current.filter((row) => !samePlace(row, next))].slice(0, MAX);
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(merged));
  } catch (_) {
    /* the search still continues if the device cannot store it */
  }
  return merged;
}
