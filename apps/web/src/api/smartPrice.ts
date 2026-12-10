import { apiFetch } from './http';

export type SmartPriceSuggest = {
  suggestedDaily?: number;
  rateBase?: number;
  rangeLow?: number;
  rangeHigh?: number;
  agencyLowest?: number;
  basis?: string;
  applyBelow?: boolean;
  message?: string | null;
  rydComparable?: { low?: number; high?: number } | null;
  bars?: Array<{ label?: string; price?: number }>;
  barTitle?: string | null;
};

/** Public — same endpoint HostPriceScreen uses (`auth: false`). */
export async function suggestSmartPrice(opts: {
  city?: string;
  vehicleType?: string;
  year?: number | string | null;
  /** Seed / host price. App default before a VIN is known is 59. */
  price?: number | string | null;
}): Promise<SmartPriceSuggest> {
  const qs = new URLSearchParams();
  if (opts.city) qs.set('city', opts.city);
  if (opts.vehicleType) qs.set('vehicleType', opts.vehicleType);
  if (opts.year != null && opts.year !== '') qs.set('year', String(opts.year));
  if (opts.price != null && opts.price !== '') qs.set('price', String(opts.price));
  return apiFetch<SmartPriceSuggest>(`v1/listings/smart-price/suggest?${qs.toString()}`, {
    method: 'GET',
    auth: false,
  });
}
