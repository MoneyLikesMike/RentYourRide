import { apiFetch } from './apiClient';

export async function getMe() {
  return apiFetch(`/v1/users/me`, { method: 'GET' });
}

export async function patchMe(body) {
  return apiFetch(`/v1/users/me`, { method: 'PATCH', json: body });
}

export async function patchPassword(body) {
  return apiFetch(`/v1/users/me/password`, { method: 'PATCH', json: body });
}

/** First password for Apple/Google-only accounts (no existing hash). */
export async function setPassword(body) {
  return apiFetch(`/v1/users/me/password`, { method: 'POST', json: body });
}

export async function linkGoogle(idToken) {
  return apiFetch(`/v1/users/me/link/google`, {
    method: 'POST',
    json: { idToken },
  });
}

export async function linkApple(identityToken) {
  return apiFetch(`/v1/users/me/link/apple`, {
    method: 'POST',
    json: { identityToken },
  });
}

export async function clearAvatar() {
  return apiFetch(`/v1/users/me/avatar`, { method: 'DELETE' });
}

export async function startEmailChange(email) {
  return apiFetch(`/v1/auth/change-email`, {
    method: 'POST',
    json: { email: String(email || '').trim() },
  });
}

export async function getNotificationSettings() {
  return apiFetch(`/v1/users/me/notification-settings`, { method: 'GET' });
}

export async function patchNotificationSettings(settings) {
  return apiFetch(`/v1/users/me/notification-settings`, {
    method: 'PATCH',
    json: { settings },
  });
}

export async function listInAppNotifications() {
  return apiFetch(`/v1/users/me/in-app-notifications`, { method: 'GET' });
}

export async function getInAppNotificationUnreadCount() {
  return apiFetch(`/v1/users/me/in-app-notifications/unread-count`, { method: 'GET' });
}

export async function markInAppNotificationRead(id) {
  return apiFetch(`/v1/users/me/in-app-notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
    json: {},
  });
}

export async function markAllInAppNotificationsRead() {
  return apiFetch(`/v1/users/me/in-app-notifications/read-all`, {
    method: 'POST',
    json: {},
  });
}

export async function removePushToken(token) {
  return apiFetch(`/v1/users/me/push-token/remove`, {
    method: 'POST',
    json: { token },
  });
}

export async function registerPushToken(token, platform) {
  return apiFetch(`/v1/users/me/push-token`, {
    method: 'POST',
    json: { token, platform },
  });
}

/** @param {{ uri: string, name?: string, type?: string }} file RN image picker shape */
export async function uploadAvatar(file) {
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.name || 'avatar.jpg',
    type: file.type || 'image/jpeg',
  });
  return apiFetch(`/v1/users/me/avatar`, { method: 'POST', formData: form });
}

export async function getDeletionEligibility() {
  return apiFetch(`/v1/users/me/deletion-eligibility`, { method: 'GET' });
}

export async function deleteMyAccount(input = {}) {
  return apiFetch(`/v1/users/me`, {
    method: 'DELETE',
    json: { confirm: true, ...input },
  });
}
