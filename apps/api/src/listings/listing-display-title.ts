function titleWord(word: string) {
  if (/^\d+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function ymmFromVehicle(vehicleData: unknown): string {
  const vehicle = vehicleData && typeof vehicleData === 'object'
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
      return ymm.split(/\s+/).map(titleWord).join(' ');
    }
    return raw;
  }
  if (!ymm) return 'Your ride';
  return ymm.split(/\s+/).map(titleWord).join(' ');
}
