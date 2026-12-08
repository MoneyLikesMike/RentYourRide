import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { listHelpArticles, type Article } from '../../api/articles';
import PageMeta, { SITE_ORIGIN } from '../../components/PageMeta';
import { Button, PageShell } from '../../components/ui';
import { HELP_TOPICS, type HelpTopicId } from '../../constants/helpTopics';
import { articleBlurb } from './helpUtils';

function topicMeta(topicId: string) {
  return HELP_TOPICS.find((t) => t.id === topicId);
}

export default function HelpTopicPage() {
  const { topic = '' } = useParams();
  const meta = topicMeta(topic);
  const [articles, setArticles] = useState<Article[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!meta) {
      setReady(true);
      return;
    }
    let active = true;
    listHelpArticles({ limit: 40, topic: meta.id as HelpTopicId })
      .then((rows) => {
        if (active) setArticles(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (active) setArticles([]);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [meta]);

  if (!meta) {
    return (
      <PageShell>
        <PageMeta title="Topic not found | Help centre" />
        <div className="mkt">
          <p>We couldn&apos;t find that topic.</p>
          <Button href="/help" variant="secondary">
            Back to Help centre
          </Button>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageMeta
        title={`${meta.title} | Help centre`}
        description={`Help articles about ${meta.title.toLowerCase()}.`}
        canonical={`${SITE_ORIGIN}/help/topic/${meta.id}`}
      />
      <div className="mkt">
        <p className="mkt__eyebrow">
          <Link to="/help" style={{ color: 'inherit', textDecoration: 'none' }}>
            Help centre
          </Link>
        </p>
        <h1 className="mkt__title">{meta.title}</h1>

        {!ready ? (
          <p style={{ color: 'var(--ui-text-2)' }}>Loading…</p>
        ) : articles.length === 0 ? (
          <p style={{ color: 'var(--ui-text-2)' }}>
            Nothing here yet —{' '}
            <Link to="/help/message">message us</Link> and we&apos;ll help.
          </p>
        ) : (
          <ul className="mkt-article-list">
            {articles.map((article) => {
              const blurb = articleBlurb(article);
              return (
                <li key={article.slug}>
                  <Link to={`/help/article/${article.slug}`}>
                    {article.title}
                    {blurb ? <span>{blurb}</span> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mkt__actions">
          <Button href="/help/message" variant="secondary">
            Message us
          </Button>
        </div>
      </div>
    </PageShell>
  );
}