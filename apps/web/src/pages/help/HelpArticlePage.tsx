import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ArticleBody from '../../components/ArticleBody';
import PageMeta, { SITE_ORIGIN } from '../../components/PageMeta';
import { Button, PageShell } from '../../components/ui';
import { getArticle, listHelpArticles, type Article } from '../../api/articles';
import { HELP_TOPICS } from '../../constants/helpTopics';
import { trackEvent } from '../../utils/analytics';
import { articleBlurb, helpTopicFromSummary } from './helpUtils';

export default function HelpArticlePage() {
  const { slug = '' } = useParams();
  const [article, setArticle] = useState<Article | null>(null);
  const [related, setRelated] = useState<Article[]>([]);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    setArticle(null);
    setMissing(false);
    getArticle(slug)
      .then((row) => {
        if (!active) return;
        setArticle(row);
        trackEvent('help_article_view', { slug: row.slug });
        const topic = helpTopicFromSummary(row.summary);
        if (!topic) return;
        return listHelpArticles({ limit: 20, topic }).then((rows) => {
          if (!active) return;
          setRelated(
            (rows || []).filter((a) => a.slug !== row.slug).slice(0, 4),
          );
        });
      })
      .catch(() => {
        if (active) setMissing(true);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const topicTitle = useMemo(() => {
    if (!article) return 'Help';
    const id = helpTopicFromSummary(article.summary);
    return HELP_TOPICS.find((t) => t.id === id)?.title ?? 'Help';
  }, [article]);

  if (missing) {
    return (
      <PageShell>
        <PageMeta title="Article not found | Help centre" />
        <div className="mkt">
          <p>This article isn&apos;t available.</p>
          <Button href="/help" variant="secondary">
            Back to Help centre
          </Button>
        </div>
      </PageShell>
    );
  }

  if (!article) {
    return (
      <PageShell>
        <PageMeta title="Help article | Rent Your Ride" />
        <div className="mkt">
          <p style={{ color: 'var(--ui-text-2)' }}>Loading…</p>
        </div>
      </PageShell>
    );
  }

  const blurb = articleBlurb(article);

  return (
    <PageShell>
      <PageMeta
        title={`${article.title} | Help centre`}
        description={blurb || `Help article: ${article.title}`}
        canonical={`${SITE_ORIGIN}/help/article/${article.slug}`}
      />
      <div className="mkt">
        <p className="mkt__eyebrow">
          <Link to="/help" style={{ color: 'inherit', textDecoration: 'none' }}>
            Help centre
          </Link>
          {' · '}
          {topicTitle}
        </p>
        <h1 className="mkt__title">{article.title}</h1>
        {blurb ? (
          <p className="mkt__lead">{blurb}</p>
        ) : null}

        <div className="mkt-card mkt-prose content-page-body--article">
          <ArticleBody body={article.body} />
        </div>

        {related.length > 0 ? (
          <section aria-labelledby="related-help">
            <h2 id="related-help" style={{ margin: '0 0 10px', font: '800 17px/1.3 var(--ui-font)' }}>
              Related articles
            </h2>
            <ul className="mkt-article-list">
              {related.map((row) => (
                <li key={row.slug}>
                  <Link to={`/help/article/${row.slug}`}>{row.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="mkt-card">
          <p style={{ margin: 0 }}>Still need help? Message us about this topic.</p>
          <div className="mkt__actions">
            <Button href="/help/message" variant="secondary">
              Message us
            </Button>
          </div>
        </div>
      </div>
    </PageShell>
  );
}