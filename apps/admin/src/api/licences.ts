import { apiFetch } from './http';
import type {
  AdminLicenceRow,
  AdminMemberProfile,
  LicenceGroup,
  LicenceListQuery,
  Paginated,
} from './types';

function toSearchParams(q: LicenceListQuery): string {
  const p = new URLSearchParams();
  p.set('page', String(q.page));
  p.set('take', String(q.take));
  p.set('group', q.group);
  if (q.query) p.set('query', q.query);
  return p.toString();
}

export async function fetchLicences(
  q: LicenceListQuery,
): Promise<Paginated<AdminLicenceRow>> {
  return apiFetch<Paginated<AdminLicenceRow>>(`v1/admin/licences?${toSearchParams(q)}`, {
    method: 'GET',
  });
}

export async function fetchLicenceCount(group: LicenceGroup): Promise<number> {
  const res = await fetchLicences({ page: 1, take: 1, group });
  return res.meta.itemCount;
}

export async function recheckLicence(userId: string): Promise<AdminMemberProfile> {
  return apiFetch<AdminMemberProfile>(`v1/admin/users/${userId}/licence/recheck`, {
    method: 'POST',
    json: {},
  });
}
