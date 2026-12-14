import { apiFetch } from './apiClient';

export async function listBookings(role, status) {
  const qs = new URLSearchParams({ role });
  if (status) qs.set('status', status);
  return apiFetch(`/v1/bookings?${qs.toString()}`, { method: 'GET' });
}

export async function getBooking(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}`, { method: 'GET' });
}

export async function quoteBooking(body) {
  return apiFetch(`/v1/bookings/quote`, { method: 'POST', json: body });
}

export async function createBooking(body, idempotencyKey) {
  const headers = {};
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  return apiFetch(`/v1/bookings`, {
    method: 'POST',
    json: body,
    headers,
  });
}

/** Checkout: would these dates extend a trip the guest still has? Read-only. */
export async function previewAutoExtend(body) {
  return apiFetch(`/v1/bookings/auto-extend/preview`, { method: 'POST', json: body });
}

export async function cancelBookingPreview(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/cancel-preview`, {
    method: 'GET',
  });
}

export async function cancelBooking(id, cancelReason) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    json: cancelReason ? { cancelReason } : {},
  });
}

export async function acceptBooking(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
    json: {},
  });
}

export async function markGuestNoShow(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/no-show`, {
    method: 'POST',
    json: {},
  });
}

export async function declineBooking(id, reason) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/decline`, {
    method: 'POST',
    json: reason ? { reason } : {},
  });
}

export async function devFinishBooking(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/dev-finish`, {
    method: 'POST',
    json: {},
  });
}

export async function checkinStart(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/checkin/start`, {
    method: 'POST',
    json: {},
  });
}

export async function tripStart(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/trip/start`, {
    method: 'POST',
    json: {},
  });
}

export async function checkoutStart(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/checkout/start`, {
    method: 'POST',
    json: {},
  });
}

export async function completeBooking(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    json: {},
  });
}

export async function patchBookingLifecycle(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/lifecycle`, {
    method: 'POST',
    json: body || {},
  });
}

export async function signAgreement(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/agreement/sign`, {
    method: 'POST',
    json: body,
  });
}

export async function saveReadings(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/readings`, {
    method: 'POST',
    json: body,
  });
}

async function localUploadUri(uri) {
  if (typeof uri !== 'string' || !uri) {
    throw new Error('The photo did not save. Take it again.');
  }
  if (!/^https?:/i.test(uri)) return uri;
  // Metro serves the simulator's example frames over http. The native
  // uploader only sends bytes for a local file, so cache one first.
  const { downloadAsync } = require('expo-asset/build/ExpoAsset');
  const local = await downloadAsync(uri, null, 'jpg');
  if (!local) throw new Error('The photo did not save. Take it again.');
  return local;
}

export async function uploadConditionPhoto(id, file) {
  const uri = await localUploadUri(file.uri);
  const form = new FormData();
  form.append('file', {
    uri,
    name: file.name || 'photo.jpg',
    type: file.type || 'image/jpeg',
  });
  const saved = await apiFetch(`/v1/bookings/${encodeURIComponent(id)}/condition-photos/file`, {
    method: 'POST',
    formData: form,
  });
  if (!saved?.uri || typeof saved.uri !== 'string') {
    throw new Error('The photo did not save. Take it again.');
  }
  const check = await fetch(saved.uri);
  const body = await check.arrayBuffer();
  if (!check.ok || body.byteLength < 32) {
    throw new Error('The photo did not save. Take it again.');
  }
  return saved;
}

export async function addConditionPhotos(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/condition-photos`, {
    method: 'POST',
    json: body,
  });
}

export async function previewAfterTripCharges(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/after-trip-charges/preview`);
}

export async function submitAfterTripCharges(id, items) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/after-trip-charges`, {
    method: 'POST',
    json: { items },
  });
}

export async function requestAfterTripHelp(id) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/after-trip-charges/help`, { method: 'POST' });
}

export async function reportBreakdown(id, caseId) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/breakdown-hold`, {
    method: 'POST',
    json: caseId ? { caseId } : {},
  });
}

export async function submitReport(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/reports`, {
    method: 'POST',
    json: body,
  });
}

export async function submitReview(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/reviews`, {
    method: 'POST',
    json: body,
  });
}

export async function quoteExtension(id, newEndMs) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/extension/quote`, {
    method: 'POST',
    json: { newEndMs },
  });
}

export async function requestExtension(id, body) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/extension`, {
    method: 'POST',
    json: body,
  });
}

export async function respondExtension(id, approved) {
  return apiFetch(`/v1/bookings/${encodeURIComponent(id)}/extension/respond`, {
    method: 'POST',
    json: { approved },
  });
}
