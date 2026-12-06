import type { ListingSummary } from '../api/listings';

/** Makes that are really acronyms and stay upper case. */
const KEEP_UPPER = new Set(['GMC', 'BMW', 'BYD', 'MG', 'RAM', 'AMC', 'FCA', 'VW', 'CV', 'SUV', 'XL', 'LT', 'LX', 'EX', 'SE', 'SL', 'SV', 'GT']);

function tidyWord(word: string): string {
  if (!word) return word;
  const bare = word.replace(/[()]/g, '');
  // Mixed case ("Grand", "F-150", "iPace") is already how the host meant it.
  if (bare !== bare.toUpperCase()) return word;
  if (/\d/.test(bare)) return word;
  if (bare.length <= 2 || KEEP_UPPER.has(bare)) return word;
  const lower = word.toLowerCase();
  const first = lower.search(/[a-z]/);
  return first < 0 ? word : lower.slice(0, first) + lower.charAt(first).toUpperCase() + lower.slice(first + 1);
}

/** "2015 DODGE Grand Caravan" -> "2015 Dodge Grand Caravan". */
export function tidyName(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map((w) => {
      return w
        .split('-')
        .map(tidyWord)
        .join('-');
    })
    .join(' ');
}

/**
 * Ride name for cards: "year make model" with normal capitalisation. Falls back to the listing
 * title (tidied) when the vehicle details are missing, e.g. "Section 3 QA Ride".
 */
export function rideName(listing: Pick<ListingSummary, 'title' | 'vehicleData'>): string {
  const vd = listing.vehicleData ?? {};
  const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
  const year = str(vd.year);
  const make = str(vd.make);
  const model = str(vd.model);
  if (make && model) return tidyName([year, make, model].filter(Boolean).join(' '));
  return tidyName(listing.title || 'Ride');
}
