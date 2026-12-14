import { useEffect } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { useNotificationsUnread } from '../../auth/NotificationsUnreadContext';
import { isToday, notificationHref, notificationWhen } from '../../components/account/notificationLink';
import NotificationIcon from '../../components/account/NotificationIcon';
import PageMeta from '../../components/PageMeta';
import { BackIcon, Button, PageShell } from '../../components/ui';
import { trackEvent } from '../../utils/analytics';
import type { InAppNotification } from '../../api/users';

function Row({
  row,
  onOpen,
}: {
  row: InAppNotification;
  onOpen: (row: InAppNotification) => void;
}) {
  return (
    <button type="button" className={`acct-inbox__row${row.readAt ? '' : ' is-unread'}`} onClick={() => onOpen(row)}>
      <span className={row.readAt ? 'acct-dot acct-dot--read' : 'acct-dot'} aria-hidden="true" />
      <NotificationIcon type={row.type} />
      <span>
        <b>{row.title}</b>
        <span className="acct-muted">{row.body}</span>
      </span>
      <time dateTime={new Date(row.createdAt).toISOString()}>{notificationWhen(row.createdAt)}</time>
    </button>
  );
}

export default function NotificationsInboxPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { items, listReady, loadList, markRead, markAllRead, count } = useNotificationsUnread();

  useEffect(() => {
    void loadList();
  }, [loadList]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  const today = items.filter((row) => isToday(row.createdAt));
  const earlier = items.filter((row) => !isToday(row.createdAt));

  const open = (row: InAppNotification) => {
    if (!row.readAt) void markRead(row.id);
    trackEvent('notification_opened', { type: row.type });
    const href = notificationHref(row);
    if (href) navigate(href);
  };

  return (
    <PageShell tabBar pageBg="headerStrip">
      <PageMeta title="Notifications | Rent Your Ride" noindex />
      <div className="acct-page acct-inbox">
        <Link to="/profile" className="acct-back acct-phone-only">
          <BackIcon size={16} /> Profile
        </Link>
        <div className="acct-head">
          <h1 className="acct-title">Notifications</h1>
          <div className="acct-actions">
            {count > 0 ? <span className="acct-muted">{count} new</span> : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void markAllRead();
                trackEvent('notifications_read_all');
              }}
            >
              Mark all read
            </Button>
            <Button variant="ghost" size="sm" href="/profile/notifications" aria-label="Notification settings">
              Settings
            </Button>
          </div>
        </div>
        {!listReady ? <p className="acct-muted">Loading…</p> : null}
        {listReady && items.length === 0 ? <p className="acct-muted">You’re all caught up.</p> : null}
        {today.length ? (
          <section>
            <h2 className="acct-kicker">Today</h2>
            <div className="acct-inbox__list">
              {today.map((row) => <Row key={row.id} row={row} onOpen={open} />)}
            </div>
          </section>
        ) : null}
        {earlier.length ? (
          <section>
            <h2 className="acct-kicker">Earlier</h2>
            <div className="acct-inbox__list">
              {earlier.map((row) => <Row key={row.id} row={row} onOpen={open} />)}
            </div>
          </section>
        ) : null}
        <p className="acct-note">
          Pushes go to your phone; texts and email follow your notification settings.
        </p>
      </div>
    </PageShell>
  );
}
