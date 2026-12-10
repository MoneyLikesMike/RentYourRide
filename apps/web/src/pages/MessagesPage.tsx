import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Navigate,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { ApiError } from '../api/http';
import { listConversations, type Conversation, type InboxFilter } from '../api/messaging';
import { listHostListings } from '../api/hostListings';
import { useAuth } from '../auth/AuthContext';
import { useMessagingUnread } from '../auth/MessagingUnreadContext';
import PageMeta from '../components/PageMeta';
import { PageShell } from '../components/ui';
import InboxList, { inboxListSuffix } from './messages/InboxList';
import SearchPanel from './messages/SearchPanel';
import ThreadView from './messages/ThreadView';
import {
  INBOX_POLL_MS,
  inboxQuery,
  parseInboxFilter,
  useMediaQuery,
} from './messages/helpers';

export default function MessagesPage({ mode = 'inbox' }: { mode?: 'inbox' | 'search' }) {
  const { isAuthenticated, user } = useAuth();
  const { refreshUnread } = useMessagingUnread();
  const location = useLocation();
  const navigate = useNavigate();
  const { conversationId: routeId } = useParams<{ conversationId?: string }>();
  const [params] = useSearchParams();

  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isPhone = useMediaQuery('(max-width: 767px)');

  const filter = parseInboxFilter(params.get('filter'));
  const archived = params.get('archived') === '1' || params.get('archived') === 'true';
  const conversationId = routeId || null;
  const searching = mode === 'search';

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [archivedCount, setArchivedCount] = useState(0);
  const [showHosting, setShowHosting] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const unreadInList = useMemo(
    () => conversations.reduce((n, c) => n + (c.unreadCount || 0), 0),
    [conversations],
  );

  const syncQuery = useCallback(
    (next: { filter?: InboxFilter; archived?: boolean }) => {
      const f = next.filter ?? filter;
      const a = next.archived ?? archived;
      const path = conversationId
        ? `/messages/${encodeURIComponent(conversationId)}`
        : '/messages';
      navigate(`${path}${inboxQuery({ filter: f, archived: a })}`, { replace: true });
    },
    [filter, archived, conversationId, navigate],
  );

  const refreshList = useCallback(async () => {
    const rows = await listConversations({
      archived,
      filter: archived ? 'all' : filter,
    });
    setConversations(rows);
    return rows;
  }, [archived, filter]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void listHostListings()
      .then((rows) => {
        if (!cancelled) setShowHosting(Array.isArray(rows) && rows.length > 0);
      })
      .catch(() => {
        if (!cancelled) setShowHosting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    (async () => {
      setLoadingList(true);
      setError(null);
      try {
        await refreshList();
        if (!archived) {
          const archivedRows = await listConversations({ archived: true, filter: 'all' });
          if (!cancelled) setArchivedCount(archivedRows.length);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Could not load messages',
          );
        }
      } finally {
        if (!cancelled) setLoadingList(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, refreshList, archived]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      void refreshList().catch(() => undefined);
      void refreshUnread();
    };
    const id = window.setInterval(tick, INBOX_POLL_MS);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    const onFocus = () => tick();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
    };
  }, [isAuthenticated, refreshList, refreshUnread]);

  const legacyC = params.get('c');
  if (legacyC && !routeId) {
    const next = new URLSearchParams(params);
    next.delete('c');
    const suffix = next.toString();
    return (
      <Navigate
        to={`/messages/${encodeURIComponent(legacyC)}${suffix ? `?${suffix}` : ''}`}
        replace
      />
    );
  }

  if (!isAuthenticated) {
    const next = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(next)}`}
        replace
        state={{ backgroundLocation: location, from: next }}
      />
    );
  }

  const onConversationUpdated = (c: Conversation) => {
    setConversations((prev) => {
      const i = prev.findIndex((row) => row.id === c.id);
      if (i < 0) return prev;
      const next = [...prev];
      next[i] = { ...next[i], ...c };
      return next;
    });
  };

  const showListPane = isDesktop || !conversationId || searching;
  const hideTabBar = isPhone && !!conversationId && !searching;

  const listQuerySuffix = inboxListSuffix(filter, archived);
  const searchClose = () => {
    navigate(`/messages${inboxQuery({ filter, archived })}`);
  };

  const phoneThread = isPhone && !!conversationId && !searching;

  return (
    <PageShell
      width={phoneThread ? 'bleed' : 'content'}
      tabBar={!hideTabBar}
      pageBg={phoneThread ? 'white' : 'headerStrip'}
      hideFooter={phoneThread || isDesktop}
      hideHeader={phoneThread}
    >
      <PageMeta title="Messages | Rent Your Ride" noindex />
      <div
        className={`msg-page${conversationId ? ' has-thread' : ''}${phoneThread ? ' is-phone-thread' : ''}${isDesktop ? ' is-desktop' : ''}`}
      >
        {phoneThread ? null : (
          <header className="msg-page__head">
            <h1 className="msg-page__title">Messages</h1>
            <p className="msg-page__sub">Live updates, read receipts and photos, same as the app.</p>
          </header>
        )}

        <div
          className={`msg-layout${conversationId ? ' has-thread' : ''}${searching ? ' is-searching' : ''}${phoneThread ? ' is-phone-thread' : ''}`}
        >
          {showListPane ? (
            <aside className="msg-layout__list">
              {searching ? (
                <SearchPanel
                  onClose={searchClose}
                  embedded={isDesktop}
                  conversations={conversations}
                />
              ) : (
                <InboxList
                  conversations={conversations}
                  selectedId={conversationId}
                  filter={filter}
                  archived={archived}
                  archivedCount={archivedCount}
                  unreadInList={unreadInList}
                  showHosting={showHosting}
                  loading={loadingList}
                  currentUserId={user?.id}
                  searchHref="/messages/search"
                  listQuerySuffix={listQuerySuffix}
                  onFilter={(f) => syncQuery({ filter: f, archived: false })}
                  onOpenArchived={() => syncQuery({ archived: true, filter: 'all' })}
                  onBackFromArchived={() => syncQuery({ archived: false })}
                />
              )}
            </aside>
          ) : null}

          {isDesktop || (conversationId && !searching) ? (
            <section className="msg-layout__thread">
              {conversationId ? (
                <ThreadView
                  conversationId={conversationId}
                  onConversationUpdated={onConversationUpdated}
                  showBack={!isDesktop}
                  backTo={`/messages${inboxQuery({ filter, archived })}`}
                />
              ) : (
                <div className="msg-thread-empty">
                  <p>Pick a conversation</p>
                </div>
              )}
            </section>
          ) : null}
        </div>
        {error ? <p className="msg-error">{error}</p> : null}
      </div>
    </PageShell>
  );
}
