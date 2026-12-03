/**
 * Smart pricing. Agency names never leave this module.
 * Until a rate provider is chosen, the lowest rate is the median of comparable
 * Rent Your Ride listings in the same city and vehicle type, within 3 model
 * years, times 1.15. No comparables means the host's own daily price.
 */

export interface RateQuote {
  agencyLowest: number;
  /** Present only when a real provider returned rates. Never invented samples. */
  agencies?: Array<{ label: string; price: number }>;
  weeklyRate?: number | null;
  monthlyRate?: number | null;
}

export interface RateQuery {
  city: string;
  vehicleType: string;
  year: number | null;
  date: string;
}

export interface RateSource {
  quote(input: RateQuery): RateQuote | null | Promise<RateQuote | null>;
}

const FEDERAL: Record<number, string[]> = {
  2026: ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-18', '2026-07-01', '2026-09-07', '2026-09-30', '2026-10-12', '2026-11-11', '2026-12-25', '2026-12-26'],
  2027: ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-24', '2027-07-01', '2027-09-06', '2027-09-30', '2027-10-11', '2027-11-11', '2027-12-25', '2027-12-27'],
};

const PROVINCIAL: Record<string, Record<number, string[]>> = {
  MB: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  ON: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  BC: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  AB: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  SK: { 2026: ['2026-02-16'], 2027: ['2027-02-15'] },
  QC: { 2026: ['2026-06-24'], 2027: ['2027-06-24'] },
};

export function provinceCode(address: string | null | undefined, city?: string | null): string {
  const text = `${address || ''} ${city || ''}`;
  const match = text.match(/\b(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)\b/);
  if (match) return match[1];
  if (/winnipeg|manitoba/i.test(text)) return 'MB';
  return 'MB';
}

export function weekdayIndex(ymd: string): number {
  const [year, month, day] = ymd.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12)).getUTCDay();
}

function addDays(ymd: string, days: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days, 12));
  return date.toISOString().slice(0, 10);
}

export function statutoryDates(year: number, province: string): Set<string> {
  const dates = new Set<string>([...(FEDERAL[year] || [])]);
  for (const extra of PROVINCIAL[province]?.[year] || []) dates.add(extra);
  return dates;
}

function weekendAround(ymd: string, holidays: Set<string>): boolean {
  const day = weekdayIndex(ymd);
  if (day !== 0 && day !== 6) return false;
  const saturday = day === 6 ? ymd : addDays(ymd, -1);
  const friday = addDays(saturday, -1);
  const monday = addDays(saturday, 2);
  return holidays.has(friday) || holidays.has(saturday) || holidays.has(addDays(saturday, 1)) || holidays.has(monday);
}

/** 1.00 weekdays, 1.08 Fri/Sat/Sun, 1.12 on a statutory holiday and the weekend around it. */
export function demandFactor(ymd: string, province: string): number {
  const year = Number(ymd.slice(0, 4));
  const holidays = new Set<string>([
    ...statutoryDates(year, province),
    ...statutoryDates(year - 1, province),
    ...statutoryDates(year + 1, province),
  ]);
  if (holidays.has(ymd) || weekendAround(ymd, holidays)) return 1.12;
  const day = weekdayIndex(ymd);
  if (day === 0 || day === 5 || day === 6) return 1.08;
  return 1;
}

