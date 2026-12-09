import { apiFetch } from './http';
import type {
  AdminCrispConversationsResponse,
  AdminMemberCrisp,
  SendCrispMessagePayload,
  SendCrispMessageResult,
} from './types';

export type CrispConversationState = 'waiting' | 'unresolved';

export function fetchConversations(state: CrispConversationState) {
  return apiFetch<AdminCrispConversationsResponse>(
    `v1/admin/crisp/conversations?state=${encodeURIComponent(state)}`,
    { method: 'GET' },
  );
}

export function fetchMemberCrisp(userId: string) {
  return apiFetch<AdminMemberCrisp>(`v1/admin/users/${userId}/crisp`, { method: 'GET' });
}

export function sendCrispMessage(userId: string, body: SendCrispMessagePayload) {
  return apiFetch<SendCrispMessageResult>(`v1/admin/users/${userId}/crisp/message`, {
    method: 'POST',
    json: body,
  });
}