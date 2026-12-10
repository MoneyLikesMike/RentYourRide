/** Makes / trim codes that stay upper case (same rule as web `tidyName`). */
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

/** "2015 DODGE Grand Caravan" / "SANTA FE XL" → keep XL, tidy make. */
export function tidyDisplayName(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .map(tidyHyphenated)
    .join(' ');
}

function ymmFromVehicle(vehicleData: unknown): string {
  const vehicle =
    vehicleData && typeof vehicleData === 'object'
      ? (vehicleData as Record<string, unknown>)
      : {};
  return [vehicle.year, vehicle.make, vehicle.model]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
}

/** Host-typed titles stay as written. VIN year/make/model titles get tidy casing. */
export function listingDisplayTitle(
  title: string | null | undefined,
  vehicleData: unknown,
): string {
  const raw = String(title || '').trim();
  const ymm = ymmFromVehicle(vehicleData);
  if (raw && !/^my vehicle$/i.test(raw)) {
    if (ymm && raw.toLowerCase() === ymm.toLowerCase()) {
      return tidyDisplayName(ymm);
    }
    return raw;
  }
  if (!ymm) return 'Your ride';
  return tidyDisplayName(ymm);
}
