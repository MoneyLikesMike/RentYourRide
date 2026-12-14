import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useNotificationsUnread } from '../auth/NotificationsUnreadContext';
import { trackEvent } from '../utils/analytics';
import { usePhone } from './account/usePhone';
import NotificationIcon from './account/NotificationIcon';
import { notificationHref, notificationWhen } from './account/notificationLink';
import { BellIcon, IconButton } from './ui';

type Props = {
  /** Design preview: force the unread dot without a signed-in session. */
  previewUnread?: boolean;
};

/** Header bell. Desktop opens the latest six; phones go to the inbox. */
export default function HeaderBell({ previewUnread }: Props) {
  const { isAuthenticated } = useAuth();
  const { count, items, loadList, markRead, markAllRead } = useNotificationsUnread();
  const phone = usePhone();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const live = isAuthenticated && previewUnread === undefined;
  const unread = live ? count : previewUnread ? 1 : 0;
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';

  useEffect(() => {
    if (!open) return;
    void loadList();
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [loadList, open]);

  if (!isAuthenticated && previewUnread === undefined) return null;

  const goInbox = () => {
    setOpen(false);
    navigate('/notifications');
  };

  return (
    <div className="ui-header__menu acct-bell" ref={wrapRef}>
      <IconButton
        plain
        label={label}
        badge={unread > 0 ? unread : false}
        className="ui-header__icon"
        aria-haspopup={phone ? undefined : 'menu'}
        aria-expanded={phone ? undefined : open}
        onClick={() => {
          if (!isAuthenticated) {
            navigate('/notifications');
            return;
          }
          if (phone) {
            goInbox();
            return;
          }
          setOpen((v) => !v);
        }}
      >
        <BellIcon />
      </IconButton>
      {open && !phone ? (
        <div className="ui-header__panel acct-bell__panel" role="menu" aria-label="Notifications">
          <div className="acct-bell__head">
            <b>Notifications</b>
            <button
              type="button"
              className="acct-textbtn"
              onClick={() => {
                void markAllRead();
                trackEvent('notifications_read_all');
              }}
            >
              Mark all read
            </button>
          </div>
          {items.length === 0 ? <p className="acct-bell__empty">You’re all caught up.</p> : null}
          {items.slice(0, 6).map((row) => (
            <button
              key={row.id}
              type="button"
              role="menuitem"
              className="acct-bell__row"
              onClick={() => {
                const href = notificationHref(row);
                if (!row.readAt) void markRead(row.id);
                trackEvent('notification_opened', { type: row.type });
                setOpen(false);
                if (href) navigate(href);
              }}
            >
              {!row.readAt ? <span className="acct-dot" aria-hidden="true" /> : <span className="acct-dot acct-dot--read" aria-hidden="true" />}
              <NotificationIcon type={row.type} />
              <span>
                <span className="acct-bell__title">{row.title}</span>
                <span className="acct-bell__line">{row.body}</span>
              </span>
              <time dateTime={new Date(row.createdAt).toISOString()}>{notificationWhen(row.createdAt)}</time>
            </button>
          ))}
          <button type="button" role="menuitem" className="ui-header__item" onClick={goInbox}>
            See all
          </button>
        </div>
      ) : null}
    </div>
  );
}
