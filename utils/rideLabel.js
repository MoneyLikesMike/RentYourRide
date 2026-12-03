function titleWord(word) {
  if (/^\d+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Title-cased year, make and model. Falls back to the listing title, never a placeholder. */
export function rideLabel(listing) {
  const vehicle = listing?.vehicleData && typeof listing.vehicleData === 'object' ? listing.vehicleData : {};
  const parts = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).map(String);
  const raw = parts.length ? parts.join(' ') : listing?.title;
  if (!raw || /^my vehicle$/i.test(String(raw).trim())) return 'Your ride';
  return String(raw).trim().split(/\s+/).map(titleWord).join(' ');
}
