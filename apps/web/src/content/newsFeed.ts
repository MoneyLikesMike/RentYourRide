import { useEffect, useState } from 'react';
import { listArticles, type Article } from '../api/articles';
import {
  NEWS_UPDATES,
  isNewsCategory,
  type NewsUpdate,
} from './newsUpdates';

export function articleToNewsUpdate(article: Article): NewsUpdate | null {
  if (!isNewsCategory(article.category)) return null;
  const iso = article.publishedAt ?? article.createdAt;
  return {
    id: article.id,
    date: iso.slice(0, 10),
    category: article.category,
    title: article.title,
    summary: article.summary,
    image: article.coverImageUrl ?? undefined,
    author: article.author,
    href: `/news/${article.slug}`,
    slug: article.slug,
  };
}

/**
 * Published news from the API (help and other categories filtered out),
 * falling back to the bundled list so the section is never empty.
 */
export function useNewsFeed(limit = 24): NewsUpdate[] {
  const [items, setItems] = useState<NewsUpdate[]>(NEWS_UPDATES);

  useEffect(() => {
    let active = true;
    listArticles(Math.max(limit * 2, 40))
      .then((articles) => {
        if (!active) return;
        const news = (Array.isArray(articles) ? articles : [])
          .map(articleToNewsUpdate)
          .filter((row): row is NewsUpdate => !!row);
        if (news.length === 0) return;
        setItems(news);
      })
      .catch(() => {
        /* keep the bundled fallback */
      });
    return () => {
      active = false;
    };
  }, [limit]);

  return items;
}
