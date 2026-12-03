function titleWord(word: string) {
  if (/^\d+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Host-entered titles win. "My vehicle" and a blank title use the year, make and model. */
export function listingDisplayTitle(
  title: string | null | undefined,
  vehicleData: unknown,
): string {
  const raw = String(title || '').trim();
  if (raw && !/^my vehicle$/i.test(raw)) return raw;
  const vehicle = vehicleData && typeof vehicleData === 'object'
    ? (vehicleData as Record<string, unknown>)
    : {};
  const parts = [vehicle.year, vehicle.make, vehicle.model]
    .map((part) => String(part || '').trim())
    .filter(Boolean);
  if (!parts.length) return 'Your ride';
  return parts.join(' ').split(/\s+/).map(titleWord).join(' ');
}
