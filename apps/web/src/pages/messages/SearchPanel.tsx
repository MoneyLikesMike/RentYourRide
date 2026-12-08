import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  searchMessages,
  type Conversation,
  type MessageSearchHit,
  type SearchType,
} from '../../api/messaging';
import { BackIcon, ChipGroup, CloseIcon } from '../../components/ui';
import { mediaSrc } from '../../components/trips/TripUi';
import { trackEvent } from '../../utils/analytics';
import { formatInboxTime } from '../../utils/messagesInbox';
import { SEARCH_DEBOUNCE_MS } from './helpers';

type Props = {
  /** Escape / ✕ returns to the inbox. */
  onClose: () => void;
  embedded?: boolean;
  /** Loaded inbox rows — matched locally by person / car, shown above message hits. */
  conversations?: Conversation[];
};

function parseType(raw: string | null): SearchType {
  if (raw === 'photos' || raw === 'places') return raw;
  return 'everything';
}

function Highlighted({ text, q }: { text: string; q: string }) {
  const needle = q.trim();
  if (!needle || needle.length < 2) return <>{text}</>;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'ig'));
  return (
    <>
      {parts.map((part, i) =>
        part.toLowerCase() === needle.toLowerCase() ? (
          <mark key={i} className="msg-search__mark">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function matchesConversation(c: Conversation, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return false;
  const hay = [
    c.counterpart?.fullName,
    c.counterpart?.firstName,
    c.counterpart?.lastName,
    c.carLabel,
    c.bookingSnapshot?.listingTitle,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return hay.includes(needle);
}

export default function SearchPanel({ onClose, embedded, conversations = [] }: Props) {
  const [params, setParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [q, setQ] = useState(params.get('q') || '');
  const [type, setType] = useState<SearchType>(parseType(params.get('type')));
  const [results, setResults] = useState<MessageSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState(false);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const trimmed = q.trim();
    const next = new URLSearchParams();
    if (trimmed) next.set('q', trimmed);
    if (type !== 'everything') next.set('type', type);
    setParams(next, { replace: true });
  }, [q, type, setParams]);

  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      setSearchError(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setSearchError(false);
    const t = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await searchMessages({ q: trimmed, type, take: 50 });
          if (cancelled) return;
          const rows = res.results || [];
          setResults(rows);
          setSearchError(false);
          trackEvent('messages_search', {
            type,
            result_count: rows.length,
          });
        } catch {
          if (!cancelled) {
            setResults([]);
            setSearchError(true);
          }
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
  }, [q, type]);

  const conversationHits = useMemo(() => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return [];
    return conversations.filter((c) => matchesConversation(c, trimmed));
  }, [conversations, q]);

  const summary = useMemo(() => {
    if (!results.length && !conversationHits.length) return null;
    if (!results.length) {
      return `${conversationHits.length} conversation${conversationHits.length === 1 ? '' : 's'}`;
    }
    const convos = new Set(results.map((r) => r.conversationId));
    const msgLine = `${results.length} message${results.length === 1 ? '' : 's'} in ${convos.size} conversation${convos.size === 1 ? '' : 's'}`;
    if (!conversationHits.length) return msgLine;
    return `${conversationHits.length} conversation${conversationHits.length === 1 ? '' : 's'} · ${msgLine}`;
  }, [results, conversationHits]);

  const empty =
    !loading &&
    !searchError &&
    q.trim().length >= 2 &&
    results.length === 0 &&
    conversationHits.length === 0;

  return (
    <div className={`msg-search${embedded ? ' msg-search--embedded' : ''}`}>
      <div className="msg-search__bar">
        {!embedded ? (
          <button type="button" className="msg-icon-btn" aria-label="Back" onClick={onClose}>
            <BackIcon size={18} />
          </button>
        ) : null}
        <label className="msg-search__field">
          <span className="ui-sr-only">Search messages</span>
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search people, cars or words"
            autoCorrect="off"
            autoComplete="off"
          />
        </label>
        <button type="button" className="msg-icon-btn" aria-label="Close search" onClick={onClose}>
          <CloseIcon size={18} />
        </button>
      </div>

      <ChipGroup
        label="Search type"
        options={[
          { value: 'everything', label: 'Everything' },
          { value: 'photos', label: 'Photos' },
          { value: 'places', label: 'Places' },
        ]}
        value={type}
        onChange={(v) => setType(v as SearchType)}
      />

      <p className="msg-search__hint">Search covers every conversation, including archived ones.</p>

      {summary ? <p className="msg-search__summary">{summary}</p> : null}

      <div className="msg-search__results" role="list">
        {loading ? <p className="msg-muted">Searching…</p> : null}
        {!loading && searchError ? (
          <p className="msg-muted">Couldn&apos;t search. Try again.</p>
        ) : null}
        {empty ? <p className="msg-muted">No messages match “{q.trim()}”</p> : null}

        {conversationHits.length ? (
          <section className="msg-search__group">
            <h3 className="msg-search__group-title">Conversations</h3>
            {conversationHits.map((c) => {
              const meta = [c.carLabel, c.dateRangeLabel].filter(Boolean).join(' · ');
              return (
                <Link
                  key={`conv-${c.id}`}
                  role="listitem"
                  className="msg-search__hit"
                  to={`/messages/${encodeURIComponent(c.id)}`}
                  onClick={() => {
                    if (embedded) onClose();
                  }}
                >
                  <div className="msg-search__hit-top">
                    <span className="msg-search__hit-name">
                      <Highlighted text={c.counterpart.fullName || 'Conversation'} q={q} />
                    </span>
                    <time>{formatInboxTime(c.lastMessage?.createdAt || c.updatedAt)}</time>
                  </div>
                  {meta ? (
                    <div className="msg-search__hit-meta">
                      <span>
                        <Highlighted text={meta} q={q} />
                      </span>
                      {c.archived ? <span className="msg-search__archived">archived</span> : null}
                    </div>
                  ) : null}
                </Link>
              );
            })}
          </section>
        ) : null}

        {results.length ? (
          <section className="msg-search__group">
            {conversationHits.length ? (
              <h3 className="msg-search__group-title">Messages</h3>
            ) : null}
            {results.map((hit) => {
              const fromInbox = conversations.find((c) => c.id === hit.conversationId);
              const car = hit.carLabel || fromInbox?.carLabel || '';
              const dates = hit.dateRangeLabel || fromInbox?.dateRangeLabel || '';
              const meta = [car, dates].filter(Boolean).join(' · ');
              const archived = hit.archived ?? fromInbox?.archived;
              return (
                <Link
                  key={`${hit.conversationId}-${hit.messageId}`}
                  role="listitem"
                  className="msg-search__hit"
                  to={`/messages/${encodeURIComponent(hit.conversationId)}?m=${encodeURIComponent(hit.messageId)}`}
                  onClick={() => {
                    if (embedded) onClose();
                  }}
                >
                  <div className="msg-search__hit-top">
                    <span className="msg-search__hit-name">{hit.counterpartName || 'Conversation'}</span>
                    <time>{formatInboxTime(hit.createdAt)}</time>
                  </div>
                  {meta ? (
                    <div className="msg-search__hit-meta">
                      <span>{meta}</span>
                      {archived ? <span className="msg-search__archived">archived</span> : null}
                    </div>
                  ) : archived ? (
                    <span className="msg-search__archived">archived</span>
                  ) : null}
                  {hit.imageUrl ? (
                    <img
                      className="msg-search__thumb"
                      src={mediaSrc(hit.imageUrl)}
                      alt="Photo result"
                    />
                  ) : null}
                  <p className="msg-search__hit-text">
                    {hit.placeLabel ? (
                      hit.placeLabel
                    ) : (
                      <Highlighted text={hit.highlight || hit.text || ''} q={q} />
                    )}
                  </p>
                </Link>
              );
            })}
          </section>
        ) : null}
      </div>
    </div>
  );
}
