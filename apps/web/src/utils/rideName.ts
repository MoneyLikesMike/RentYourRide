import type { ListingSummary } from '../api/listings';

/** Makes that are really acronyms and stay upper case. */
const KEEP_UPPER = new Set([
  'GMC',
  'BMW',
  'BYD',
  'MG',
  'RAM',
  'AMC',
  'FCA',
  'VW',
  'CV',
  'SUV',
  'XL',
  'LT',
  'LX',
  'EX',
  'SE',
  'SL',
  'SV',
  'GT',
  'TLX',
  'MDX',
  'RDX',
  'ILX',
]);

function tidyWord(word: string): string {
  if (!word) return word;
  const bare = word.replace(/[()]/g, '');
  // Mixed case ("Grand", "F-150", "iPace") is already how the host meant it.
  if (bare !== bare.toUpperCase()) return word;
  if (/\d/.test(bare)) return word;
  if (KEEP_UPPER.has(bare)) return word;
  // Short all-caps words (FE → Fe); trim codes in KEEP_UPPER stay upper (XL).
  if (bare.length <= 2) return bare.charAt(0) + bare.slice(1).toLowerCase();
  const lower = word.toLowerCase();
  const first = lower.search(/[a-z]/);
  return first < 0
    ? word
    : lower.slice(0, first) + lower.charAt(first).toUpperCase() + lower.slice(first + 1);
}

/** Hyphen model codes keep letter parts upper: CX-90, F-150 (not Cx-90). */
function tidyHyphenated(word: string): string {
  const parts = word.split('-');
  if (parts.length <= 1) return tidyWord(word);
  const hasDigit = parts.some((p) => /\d/.test(p.replace(/[()]/g, '')));
  return parts
    .map((part) => {
      const bare = part.replace(/[()]/g, '');
      if (hasDigit && /^[A-Z]+$/.test(bare)) return bare;
      return tidyWord(part);
    })
    .join('-');
}

/** "2015 DODGE Grand Caravan" -> "2015 Dodge Grand Caravan". */
export function tidyName(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map(tidyHyphenated)
    .join(' ');
}

function str(v: unknown): string {
  return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
}

/** True when the title is just the VIN year/make/model (any casing), not a host-typed name. */
export function isVinGeneratedTitle(
  title: string,
  vehicleData: ListingSummary['vehicleData'] | Record<string, unknown> | null | undefined,
): boolean {
  const raw = String(title || '').trim().replace(/\s+/g, ' ');
  if (!raw) return false;
  const vd = vehicleData ?? {};
  const parts = [str(vd.year), str(vd.make), str(vd.model)].filter(Boolean);
  if (parts.length < 2) return false;
  return raw.toLowerCase() === parts.join(' ').toLowerCase();
}

/**
 * Host-typed titles stay as written ("Section 3 QA Ride", "Walk hours check").
 * VIN-built titles ("2003 HONDA Accord") get tidy Year Make Model.
 * Empty draft → "New ride".
 */
export function rideName(
  listing: Pick<ListingSummary, 'title' | 'vehicleData'>,
  { emptyLabel = 'New ride' } = {},
): string {
  const raw = String(listing.title || '').trim();
  const vd = listing.vehicleData ?? {};
  const year = str(vd.year);
  const make = str(vd.make);
  const model = str(vd.model);
  const ymm = [year, make, model].filter(Boolean).join(' ');

  if (raw && !/^my vehicle$/i.test(raw) && !/^your ride$/i.test(raw)) {
    if (isVinGeneratedTitle(raw, vd)) return tidyName(ymm || raw);
    return raw;
  }
  if (ymm) return tidyName(ymm);
  return emptyLabel;
}
