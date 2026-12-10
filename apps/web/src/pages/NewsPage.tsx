import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Chip, PageShell } from '../components/ui';
import { NEWS_UPDATES, isNewsCategory, newsCardDate } from '../content/newsUpdates';
import { useNewsFeed } from '../content/newsFeed';

const FILTERS = [
  'All',
  'Company updates',
  'Platform updates',
  'Partnerships',
  'Press releases',
] as const;

export default function NewsPage() {
  const feed = useNewsFeed(24);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');

  const items = useMemo(() => {
    const board = NEWS_UPDATES.map((n) => ({ ...n }));
    const merged = [...board];
    for (const f of feed) {
      if (!isNewsCategory(f.category)) continue;
      if (merged.some((m) => m.id === f.id || m.slug === f.slug || m.title === f.title)) {
        continue;
      }
      merged.push(f);
    }
    merged.sort((a, b) => b.date.localeCompare(a.date));
    if (filter === 'All') return merged;
    return merged.filter((i) => i.category === filter);
  }, [feed, filter]);

  return (
    <PageShell>
      <PageMeta
        title="News | Rent Your Ride"
        description="Company updates, platform updates, partnerships and press from Rent Your Ride."
        canonical={`${SITE_ORIGIN}/news`}
        jsonLd={breadcrumbLd([{ name: 'News', path: '/news' }])}
      />
      <div className="mkt mkt--banded">
        <header className="mkt__intro">
          <p className="mkt__eyebrow">News</p>
          <h1 className="mkt__title">
            Follow our <span className="mkt-mark">journey</span>
          </h1>
          <p className="mkt__lead">
            Company updates, platform updates, partnerships and press releases.
          </p>
        </header>

        <div className="mkt__chips" role="tablist" aria-label="News categories">
          {FILTERS.map((f) => (
            <Chip key={f} selected={filter === f} onClick={() => setFilter(f)}>
              {f}
            </Chip>
          ))}
        </div>

        <div className="mkt-news-grid">
          {items.map((item) => {
            const body = (
              <>
                {item.image ? (
                  <img className="mkt-news-card__media" src={item.image} alt="" />
                ) : (
                  <div className="mkt-news-card__media" aria-hidden />
                )}
                <div className="mkt-news-card__body">
                  <span className="mkt-news-card__meta">
                    {item.category} · {newsCardDate(item)}
                  </span>
                  <h2 className="mkt-news-card__title">{item.title}</h2>
                  {item.summary ? <p className="mkt-news-card__summary">{item.summary}</p> : null}
                </div>
              </>
            );
            const className = 'mkt-news-card';
            if (item.href?.startsWith('http')) {
              return (
                <a
                  key={item.id}
                  className={className}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {body}
                </a>
              );
            }
            return (
              <Link key={item.id} className={className} to={item.href || (item.slug ? `/news/${item.slug}` : '/news')}>
                {body}
              </Link>
            );
          })}
        </div>
      </div>
    </PageShell>
  );
}
