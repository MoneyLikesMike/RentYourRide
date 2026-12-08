import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listHelpArticles, type Article } from '../../api/articles';
import { listBookings } from '../../api/bookings';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../../components/PageMeta';
import { Button, PageShell } from '../../components/ui';
import { TruckIcon, WarningIcon } from '../../components/ui/icons';
import {
  COMPANY_PHONE_DISPLAY,
  COMPANY_PHONE_TEL,
  HELP_TOPICS,
  SUPPORT_EMAIL,
} from '../../constants/helpTopics';
import { pickLiveGuestTrip, tripCardTitle } from '../../utils/activeGuestTrip';
import { trackEvent } from '../../utils/analytics';
import { filterHelpArticles, isPopularHelpArticle } from './helpUtils';

function useDebounced(value: string, ms = 320): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function HelpHomePage() {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounced(query);
  const [articles, setArticles] = useState<Article[]>([]);
  const [ready, setReady] = useState(false);
  const [liveTrip, setLiveTrip] = useState<ReturnType<typeof pickLiveGuestTrip>>(null);

  useEffect(() => {
    let active = true;
    listHelpArticles({ limit: 60 })
      .then((rows) => {
        if (!active) return;
        setArticles(Array.isArray(rows) ? rows : []);
      })
      .catch(() => {
        if (!active) return;
        setArticles([]);
      })
      .finally(() => {
        if (active) setReady(true);
      });

    listBookings('guest')
      .then((bookings) => {
        if (!active) return;
        setLiveTrip(pickLiveGuestTrip(bookings));
      })
      .catch(() => {
        if (!active) return;
        setLiveTrip(null);
      });

    return () => {
      active = false;
    };
  }, []);

  const popular = useMemo(() => {
    const flagged = articles.filter(isPopularHelpArticle);
    const base = flagged.length ? flagged : articles;
    return base.slice(0, 4);
  }, [articles]);

  const searchResults = useMemo(() => {
    if (!debouncedQuery.trim()) return [];
    return filterHelpArticles(articles, debouncedQuery);
  }, [articles, debouncedQuery]);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q) return;
    trackEvent('help_search', {
      query_length: q.length,
      result_count: searchResults.length,
    });
  }, [debouncedQuery, searchResults.length]);

  const showSearch = debouncedQuery.trim().length > 0;
  const list = showSearch ? searchResults : popular;

  const tripThumb =
    liveTrip &&
    (liveTrip.listingSnapshot as { coverPhotoUrl?: string; photos?: string[] } | undefined);
  const thumbUrl = tripThumb?.coverPhotoUrl || tripThumb?.photos?.[0];

  return (
    <PageShell>
      <PageMeta
        title="Help centre | Rent Your Ride"
        description="Search help articles on booking, trips, hosting, payouts and more."
        canonical={`${SITE_ORIGIN}/help`}
        jsonLd={breadcrumbLd([{ name: 'Help centre', path: '/help' }])}
      />
      <div className="mkt mkt--banded">
        <header className="mkt__intro">
          <h1 className="mkt__title">How can we help?</h1>
          <div className="mkt-search">
            <label className="ui-sr-only" htmlFor="help-search">
              Search help
            </label>
            <input
              id="help-search"
              type="search"
              placeholder="Search help"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoComplete="off"
            />
          </div>
        </header>

        {liveTrip ? (
          <Link
            to={`/profile/trips/${liveTrip.id}`}
            className="mkt-help-trip"
          >
            {thumbUrl ? (
              <img src={thumbUrl} alt="" />
            ) : (
              <span className="mkt-icon" aria-hidden>
                <TruckIcon />
              </span>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ font: '800 11px/1.3 var(--ui-font)', letterSpacing: '0.06em', color: 'var(--ui-primary)' }}>
                ON A TRIP NOW
              </span>
              <b>{tripCardTitle(liveTrip)}</b>
              <span style={{ display: 'block', font: '600 13px/1.4 var(--ui-font)', opacity: 0.8 }}>
                Get help with this trip
              </span>
            </div>
          </Link>
        ) : null}

        <Link to="/help/accident" className="mkt-accident-link">
          <span className="mkt-icon" aria-hidden>
            <WarningIcon />
          </span>
          <div>
            <b>Accident or breakdown</b>
            <span style={{ display: 'block', font: '600 13px/1.4 var(--ui-font)', color: 'var(--ui-text-2)' }}>
              What to do right now
            </span>
          </div>
        </Link>

        <div className="mkt-topic-grid">
          {HELP_TOPICS.map((topic) => (
            <Link key={topic.id} to={`/help/topic/${topic.id}`} className="mkt-topic">
              {topic.title}
              <span>{topic.description}</span>
            </Link>
          ))}
        </div>

        <section aria-labelledby="help-popular">
          <h2 id="help-popular" style={{ margin: '0 0 12px', font: '800 18px/1.3 var(--ui-font)' }}>
            {showSearch ? 'Search results' : 'Popular'}
          </h2>
          {!ready ? (
            <p style={{ color: 'var(--ui-text-2)' }}>Loading…</p>
          ) : list.length === 0 ? (
            <p style={{ color: 'var(--ui-text-2)' }}>
              Nothing here yet — use Message us below and we&apos;ll help.
            </p>
          ) : (
            <ul className="mkt-article-list">
              {list.map((article) => (
                <li key={article.slug}>
                  <Link to={`/help/article/${article.slug}`}>
                    {article.title}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mkt-card" aria-labelledby="help-still">
          <h2 id="help-still" style={{ margin: '0 0 10px', font: '800 18px/1.3 var(--ui-font)' }}>
            Still need help?
          </h2>
          <div className="mkt-contact-row" style={{ borderTop: 0, paddingTop: 0 }}>
            <span style={{ flex: 1 }}>
              <strong style={{ display: 'block', font: '800 15px/1.3 var(--ui-font)' }}>Message us</strong>
              <span style={{ font: '600 13px/1.4 var(--ui-font)', color: 'var(--ui-text-2)' }}>
                We reply by email, usually within a few hours
              </span>
            </span>
            <Button
              href="/help/message"
              size="sm"
              variant="secondary"
              onClick={() => trackEvent('cta_click', { page: 'help', cta: 'contact' })}
            >
              Start
            </Button>
          </div>
          <div className="mkt-contact-rows">
            <a className="mkt-contact-row" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            <a className="mkt-contact-row" href={COMPANY_PHONE_TEL}>
              <span>
                <strong style={{ display: 'block' }}>On a trip right now?</strong>
                {COMPANY_PHONE_DISPLAY}
              </span>
            </a>
          </div>
        </section>
      </div>
    </PageShell>
  );
}