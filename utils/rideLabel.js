function titleWord(word) {
  if (/^\d+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

/** Host-entered titles win. A blank title or "My vehicle" uses the title-cased year, make and model. */
export function rideLabel(listing) {
  const title = String(listing?.title || '').trim();
  if (title && !/^my vehicle$/i.test(title)) return title;
  const vehicle = listing?.vehicleData && typeof listing.vehicleData === 'object' ? listing.vehicleData : {};
  const parts = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).map(String);
  if (!parts.length) return 'Your ride';
  return parts.join(' ').split(/\s+/).map(titleWord).join(' ');
}
