/** The last five searches, kept on this device only (same rule as the app). */
const KEY = 'ryr.recentSearches';
const MAX = 5;

export type RecentSearch = {
  label: string;
  city: string;
  region: string;
  latitude: number | null;
  longitude: number | null;
};

function clean(raw: unknown): RecentSearch | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const label = typeof r.label === 'string' ? r.label.trim() : '';
  const city = typeof r.city === 'string' ? r.city.trim() : '';
  if (!label && !city) return null;
  const lat = Number(r.latitude);
  const lng = Number(r.longitude);
  return {
    label: label || city,
    city,
    region: typeof r.region === 'string' ? r.region : '',
    latitude: Number.isFinite(lat) && r.latitude != null ? lat : null,
    longitude: Number.isFinite(lng) && r.longitude != null ? lng : null,
  };
}

export function loadRecentSearches(): RecentSearch[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(parsed)
      ? parsed.map(clean).filter((r): r is RecentSearch => r !== null).slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

const same = (a: RecentSearch, b: RecentSearch) =>
  `${a.city}|${a.label}`.toLowerCase() === `${b.city}|${b.label}`.toLowerCase();

export function saveRecentSearch(entry: RecentSearch): RecentSearch[] {
  const next = clean(entry);
  const current = loadRecentSearches();
  if (!next) return current;
  const merged = [next, ...current.filter((r) => !same(r, next))].slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(merged));
  } catch {
    /* the search still runs if the browser can't store it */
  }
  return merged;
}
