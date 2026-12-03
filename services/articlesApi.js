import { apiFetch } from './apiClient';

export async function listHelpArticles(opts = {}) {
  const { limit = 24, topic } = opts;
  const qs = new URLSearchParams({ category: 'help', limit: String(limit) });
  if (topic) qs.set('topic', topic);
  return apiFetch(`/v1/articles?${qs.toString()}`, { method: 'GET', auth: false });
}

export async function getArticleBySlug(slug) {
  return apiFetch(`/v1/articles/${encodeURIComponent(slug)}`, { method: 'GET', auth: false });
}