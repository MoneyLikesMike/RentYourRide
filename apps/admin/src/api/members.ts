import { apiFetch } from './http';
import type {
  AdminAuditRow,
  AdminMemberDetail,
  AdminMemberProfile,
  AdminUserBookingRow,
  AdminUserListingRow,
  MemberCreditsResponse,
  MemberListQuery,
  Paginated,
  DashboardMember,
  AdminNote,
} from './types';

function toSearchParams(q: MemberListQuery): string {
  const p = new URLSearchParams();
  p.set('order', q.order);
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  p.set('field', q.field);
  if (q.query) p.set('query', q.query);
  if (q.emailTypo) p.set('emailTypo', 'true');
  if (q.host) p.set('host', 'true');
  if (q.guest) p.set('guest', 'true');
  if (q.verified) p.set('verified', 'true');
  if (q.blocked) p.set('blocked', 'true');
  if (q.deletion) p.set('deletion', 'true');
  if (q.test) p.set('test', 'true');
  if (q.signupFrom) p.set('signupFrom', q.signupFrom);
  if (q.signupTo) p.set('signupTo', q.signupTo);
  return p.toString();
}

export async function fetchMembers(
  q: MemberListQuery,
): Promise<Paginated<DashboardMember>> {
  const qs = toSearchParams(q);
  return apiFetch<Paginated<DashboardMember>>(`v1/admin/users?${qs}`, {
    method: 'GET',
  });
}

export async function fetchMember(id: string): Promise<AdminMemberDetail> {
  return apiFetch<AdminMemberDetail>(`v1/admin/users/${id}`, { method: 'GET' });
}

export async function fetchMemberBookings(
  id: string,
  phase: string,
): Promise<AdminUserBookingRow[]> {
  return apiFetch<AdminUserBookingRow[]>(
    `v1/admin/users/${id}/bookings/${phase}`,
    { method: 'GET' },
  );
}

export async function fetchMemberListings(
  id: string,
): Promise<AdminUserListingRow[]> {
  return apiFetch<AdminUserListingRow[]>(`v1/admin/users/${id}/rides`, {
    method: 'GET',
  });
}

export async function fetchMemberCredits(
  id: string,
): Promise<MemberCreditsResponse> {
  return apiFetch<MemberCreditsResponse>(`v1/admin/users/${id}/credits`, {
    method: 'GET',
  });
}

export async function blockMember(id: string): Promise<AdminMemberProfile> {
  return apiFetch<AdminMemberProfile>(`v1/admin/users/block/${id}`, {
    method: 'POST',
    json: {},
  });
}

export async function unblockMember(id: string): Promise<AdminMemberProfile> {
  return apiFetch<AdminMemberProfile>(`v1/admin/users/unblock/${id}`, {
    method: 'POST',
    json: {},
  });
}

export async function resendVerifyEmail(id: string): Promise<unknown> {
  return apiFetch(`v1/admin/users/${id}/verify-email`, {
    method: 'POST',
    json: {},
  });
}

export async function patchMember(
  id: string,
  body: Record<string, unknown>,
): Promise<AdminMemberProfile> {
  return apiFetch<AdminMemberProfile>(`v1/admin/users/${id}`, {
    method: 'PATCH',
    json: body,
  });
}

export async function deleteMember(id: string): Promise<{ affected: number }> {
  return apiFetch(`v1/admin/users/${id}`, { method: 'DELETE' });
}

export async function addMemberNote(
  id: string,
  text: string,
): Promise<AdminNote> {
  return apiFetch<AdminNote>(`v1/admin/users/${id}/notes`, {
    method: 'POST',
    json: { text },
  });
}

export async function updateMemberNote(
  id: string,
  noteId: number,
  text: string,
): Promise<AdminNote> {
  return apiFetch<AdminNote>(`v1/admin/users/${id}/notes/${noteId}`, {
    method: 'PATCH',
    json: { text },
  });
}

export async function deleteMemberNote(
  id: string,
  noteId: number,
): Promise<{ affected: number }> {
  return apiFetch(`v1/admin/users/${id}/notes/${noteId}`, {
    method: 'DELETE',
  });
}

export async function fetchMemberAudit(
  targetId: string,
): Promise<Paginated<AdminAuditRow>> {
  const p = new URLSearchParams();
  p.set('targetId', targetId);
  p.set('page', '1');
  p.set('take', '50');
  return apiFetch<Paginated<AdminAuditRow>>(`v1/admin/audit?${p.toString()}`, {
    method: 'GET',
  });
}