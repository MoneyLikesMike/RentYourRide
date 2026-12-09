import { apiFetch } from './http';

export interface AdminArticle {
  id: string;
  slug: string;
  title: string;
  category: string;
  summary: string;
  body: string;
  coverImageUrl: string | null;
  author: string;
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ArticleDraft = {
  title: string;
  slug?: string;
  category?: string;
  summary?: string;
  body?: string;
  coverImageUrl?: string | null;
  author?: string;
  published?: boolean;
};

export async function listArticles(): Promise<AdminArticle[]> {
  return apiFetch<AdminArticle[]>('v1/admin/articles', { method: 'GET' });
}

export async function createArticle(draft: ArticleDraft): Promise<AdminArticle> {
  return apiFetch<AdminArticle>('v1/admin/articles', { method: 'POST', json: draft });
}

export async function updateArticle(
  id: string,
  draft: Partial<ArticleDraft>,
): Promise<AdminArticle> {
  return apiFetch<AdminArticle>(`v1/admin/articles/${id}`, {
    method: 'PATCH',
    json: draft,
  });
}

export async function deleteArticle(id: string): Promise<void> {
  await apiFetch<null>(`v1/admin/articles/${id}`, { method: 'DELETE' });
}

export async function uploadArticleCover(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const res = await apiFetch<{ url: string }>('v1/admin/articles/cover', {
    method: 'POST',
    body: form,
  });
  return res.url;
}

export interface AdminTeamMember {
  id: string;
  name: string;
  role: string;
  bio: string;
  photoUrl: string | null;
  sortOrder: number;
  published: boolean;
}

export type TeamMemberDraft = {
  name: string;
  role?: string;
  bio?: string;
  photoUrl?: string | null;
  sortOrder?: number;
  published?: boolean;
};

export async function listTeamMembers(): Promise<AdminTeamMember[]> {
  return apiFetch<AdminTeamMember[]>('v1/admin/team', { method: 'GET' });
}

export async function createTeamMember(draft: TeamMemberDraft): Promise<AdminTeamMember> {
  return apiFetch<AdminTeamMember>('v1/admin/team', { method: 'POST', json: draft });
}

export async function updateTeamMember(
  id: string,
  draft: Partial<TeamMemberDraft>,
): Promise<AdminTeamMember> {
  return apiFetch<AdminTeamMember>(`v1/admin/team/${id}`, {
    method: 'PATCH',
    json: draft,
  });
}

export async function deleteTeamMember(id: string): Promise<void> {
  await apiFetch<null>(`v1/admin/team/${id}`, { method: 'DELETE' });
}

export async function uploadTeamPhoto(file: File): Promise<string> {
  const form = new FormData();
  form.append('file', file);
  const res = await apiFetch<{ url: string }>('v1/admin/team/photo', {
    method: 'POST',
    body: form,
  });
  return res.url;
}

export interface CityRequestRow {
  id: string;
  city: string;
  province: string;
  email: string;
  userId: string | null;
  createdAt: string;
}

export interface CityRequestCitySummary {
  city: string;
  province: string;
  count: number;
}

export interface CityRequestsPayload {
  cities: CityRequestCitySummary[];
  requests: CityRequestRow[];
}

export async function listCityRequests(): Promise<CityRequestsPayload> {
  return apiFetch<CityRequestsPayload>('v1/admin/city-requests', { method: 'GET' });
}