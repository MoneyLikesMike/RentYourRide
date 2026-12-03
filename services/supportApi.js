import { apiFetch } from './apiClient';

export async function createSupportCase(body) {
  return apiFetch('/v1/support/cases', { method: 'POST', json: body });
}

export async function uploadSupportPhoto(file) {
  const form = new FormData();
  form.append('file', {
    uri: file.uri,
    name: file.fileName || 'photo.jpg',
    type: file.mimeType || 'image/jpeg',
  });
  return apiFetch('/v1/support/photos', { method: 'POST', formData: form });
}