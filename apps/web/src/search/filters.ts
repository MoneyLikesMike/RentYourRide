import type { ListingSummary } from '../api/listings';
import { distanceKm } from '../utils/listingCardMeta';
import type { SearchFilters, SortKey } from './searchState';

/** Fields the search endpoint returns beyond the summary type. */
export type SearchListing = ListingSummary & {
  deliveryPrice?: number;
  deliveryEnabled?: boolean | null;
  dailyKm?: string;
  color?: string;
  pickupAddress?: string;
  hostReplyTime?: string;
};

export type Origin = { latitude: number; longitude: number } | null;

/* ---------- Vehicle type groups ---------- */

export const VEHICLE_GROUPS: Array<{ value: string; label: string; match: (t: string) => boolean }> = [
  { value: 'car', label: 'Car', match: (t) => /\b(car|sedan|saloon|hatchback|coupe|wagon|convertible)\b/.test(t) },
  { value: 'suv', label: 'SUV', match: (t) => /\b(suv|crossover)\b/.test(t) },
  { value: 'truck', label: 'Truck', match: (t) => /(pickup|truck)/.test(t) },
  { value: 'van', label: 'Van', match: (t) => /van/.test(t) },
  { value: 'rv', label: 'RV', match: (t) => /(motorhome|\brv\b)/.test(t) },
  { value: 'moped', label: 'Moped', match: (t) => /(scooter|moped|motorcycle)/.test(t) },
  { value: 'bus', label: 'Bus', match: (t) => /\bbus\b/.test(t) },
];

function vehicleTypeText(l: SearchListing): string {
  const data = (l.vehicleData ?? {}) as Record<string, unknown>;
  return `${l.vehicleType ?? ''} ${String(data.style ?? '')}`.toLowerCase();
}

export function vehicleGroupOf(l: SearchListing): string | null {
  const text = vehicleTypeText(l);
  // Pickups also say "4dr Pickup"; vans can say "Minivan". Order matters: truck before van.
  for (const g of VEHICLE_GROUPS) {
    if (g.value === 'car' && /(suv|pickup|truck|van|bus)/.test(text)) continue;
    if (g.match(text)) return g.value;
  }
  return null;
}

/* ---------- Features ---------- */

export const FEATURE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'navigation', label: 'Navigation' },
  { value: 'bluetooth', label: 'Bluetooth' },
  { value: 'backupcamera', label: 'Back-up camera' },
  { value: 'heatedseats', label: 'Heated seats' },
  { value: 'snowtires', label: 'Snow tires' },
  { value: 'allwheeldrive', label: 'All-wheel drive' },
  { value: 'remotestart', label: 'Remote start' },
  { value: 'audioinput', label: 'Audio input' },
  { value: 'usb', label: 'USB' },
  { value: 'petfriendly', label: 'Pet friendly' },
  { value: 'convertible', label: 'Convertible' },
  { value: 'sunroof', label: 'Sunroof' },
];

const squash = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export function listingFeatureKeys(l: SearchListing): Set<string> {
  return new Set((Array.isArray(l.carFeatures) ? l.carFeatures : []).map(squash));
}

/* ---------- Vehicle data helpers ---------- */

function field(l: SearchListing, keys: string[]): string {
  const data = (l.vehicleData ?? {}) as Record<string, unknown>;
  for (const source of [data, l as unknown as Record<string, unknown>]) {
    for (const k of keys) {
      const v = source[k];
      if (v == null) continue;
      const t = String(v).trim();
      if (t) return t;
    }
  }
  return '';
}

export function makeOf(l: SearchListing): string {
  return field(l, ['make']);
}
export function modelOf(l: SearchListing): string {
  return field(l, ['model']);
}
export function yearOf(l: SearchListing): number | null {
  const n = Number(field(l, ['year']));
  return Number.isFinite(n) && n > 0 ? n : null;
}
export function colorOf(l: SearchListing): string {
  return field(l, ['color', 'colour']).toLowerCase();
}
export function fuelKey(value: string): string {
  const t = value.trim().toLowerCase();
  if (t === 'electricity' || t === 'electric') return 'electric';
  if (t === 'plug-in hybrid' || t === 'plugin hybrid' || t === 'plug in hybrid') return 'plug-in hybrid';
  return t;
}
export function fuelOf(l: SearchListing): string {
  return fuelKey(field(l, ['fuelType', 'fuel']));
}
export function transmissionKey(value: string): string {
  const t = value.trim().toLowerCase();
  if (t.includes('manual')) return 'manual';
  if (t.includes('auto')) return 'automatic';
  return t;
}
export function transmissionOf(l: SearchListing): string {
  return transmissionKey(field(l, ['transmission', 'transmissionType']));
}

