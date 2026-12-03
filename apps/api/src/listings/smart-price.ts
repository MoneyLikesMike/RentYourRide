/**
 * Smart pricing. Agency names never leave this module.
 * Until a rate provider is chosen, the lowest rate is the median of comparable
 * Rent Your Ride listings in the same city and vehicle type, within 3 model
 * years, times 1.15. No comparables means the host's own daily price.
 */

export interface RateQuote {
  agencyLowest: number;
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
  agencyLowest: number;
  belowPct: number;
  demand: number;
  minDaily: number;
  maxDaily: number;
}): number {
  const raw = input.agencyLowest * (1 - input.belowPct / 100) * input.demand;
  const clamped = Math.min(input.maxDaily, Math.max(input.minDaily, raw));
  return Math.round(clamped);
}

export function suggestionFromPrices(prices: number[], hostPrice: number) {
  const comparable = prices.filter((price) => Number.isFinite(price) && price > 0);
  const agency = comparableAgencyLowest(comparable);
  const agencyLowest = agency == null ? hostPrice : agency;
  const suggestedDaily = Math.round(agencyLowest);
  const low = comparable.length ? Math.min(...comparable) : hostPrice;
  const high = comparable.length ? Math.max(...comparable) : hostPrice;
  return {
    suggestedDaily,
    rangeLow: Math.round(suggestedDaily * 0.75),
    rangeHigh: Math.round(suggestedDaily * 1.5),
    agencyLowest: suggestedDaily,
    rydComparable: { low: Math.round(low), high: Math.round(high) },
  };
}

export function discountsFor(belowPct: number): { weekly: number; monthly: number } {
  const pct = belowPct === 5 || belowPct === 15 ? belowPct : 10;
  return { weekly: pct, monthly: pct };
}

export function nextDates(startYmd: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(startYmd, index));
}

export function dailyPriceMap(input: {
  dates: string[];
  agencyLowest: number;
  belowPct: number;
  minDaily: number;
  maxDaily: number;
  province: string;
}): Record<string, number> {
  const prices: Record<string, number> = {};
  for (const date of input.dates) {
    prices[date] = clampDailyPrice({
      agencyLowest: input.agencyLowest,
      belowPct: input.belowPct,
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
