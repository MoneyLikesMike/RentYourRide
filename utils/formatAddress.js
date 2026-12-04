/**
 * One address line for trip screens, auto-messages, notifications and inbox.
 * Accepts an object, a JSON string, a double-encoded JSON string, or loose parts.
 * Empty street / city / region / country parts are left out.
 */

function tryParseJson(value) {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  if (!t || (t[0] !== '{' && t[0] !== '"' && t[0] !== '[')) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

/** Unwrap object / JSON / double-encoded JSON into a plain address-shaped value. */
export function normalizeAddressValue(raw) {
  let cur = raw;
  for (let i = 0; i < 3; i += 1) {
    if (cur == null) return null;
    if (typeof cur === 'object' && !Array.isArray(cur)) return cur;
    if (typeof cur !== 'string') return cur;
    const parsed = tryParseJson(cur);
    if (parsed == null) return cur;
    cur = parsed;
  }
  return cur;
}

function partsFromObject(obj) {
  if (!obj || typeof obj !== 'object') return [];
  const line1 =
    obj.line1 ||
    obj.address ||
    obj.street ||
    obj.streetAddress ||
    [obj.houseNumber, obj.road].filter(Boolean).join(' ');
  return [
    line1,
    obj.line2,
    obj.city || obj.locality,
    obj.region || obj.province || obj.state,
    obj.postalCode || obj.postal || obj.zip,
    obj.country,
  ];
}

/**
 * Format any stored pickup/return address into "123 Main Street, Winnipeg, MB".
 * Extra args are treated as loose parts (street, city, …).
 */
export function formatAddressLine(...parts) {
  const raw = parts.length === 1 ? parts[0] : parts;
  const normalized = Array.isArray(raw)
    ? raw
    : normalizeAddressValue(raw);

  const list = Array.isArray(normalized)
    ? normalized
    : normalized && typeof normalized === 'object'
      ? partsFromObject(normalized)
      : [normalized];

  return list
    .flatMap((part) => {
      const n = normalizeAddressValue(part);
      if (n && typeof n === 'object' && !Array.isArray(n)) {
        return partsFromObject(n);
      }
      return [n];
    })
    .map((part) => String(part ?? '').trim())
    .flatMap((part) => part.split(',').map((p) => p.trim()))
    .filter((part) => part && part !== 'null' && part !== 'undefined')
    .filter((part, i, arr) => arr.indexOf(part) === i)
    .join(', ');
}
