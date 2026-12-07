/** One address line for trip pages (port of the app's utils/formatAddress.js). */

function tryParseJson(value: unknown): unknown {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  if (!t || (t[0] !== '{' && t[0] !== '"' && t[0] !== '[')) return null;
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
}

function normalizeAddressValue(raw: unknown): unknown {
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

function partsFromObject(obj: Record<string, any>): unknown[] {
  const line1 = obj.line1 || obj.address || obj.street || obj.streetAddress || [obj.houseNumber, obj.road].filter(Boolean).join(' ');
  return [line1, obj.line2, obj.city || obj.locality, obj.region || obj.province || obj.state, obj.postalCode || obj.postal || obj.zip, obj.country];
}

/** "123 Main Street, Winnipeg, MB" from an object, a JSON string or loose parts. */
export function formatAddressLine(raw: unknown): string {
  const normalized = Array.isArray(raw) ? raw : normalizeAddressValue(raw);
  const list: unknown[] = Array.isArray(normalized)
    ? normalized
    : normalized && typeof normalized === 'object'
      ? partsFromObject(normalized as Record<string, any>)
      : [normalized];
  return list
    .flatMap((part) => {
      const n = normalizeAddressValue(part);
      return n && typeof n === 'object' && !Array.isArray(n) ? partsFromObject(n as Record<string, any>) : [n];
    })
    .map((part) => String(part ?? '').trim())
    .flatMap((part) => part.split(',').map((p) => p.trim()))
    .filter((part) => part && part !== 'null' && part !== 'undefined')
    .filter((part, i, arr) => arr.indexOf(part) === i)
    .join(', ')
    .replace(/,\s*(ca|canada|us|usa|united states(?: of america)?)$/i, '');
}

export function directionsHref(address: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}
