import { apiFetch } from './apiClient';

export async function connectOnboardingLink(body = {}) {
  return apiFetch(`/v1/payouts/connect/onboarding-link`, {
    method: 'POST',
    json: body,
  });
}

export async function submitPayoutDetails(body) {
  return apiFetch(`/v1/payouts/connect/setup`, { method: 'POST', json: body });
}

export async function payoutRequirements() {
  return apiFetch(`/v1/payouts/requirements`, { method: 'GET' });
}

export async function payoutsAccountStatus() {
  return apiFetch(`/v1/payouts/account-status`, { method: 'GET' });
}

export async function payoutsSummary() {
  return apiFetch(`/v1/payouts/summary`, { method: 'GET' });
}

export async function submitPayoutDocument(file, side) {
  const form = new FormData();
  form.append('side', side);
  form.append('file', { uri: file.uri, name: file.name || 'id.jpg', type: file.type || 'image/jpeg' });
  return apiFetch(`/v1/payouts/documents`, { method: 'POST', formData: form });
}

export async function submitPayoutSin(sin) {
  return apiFetch(`/v1/payouts/identity-number`, { method: 'POST', json: { sin } });
}
