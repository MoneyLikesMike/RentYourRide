/**
 * One address line. Empty street, city or country parts are left out,
 * so a missing street does not leave a leading comma.
 * A string that was already saved as ", Winnipeg, Canada" is cleaned the same way.
 */
export function formatAddressLine(...parts) {
  const raw = parts.length === 1 ? parts[0] : parts;
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object'
      ? [raw.address || raw.street, raw.city, raw.region || raw.province, raw.postalCode, raw.country]
      : [raw];
  return list
    .flatMap((part) => String(part ?? '').split(','))
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ');
}
