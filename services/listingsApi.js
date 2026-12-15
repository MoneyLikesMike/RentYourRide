import { apiFetch } from './apiClient';

export async function searchListings(params = {}) {
  const qs = new URLSearchParams();
  if (params.q) qs.set('q', params.q);
  if (params.city) qs.set('city', params.city);
  if (typeof params.latitude === 'number' && Number.isFinite(params.latitude)) {
    qs.set('latitude', String(params.latitude));
  }
  if (typeof params.longitude === 'number' && Number.isFinite(params.longitude)) {
    qs.set('longitude', String(params.longitude));
  }
  if (typeof params.radiusKm === 'number' && Number.isFinite(params.radiusKm)) {
    qs.set('radiusKm', String(params.radiusKm));
  }
  if (params.start != null && params.start !== '') qs.set('start', String(params.start));
  if (params.end != null && params.end !== '') qs.set('end', String(params.end));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  // auth true so a logged-in guest's own trip skips the turnover buffer in search
  return apiFetch(`/v1/listings/search${suffix}`, { method: 'GET', auth: true });
}

export async function suggestSmartPrice({ city, vehicleType, year, price } = {}) {
  const qs = new URLSearchParams();
  if (city) qs.set('city', city);
  if (vehicleType) qs.set('vehicleType', vehicleType);
  if (year) qs.set('year', String(year));
  if (price) qs.set('price', String(price));
  return apiFetch(`/v1/listings/smart-price/suggest?${qs.toString()}`, { method: 'GET', auth: false });
}

export async function getListing(id) {
  return apiFetch(`/v1/listings/${encodeURIComponent(id)}`, { method: 'GET', auth: false });
}

export async function getListingBlockedRanges(id) {
  return apiFetch(`/v1/listings/${encodeURIComponent(id)}/blocked-ranges`, {
    method: 'GET',
    auth: false,
  });
}

export async function vinStatus(vin) {
  return apiFetch(`/v1/listings/vin/${encodeURIComponent(vin)}/status`, {
    method: 'GET',
    auth: false,
  });
}

/** Decode VIN via bedev (NHTSA vPIC) and check duplicate in one call. */
export async function decodeVin(vin) {
  return apiFetch(`/v1/listings/vin/${encodeURIComponent(vin)}/decode`, {
    method: 'GET',
    auth: false,
  });
}

export async function hostListListings() {
  return apiFetch(`/v1/host/listings`, { method: 'GET' });
}

export async function hostCreateListing(body) {
  return apiFetch(`/v1/host/listings`, { method: 'POST', json: body });
}

export async function hostPatchListing(id, body) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: body,
  });
}

export async function hostPublishListing(id) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/publish`, {
    method: 'POST',
    json: {},
  });
}

export async function hostUnpublishListing(id) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/unpublish`, {
    method: 'POST',
    json: {},
  });
}

export async function hostPreviewListing(id) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/preview`, { method: 'GET' });
}

export async function hostDeleteListing(id) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** @param {{ uri: string, name?: string, type?: string, mediaType?: string }} file */
export async function hostUploadListingPhoto(id, file) {
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name || 'photo.jpg',
    type: file.type || 'image/jpeg',
  });
  if (file.mediaType) form.append('mediaType', file.mediaType);
  if (file.slot) form.append('slot', file.slot);
  if (file.order != null) form.append('order', String(file.order));
  if (file.durationSec != null) form.append('durationSec', String(file.durationSec));
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/photos`, {
    method: 'POST',
    formData: form,
  });
}

export async function getHostListingAvailability(id) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/availability`, {
    method: 'GET',
  });
}

export async function hostCalendar(id, month) {
  const qs = new URLSearchParams({ month });
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/calendar?${qs}`, { method: 'GET' });
}

export async function hostBlockedDays(id, body) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/blocked-days`, {
    method: 'PUT',
    json: body,
  });
}

export async function hostListingAvailability(id, availability) {
  return apiFetch(`/v1/host/listings/${encodeURIComponent(id)}/availability`, {
    method: 'PATCH',
    json: { availability },
  });
}
