import { Link } from 'react-router-dom';
import type { Conversation, InboxFilter } from '../../api/messaging';
import { Avatar, Button, ChipGroup, SearchIcon, StateScreen } from '../../components/ui';
import {
  formatInboxTime,
  formatReplyBy,
  formatUnreadBadge,
  groupConversations,
  replyUrgent,
} from '../../utils/messagesInbox';
import { inboxQuery, pillTone, previewLine } from './helpers';

type Props = {
  conversations: Conversation[];
  selectedId: string | null;
  filter: InboxFilter;
  archived: boolean;
  archivedCount: number;
  unreadInList: number;
  showHosting: boolean;
  loading: boolean;
  currentUserId?: string;
  searchHref: string;
  onFilter: (f: InboxFilter) => void;
  onOpenArchived: () => void;
  onBackFromArchived: () => void;
  listQuerySuffix: string;
};

export default function InboxList({
  conversations,
  selectedId,
  filter,
  archived,
  archivedCount,
  unreadInList,
  showHosting,
  loading,
  currentUserId,
  searchHref,
  onFilter,
  onOpenArchived,
  onBackFromArchived,
  listQuerySuffix,
}: Props) {
  const sections = groupConversations(conversations);
  const filterOptions = [
    { value: 'all', label: 'All' },
    {
      value: 'unread',
      label: unreadInList > 0 ? `Unread · ${unreadInList}` : 'Unread',
    },
    ...(showHosting ? [{ value: 'hosting', label: 'Hosting' }] : []),
    { value: 'my_trips', label: 'My trips' },
  ];

  return (
    <div className="msg-inbox">
      {archived ? (
        <div className="msg-inbox__archived-nav">
          <button type="button" className="msg-inbox__back" onClick={onBackFromArchived}>
            ← Back
          </button>
          <h2 className="msg-inbox__archived-title">Archived</h2>
        </div>
      ) : (
        <>
          <Link to={searchHref} className="msg-inbox__search" aria-label="Search messages">
            <span>Search people, cars or words</span>
            <SearchIcon size={18} />
          </Link>
          <div className="msg-inbox__filters">
            <ChipGroup
              label="Filter conversations"
              options={filterOptions}
              value={filter}
              onChange={(v) => onFilter(v as InboxFilter)}
            />
          </div>
        </>
      )}

      <div className="msg-inbox__scroll" role="list" aria-label="Conversations">
        {loading && conversations.length === 0 ? (
          <p className="msg-muted">Loading conversations…</p>
        ) : conversations.length === 0 ? (
          archived ? (
            <StateScreen title="No archived conversations" text="Trips older than 3 months show up here." />
          ) : filter !== 'all' ? (
            <StateScreen
              title="Nothing here"
              text="No conversations match this filter."
              actions={
                <Button variant="secondary" onClick={() => onFilter('all')}>
                  Show all
                </Button>
              }
            />
          ) : (
            <StateScreen
              title="Messages with hosts and guests show up here"
              text="When you book a trip or someone books yours, you can chat here."
              actions={<Button href="/find-your-car">Find a ride</Button>}
            />
          )
        ) : (
          sections.map((section) => (
            <section key={section.title} className="msg-inbox__section">
              <header className="msg-inbox__section-head">
                <h3>{section.title}</h3>
                {section.kind === 'needs-reply' && section.data[0] ? (
                  <span
                    className={
                      replyUrgent(section.data[0].replyDeadlineMs)
                        ? 'msg-inbox__reply-by is-urgent'
                        : 'msg-inbox__reply-by'
                    }
                  >
                    {formatReplyBy(section.data[0].replyDeadlineMs)}
                  </span>
                ) : null}
              </header>
              {section.data.map((c) => {
                const active = c.id === selectedId;
                const unread = c.unreadCount > 0;
                const car = c.carLabel || '';
                const dates = c.dateRangeLabel || '';
                const pill = c.statusPill;
                const unreadBadge = formatUnreadBadge(c.unreadCount);
                return (
                  <Link
                    key={c.id}
                    role="listitem"
                    to={`/messages/${encodeURIComponent(c.id)}${listQuerySuffix}`}
                    className={`msg-row${active ? ' is-active' : ''}${unread ? ' is-unread' : ''}`}
                  >
                    <Avatar
                      url={c.counterpart.avatarUrl}
                      name={c.counterpart.fullName}
                      firstName={c.counterpart.firstName}
                      lastName={c.counterpart.lastName}
                      size={44}
                    />
                    <span className="msg-row__body">
                      <span className="msg-row__top">
                        <span className="msg-row__name">{c.counterpart.fullName}</span>
                        <time className="msg-row__time">
                          {formatInboxTime(c.lastMessage?.createdAt || c.updatedAt)}
                        </time>
                      </span>
                      {car || dates || pill ? (
                        <span className="msg-row__meta">
                          {car || dates ? (
                            <span className="msg-row__ride">
                              {car ? <span className="msg-row__car">{car}</span> : null}
                              {car && dates ? (
                                <span className="msg-row__dot" aria-hidden>
                                  {' · '}
                                </span>
                              ) : null}
                              {dates ? <span className="msg-row__dates">{dates}</span> : null}
                            </span>
                          ) : null}
                          {pill ? (
                            <span className={`msg-pill msg-pill--${pillTone(pill)}`}>{pill}</span>
                          ) : null}
                        </span>
                      ) : null}
                      <span className="msg-row__preview">
                        <span className="msg-row__preview-text">{previewLine(c, currentUserId)}</span>
                        {unreadBadge ? (
                          <span className="msg-row__unread">{unreadBadge}</span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                );
              })}
            </section>
          ))
        )}

        {!archived && archivedCount > 0 ? (
          <button type="button" className="msg-inbox__archived-card" onClick={onOpenArchived}>
            <span className="msg-inbox__archived-card-title">
              Archived{archivedCount ? ` · ${archivedCount}` : ''}
            </span>
            <span className="msg-inbox__archived-card-sub">Trips older than 3 months</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function inboxListSuffix(filter: InboxFilter, archived: boolean): string {
  return inboxQuery({ filter, archived });
}
