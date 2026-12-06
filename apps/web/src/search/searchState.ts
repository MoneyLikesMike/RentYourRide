/**
 * Everything a guest can change on the search page lives in the URL query,
 * so a result list can be shared and the back button restores it.
 */

export type SortKey = 'best' | 'price-asc' | 'price-desc' | 'closest' | 'trips-asc';
export type DistanceKey = '50' | '100' | '250' | '500' | '1000' | 'prov' | 'national';
export type KmKey = '100' | '200' | '300' | 'unlimited';

export const DEFAULT_DISTANCE: DistanceKey = '100';

export const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'best', label: 'Best match' },
  { value: 'price-asc', label: 'Lowest price' },
  { value: 'price-desc', label: 'Highest price' },
  { value: 'closest', label: 'Closest' },
];

export const DISTANCE_OPTIONS: Array<{ value: DistanceKey; label: string }> = [
  { value: '50', label: '50 km' },
  { value: '100', label: '100 km' },
  { value: '250', label: '250 km' },
  { value: '500', label: '500 km' },
  { value: '1000', label: '1,000 km' },
  { value: 'prov', label: 'My province' },
  { value: 'national', label: 'All of Canada' },
];

export const KM_OPTIONS: Array<{ value: KmKey; label: string }> = [
  { value: '100', label: '100+ km' },
  { value: '200', label: '200+ km' },
  { value: '300', label: '300+ km' },
  { value: 'unlimited', label: 'Unlimited' },
];

export type SearchFilters = {
  sort: SortKey;
  distance: DistanceKey;
  priceMin: number | null;
  priceMax: number | null;
  instant: boolean;
  delivery: boolean;
  types: string[];
  features: string[];
  make: string;
  model: string;
  yearFrom: string;
  yearTo: string;
  color: string;
  transmission: string;
  fuel: string;
  km: KmKey | '';
};

export type SearchPlace = {
  /** What the guest sees in the Where field. */
  label: string;
  city: string;
  region: string;
  latitude: number | null;
  longitude: number | null;
};

export type SearchState = {
  place: SearchPlace;
  /** Epoch ms; both set or both null. */
  start: number | null;
  end: number | null;
  filters: SearchFilters;
};

export const EMPTY_FILTERS: SearchFilters = {
  sort: 'best',
  distance: DEFAULT_DISTANCE,
  priceMin: null,
  priceMax: null,
  instant: false,
  delivery: false,
  types: [],
  features: [],
  make: '',
  model: '',
  yearFrom: '',
  yearTo: '',
  color: '',
  transmission: '',
  fuel: '',
  km: '',
};

const SORT_ALIASES: Record<string, SortKey> = {
  best: 'best',
  default: 'best',
  'price-asc': 'price-asc',
  'price-desc': 'price-desc',
  closest: 'closest',
  distance: 'closest',
  'trips-asc': 'trips-asc',
};

const DISTANCES: DistanceKey[] = ['50', '100', '250', '500', '1000', 'prov', 'national'];

function list(raw: string | null): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function num(raw: string | null): number | null {
  if (raw == null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function parseSearchParams(search: string): SearchState {
  const p = new URLSearchParams(search);
  const city = p.get('city')?.trim() ?? '';
  const q = p.get('q')?.trim() ?? '';
  const start = num(p.get('start'));
  const end = num(p.get('end'));
  const hasDates = start != null && end != null && end > start;

  const sort = SORT_ALIASES[p.get('sort') ?? ''] ?? 'best';
  const dist = p.get('dist') as DistanceKey | null;
  const km = p.get('km');

  return {
    place: {
      label: q || city,
      city,
      region: p.get('region')?.trim() ?? '',
      latitude: num(p.get('latitude')),
      longitude: num(p.get('longitude')),
    },
    start: hasDates ? start : null,
    end: hasDates ? end : null,
    filters: {
      sort,
      distance: dist && DISTANCES.includes(dist) ? dist : DEFAULT_DISTANCE,
      priceMin: num(p.get('min')),
      priceMax: num(p.get('max')),
      instant: p.get('instant') === '1',
      delivery: p.get('delivery') === '1',
      types: list(p.get('type')),
      features: list(p.get('feat')),
      make: p.get('make')?.trim() ?? '',
      model: p.get('model')?.trim() ?? '',
      yearFrom: p.get('yf')?.trim() ?? '',
      yearTo: p.get('yt')?.trim() ?? '',
      color: p.get('color')?.trim() ?? '',
      transmission: p.get('trans')?.trim() ?? '',
      fuel: p.get('fuel')?.trim() ?? '',
      km: km === '100' || km === '200' || km === '300' || km === 'unlimited' ? km : '',
    },
  };
}

export function buildSearchParams(state: SearchState): string {
  const p = new URLSearchParams();
  const { place, filters: f } = state;
  if (place.city) p.set('city', place.city);
  if (place.label && place.label !== place.city) p.set('q', place.label);
  if (place.region) p.set('region', place.region);
  if (place.latitude != null) p.set('latitude', String(place.latitude));
  if (place.longitude != null) p.set('longitude', String(place.longitude));
  if (state.start != null && state.end != null) {
    p.set('start', String(state.start));
    p.set('end', String(state.end));
  }
  if (f.sort !== 'best') p.set('sort', f.sort);
  if (f.distance !== DEFAULT_DISTANCE) p.set('dist', f.distance);
  if (f.priceMin != null) p.set('min', String(f.priceMin));
  if (f.priceMax != null) p.set('max', String(f.priceMax));
  if (f.instant) p.set('instant', '1');
  if (f.delivery) p.set('delivery', '1');
  if (f.types.length) p.set('type', f.types.join(','));
  if (f.features.length) p.set('feat', f.features.join(','));
  if (f.make) p.set('make', f.make);
  if (f.model) p.set('model', f.model);
  if (f.yearFrom) p.set('yf', f.yearFrom);
  if (f.yearTo) p.set('yt', f.yearTo);
  if (f.color) p.set('color', f.color);
  if (f.transmission) p.set('trans', f.transmission);
  if (f.fuel) p.set('fuel', f.fuel);
  if (f.km) p.set('km', f.km);
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** How many filter groups are active (the badge on the Filters button). Sort and the default distance don't count as filters unless changed. */
export function countActiveFilters(f: SearchFilters): number {
  return [
    f.sort !== 'best',
    f.distance !== DEFAULT_DISTANCE,
    f.priceMin != null || f.priceMax != null,
    f.instant,
    f.delivery,
    f.types.length > 0,
    f.features.length > 0,
    Boolean(f.make),
    Boolean(f.model),
    Boolean(f.yearFrom || f.yearTo),
    Boolean(f.color),
    Boolean(f.transmission),
    Boolean(f.fuel),
    Boolean(f.km),
  ].filter(Boolean).length;
}