/** Kilometres included per day; Infinity = unlimited; null = not stated. */
export function includedKm(l: SearchListing): number | null {
  const raw = l.dailyKm ?? (l.vehicleData as Record<string, unknown> | undefined)?.dailyKm;
  if (raw == null || String(raw).trim() === '') return null;
  const text = String(raw).toLowerCase();
  if (text.includes('unlimited')) return Infinity;
  const n = parseFloat(text.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function displayVehicleName(value: string): string {
  const text = value.trim();
  if (!text || text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/(^|[^a-z0-9])([a-z0-9]+)/g, (_m, sep: string, word: string) =>
    word.length <= 3 ? sep + word.toUpperCase() : sep + word.charAt(0).toUpperCase() + word.slice(1),
  );
}

/* ---------- Distance ---------- */

export function distanceFrom(l: SearchListing, origin: Origin): number | null {
  if (!origin) return null;
  const lat = Number(l.latitude);
  const lng = Number(l.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return distanceKm(origin.latitude, origin.longitude, lat, lng);
}

/** Two-letter province from "Winnipeg, MB" style addresses. */
export function provinceOf(l: SearchListing): string {
  const m = String(l.pickupAddress ?? '').match(/,\s*([A-Z]{2})(?:\s|,|$)/);
  return m ? m[1]! : '';
}

/* ---------- Filtering ---------- */

export type FilterGroup =
  | 'distance'
  | 'price'
  | 'instant'
  | 'delivery'
  | 'type'
  | 'features'
  | 'make'
  | 'model'
  | 'year'
  | 'color'
  | 'transmission'
  | 'fuel'
  | 'km';

export type FilterContext = {
  origin: Origin;
  /** Two-letter province of the search place, for "My province". */
  province: string;
};

export function offersDelivery(l: SearchListing): boolean {
  return l.deliveryEnabled === true || Number(l.deliveryPrice) > 0;
}

function matches(l: SearchListing, f: SearchFilters, ctx: FilterContext, skip?: FilterGroup): boolean {
  if (skip !== 'instant' && f.instant && !l.instantBooking) return false;
  if (skip !== 'delivery' && f.delivery && !offersDelivery(l)) return false;
  if (skip !== 'price') {
    const p = Number(l.pricePerDay) || 0;
    if (f.priceMin != null && p < f.priceMin) return false;
    if (f.priceMax != null && p > f.priceMax) return false;
  }
  if (skip !== 'type' && f.types.length) {
    const g = vehicleGroupOf(l);
    if (!g || !f.types.includes(g)) return false;
  }
  if (skip !== 'features' && f.features.length) {
    const have = listingFeatureKeys(l);
    if (!f.features.every((k) => have.has(k))) return false;
  }
  if (skip !== 'color' && f.color && !colorOf(l).includes(f.color.toLowerCase())) return false;
  if (skip !== 'make' && f.make && makeOf(l).toLowerCase() !== f.make.toLowerCase()) return false;
  if (skip !== 'model' && f.model && modelOf(l).toLowerCase() !== f.model.toLowerCase()) return false;
  if (skip !== 'year' && (f.yearFrom || f.yearTo)) {
    const y = yearOf(l);
    if (y == null) return false;
    if (f.yearFrom && y < Number(f.yearFrom)) return false;
    if (f.yearTo && y > Number(f.yearTo)) return false;
  }
  if (skip !== 'fuel' && f.fuel && fuelOf(l) !== fuelKey(f.fuel)) return false;
  if (skip !== 'transmission' && f.transmission && transmissionOf(l) !== transmissionKey(f.transmission)) {
    return false;
  }
  if (skip !== 'km' && f.km) {
    const km = includedKm(l);
    if (f.km === 'unlimited') {
      if (km !== Infinity) return false;
    } else if (km == null || km < Number(f.km)) {
      return false;
    }
  }
  if (skip !== 'distance') {
    if (f.distance === 'national') {
      /* all of Canada: no limit */
    } else if (f.distance === 'prov') {
      const prov = provinceOf(l);
      if (ctx.province && prov && prov !== ctx.province) return false;
    } else if (ctx.origin) {
      const km = distanceFrom(l, ctx.origin);
      if (km != null && km > Number(f.distance)) return false;
    }
  }
  return true;
}

export function filterListings(
  rows: SearchListing[],
  f: SearchFilters,
  ctx: FilterContext,
  skip?: FilterGroup,
): SearchListing[] {
  return rows.filter((l) => matches(l, f, ctx, skip));
}

export function sortListings(rows: SearchListing[], sort: SortKey, origin: Origin): SearchListing[] {
  const out = [...rows];
  const price = (l: SearchListing) => Number(l.pricePerDay) || 0;
  const hasPhoto = (l: SearchListing) => (Array.isArray(l.photos) && l.photos.length > 0 ? 1 : 0);
  if (sort === 'price-asc') out.sort((a, b) => price(a) - price(b));
  else if (sort === 'price-desc') out.sort((a, b) => price(b) - price(a));
  else if (sort === 'trips-asc') out.sort((a, b) => (a.hostTrips ?? 0) - (b.hostTrips ?? 0));
  else if (sort === 'closest') {
    out.sort((a, b) => {
      const l = distanceFrom(a, origin);
      const r = distanceFrom(b, origin);
      if (l == null) return 1;
      if (r == null) return -1;
      return l - r;
    });
  } else {
    // Best match: rides with photos first, otherwise the API's order.
    out.sort((a, b) => hasPhoto(b) - hasPhoto(a));
  }
  return out;
}

/* ---------- Facets (what the drawer offers, with counts) ---------- */

export type CatalogMake = { key: string; name: string; count: number; models: Array<{ key: string; name: string; count: number }> };

export function makeCatalog(rows: SearchListing[]): CatalogMake[] {
  const makes = new Map<string, CatalogMake & { modelMap: Map<string, { key: string; name: string; count: number }> }>();
  for (const l of rows) {
    const make = makeOf(l);
    if (!make) continue;
    const key = make.toLowerCase();
    let row = makes.get(key);
    if (!row) {
      row = { key, name: displayVehicleName(make), count: 0, models: [], modelMap: new Map() };
      makes.set(key, row);
    }
    row.count += 1;
    const model = modelOf(l);
    if (!model) continue;
    const mk = model.toLowerCase();
    const m = row.modelMap.get(mk) ?? { key: mk, name: displayVehicleName(model), count: 0 };
    m.count += 1;
    row.modelMap.set(mk, m);
  }
  return [...makes.values()]
    .map(({ modelMap, ...rest }) => ({
      ...rest,
      models: [...modelMap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function yearChoices(rows: SearchListing[]): string[] {
  const set = new Set<number>();
  rows.forEach((l) => {
    const y = yearOf(l);
    if (y) set.add(y);
  });
  return [...set].sort((a, b) => b - a).map(String);
}

export type FacetCounts = {
  type: Record<string, number>;
  feature: Record<string, number>;
  color: Record<string, number>;
  transmission: Record<string, number>;
  fuel: Record<string, number>;
  km: Record<string, number>;
  instant: number;
  delivery: number;
};

/**
 * How many rides each option would give if picked now (every other filter kept).
 * Options with 0 are shown disabled in the drawer.
 */
export function facetCounts(rows: SearchListing[], f: SearchFilters, ctx: FilterContext): FacetCounts {
  const base = (group: FilterGroup) => filterListings(rows, f, ctx, group);
  const counts: FacetCounts = { type: {}, feature: {}, color: {}, transmission: {}, fuel: {}, km: {}, instant: 0, delivery: 0 };

  for (const l of base('type')) {
    const g = vehicleGroupOf(l);
    if (g) counts.type[g] = (counts.type[g] ?? 0) + 1;
  }
  for (const l of base('features')) {
    for (const k of listingFeatureKeys(l)) counts.feature[k] = (counts.feature[k] ?? 0) + 1;
  }
  for (const l of base('color')) {
    const c = colorOf(l);
    if (c) counts.color[c] = (counts.color[c] ?? 0) + 1;
  }
  for (const l of base('transmission')) {
    const t = transmissionOf(l);
    if (t) counts.transmission[t] = (counts.transmission[t] ?? 0) + 1;
  }
  for (const l of base('fuel')) {
    const t = fuelOf(l);
    if (t) counts.fuel[t] = (counts.fuel[t] ?? 0) + 1;
  }
  for (const l of base('km')) {
    const km = includedKm(l);
    if (km === Infinity) counts.km.unlimited = (counts.km.unlimited ?? 0) + 1;
    if (km != null) {
      for (const step of [100, 200, 300]) if (km >= step) counts.km[String(step)] = (counts.km[String(step)] ?? 0) + 1;
    }
  }
  counts.instant = base('instant').filter((l) => l.instantBooking).length;
  counts.delivery = base('delivery').filter(offersDelivery).length;
  return counts;
}
