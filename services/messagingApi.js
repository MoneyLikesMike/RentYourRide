import { apiFetch } from './apiClient';

export async function listConversations({ archived, filter } = {}) {
  const qs = new URLSearchParams();
  if (archived) qs.set('archived', 'true');
  if (filter && filter !== 'all') qs.set('filter', filter);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(`/v1/conversations${suffix}`, { method: 'GET' });
}

export async function unreadCount() {
  return apiFetch('/v1/conversations/unread-count', { method: 'GET' });
}

export async function getConversation(id) {
  return apiFetch(`/v1/conversations/${encodeURIComponent(id)}`, { method: 'GET' });
}

export async function findOrCreateForBooking(bookingId) {
  return apiFetch(`/v1/conversations/booking/${encodeURIComponent(bookingId)}`, {
    method: 'POST',
    json: {},
  });
}

export async function listMessages(conversationId, { before, take } = {}) {
  const qs = new URLSearchParams();
  if (before) qs.set('before', String(before));
  if (take) qs.set('take', String(take));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/messages${suffix}`,
    { method: 'GET' },
  );
}

export async function sendMessage(conversationId, text) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/messages`,
    { method: 'POST', json: { text } },
  );
}

export async function sendLocationMessage(conversationId, body) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/messages/location`,
    { method: 'POST', json: body },
  );
}

/** Post-accept photo. Server rejects while trip is still pending_host. */
export async function sendPhotoMessage(conversationId, file) {
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name || `chat-${Date.now()}.jpg`,
    type: file.type || 'image/jpeg',
  });
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/messages/photo`,
    { method: 'POST', formData: form },
  );
}

export async function markConversationRead(conversationId) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/read`,
    { method: 'POST', json: {} },
  );
}

export async function setConversationArchived(conversationId, archived) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/archive`,
    { method: 'POST', json: { archived } },
  );
}

export async function setConversationMuted(conversationId, muted) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/mute`,
    { method: 'POST', json: { muted } },
  );
}

export async function reportConversation(conversationId, message) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/report`,
    { method: 'POST', json: { message } },
  );
}

export async function blockConversationCounterpart(conversationId) {
  return apiFetch(
    `/v1/conversations/${encodeURIComponent(conversationId)}/block`,
    { method: 'POST', json: {} },
  );
}

export async function searchMessages({ q, type = 'everything', take } = {}) {
  const qs = new URLSearchParams();
  if (q) qs.set('q', q);
  if (type) qs.set('type', type);
  if (take) qs.set('take', String(take));
  return apiFetch(`/v1/messaging/search?${qs.toString()}`, { method: 'GET' });
}

export async function getHostMessagingSettings() {
  return apiFetch('/v1/messaging/host-settings', { method: 'GET' });
}

export async function putHostMessagingSettings(autoMessages) {
  return apiFetch('/v1/messaging/host-settings', {
    method: 'PUT',
    json: { autoMessages },
  });
}

export async function createSavedReply(body) {
  return apiFetch('/v1/messaging/host-settings/saved-replies', {
    method: 'POST',
    json: body,
  });
}

export async function updateSavedReply(id, body) {
  return apiFetch(`/v1/messaging/host-settings/saved-replies/${encodeURIComponent(id)}`, {
    method: 'PUT',
    json: body,
  });
}

export async function deleteSavedReply(id) {
  return apiFetch(`/v1/messaging/host-settings/saved-replies/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}