export function median(values: number[]): number | null {
  const nums = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

/** Median of comparable daily prices, times 1.15. Empty means no rate. */
export function comparableAgencyLowest(prices: number[]): number | null {
  const mid = median(prices);
  return mid == null ? null : mid * 1.15;
}

export function clampDailyPrice(input: {
  rateBase: number;
  /** Zero when the base is the host's own price. */
  belowPct: number;
  demand: number;
  minDaily: number;
  maxDaily: number;
}): number {
  const raw = input.rateBase * (1 - input.belowPct / 100) * input.demand;
  const clamped = Math.min(input.maxDaily, Math.max(input.minDaily, raw));
  return Math.round(clamped);
}

export const NO_NEARBY_PRICES =
  "We don't have enough nearby prices yet. Smart pricing starts from your price and adjusts for weekends and holidays.";

export function comparableSpread(prices: number[]): { low: number; median: number; high: number } | null {
  const mid = median(prices);
  const nums = prices.filter((value) => Number.isFinite(value) && value > 0);
  if (mid == null || !nums.length) return null;
  return { low: Math.round(Math.min(...nums)), median: Math.round(mid), high: Math.round(Math.max(...nums)) };
}

function rangeAround(base: number) {
  return { rangeLow: Math.round(base * 0.75), rangeHigh: Math.round(base * 1.5) };
}

/** Comparables, a provider quote, or the host's own price. No invented agency rates. */
export function suggestionFromPrices(prices: number[], hostPrice: number, quote?: RateQuote | null) {
  const host = hostPrice > 0 ? hostPrice : 40;
  if (quote?.agencies?.length) {
    const rateBase = Math.round(quote.agencyLowest);
    const spread = comparableSpread(prices);
    return {
      basis: 'provider' as const,
      applyBelow: true,
      rateBase,
      suggestedDaily: rateBase,
      ...rangeAround(rateBase),
      agencyLowest: rateBase,
      bars: quote.agencies.map((bar) => ({ label: bar.label, price: Math.round(bar.price) })),
      barTitle: null as string | null,
      rydComparable: spread
        ? { low: spread.low, high: spread.high }
        : { low: Math.round(host), high: Math.round(host) },
      message: null as string | null,
      providerWeekly: quote.weeklyRate ?? null,
      providerMonthly: quote.monthlyRate ?? null,
    };
  }
  const spread = comparableSpread(prices);
  if (!spread) {
    const suggestedDaily = Math.round(host);
    return {
      basis: 'host' as const,
      applyBelow: false,
      rateBase: suggestedDaily,
      suggestedDaily,
      ...rangeAround(suggestedDaily),
      agencyLowest: null as number | null,
      bars: null as Array<{ label: string; price: number }> | null,
      barTitle: null as string | null,
      rydComparable: { low: suggestedDaily, high: suggestedDaily },
      message: NO_NEARBY_PRICES,
      providerWeekly: null as number | null,
      providerMonthly: null as number | null,
    };
  }
  const rateBase = Math.round(spread.median * 1.15);
  return {
    basis: 'comparables' as const,
    applyBelow: true,
    rateBase,
    suggestedDaily: rateBase,
    ...rangeAround(rateBase),
    agencyLowest: rateBase,
    bars: [
      { label: 'Low', price: spread.low },
      { label: 'Median', price: spread.median },
      { label: 'High', price: spread.high },
      // The % below is measured from this estimate (median × 1.15).
      { label: 'Rental counter (est.)', price: rateBase },
    ],
    barTitle: 'Similar rides near you',
    rydComparable: { low: spread.low, high: spread.high },
    message: null as string | null,
    providerWeekly: null as number | null,
    providerMonthly: null as number | null,
  };
}

function hostFloor(host: number | null | undefined, floor: number, belowPct?: number): number {
  const value = Number(host);
  if (!Number.isFinite(value) || value <= floor) return floor;
  if (belowPct != null && value === belowPct) return floor;
  return Math.round(value);
}

function providerDiscount(
  providerRate: number | null | undefined,
  undiscounted: number | null | undefined,
  belowPct: number | undefined,
  host: number | null | undefined,
  floor: number,
): number {
  if (providerRate && providerRate > 0 && undiscounted && undiscounted > 0 && belowPct != null) {
    const target = providerRate * (1 - belowPct / 100);
    const pct = Math.round(100 * (1 - target / undiscounted));
    return Math.max(0, Math.min(90, pct), hostFloor(host, 0, belowPct));
  }
  return hostFloor(host, floor, belowPct);
}

/**
 * Until a provider sends weekly and monthly rates: 10% weekly and 25% monthly,
 * or the host's own discount when it is higher and was not copied from belowPct.
 */
export function discountsFor(input: {
  hostWeekly?: number | null;
  hostMonthly?: number | null;
  belowPct?: number;
  providerWeekly?: number | null;
  providerMonthly?: number | null;
  undiscountedWeekly?: number | null;
  undiscountedMonthly?: number | null;
} = {}): { weekly: number; monthly: number } {
  return {
    weekly: providerDiscount(input.providerWeekly, input.undiscountedWeekly, input.belowPct, input.hostWeekly, 10),
    monthly: providerDiscount(input.providerMonthly, input.undiscountedMonthly, input.belowPct, input.hostMonthly, 25),
  };
}

export function nextDates(startYmd: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(startYmd, index));
}

export function dailyPriceMap(input: {
  dates: string[];
  rateBase: number;
  applyBelow: boolean;
  belowPct: number;
  minDaily: number;
  maxDaily: number;
  province: string;
}): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const date of input.dates) {
    prices[date] = clampDailyPrice({
      rateBase: input.rateBase,
      belowPct: input.applyBelow ? input.belowPct : 0,
      demand: demandFactor(date, input.province),
      minDaily: input.minDaily,
      maxDaily: input.maxDaily,
    });
  }
  return prices;
}

/** Sum of billed days. Smart pricing off, or no stored days, is price × days. */
export function stayBase(input: {
  smart: boolean;
  pricePerDay: number;
  days: number;
  dayPrices?: Array<number | null | undefined> | null;
}): number {
  if (!input.smart || !input.dayPrices?.length) return input.pricePerDay * input.days;
  let sum = 0;
  for (let index = 0; index < input.days; index += 1) {
    const price = input.dayPrices[index];
    sum += price == null || !Number.isFinite(price) ? input.pricePerDay : price;
  }
  return sum;
}

export class ComparableRateSource implements RateSource {
  constructor(private readonly prices: number[]) {}

  quote(): RateQuote | null {
    const agencyLowest = comparableAgencyLowest(this.prices);
    return agencyLowest == null ? null : { agencyLowest };
  }
}
