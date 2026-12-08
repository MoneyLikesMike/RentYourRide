import { apiFetch } from './http';

export interface Article {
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

export async function listArticles(limit = 12): Promise<Article[]> {
  return apiFetch<Article[]>(`v1/articles?limit=${limit}`, {
    method: 'GET',
    auth: false,
  });
}

export async function listHelpArticles(opts: {
  limit?: number;
  topic?: string;
} = {}): Promise<Article[]> {
  const limit = opts.limit ?? 24;
  const qs = new URLSearchParams({
    category: 'help',
    limit: String(limit),
  });
  if (opts.topic?.trim()) qs.set('topic', opts.topic.trim());
  return apiFetch<Article[]>(`v1/articles?${qs.toString()}`, {
    method: 'GET',
    auth: false,
  });
}

export async function getArticle(slug: string): Promise<Article> {
  return apiFetch<Article>(`v1/articles/${encodeURIComponent(slug)}`, {
    method: 'GET',
    auth: false,
  });
}
