import type { Article } from '../../api/articles';
import type { HelpTopicId } from '../../constants/helpTopics';

export function helpTopicFromSummary(summary: string | undefined): HelpTopicId | null {
  const raw = summary?.trim() || '';
  const match = /^help-topic:([a-z]+)/i.exec(raw);
  if (!match) return null;
  return match[1].toLowerCase() as HelpTopicId;
}

export function articleBlurb(article: Article): string | null {
  const s = article.summary?.trim() || '';
  if (!s || s.startsWith('help-topic:')) return null;
  return s;
}

export function isPopularHelpArticle(article: Article): boolean {
  const s = article.summary?.toLowerCase() || '';
  return s.includes('popular') || article.body?.toLowerCase().includes('popular');
}

export function filterHelpArticles(articles: Article[], query: string): Article[] {
  const q = query.trim().toLowerCase();
  if (!q) return articles;
  return articles.filter(
    (a) =>
      a.title?.toLowerCase().includes(q) ||
      a.summary?.toLowerCase().includes(q) ||
      a.body?.toLowerCase().includes(q),
  );
}