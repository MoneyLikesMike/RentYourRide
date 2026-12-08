import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { withAuthBackground } from '../../auth/authModal';
import { useMessagingUnread } from '../../auth/MessagingUnreadContext';
import { formatUnreadBadge } from '../../utils/messagesInbox';
import { ExploreIcon, MessagesIcon, ProfileIcon, TripsIcon } from './icons';
import SmartLink from './SmartLink';
import { cx } from './cx';

type TabKey = 'explore' | 'trips' | 'messages' | 'profile';

type Props = {
  /** Highlight this tab (otherwise derived from the path). */
  activeKey?: TabKey;
  /** Preview only: render in place instead of fixed to the bottom. */
  inline?: boolean;
  /** Preview only: override the unread messages badge. */
  messagesUnread?: number;
  /** Preview only: pretend to be signed in. */
  signedIn?: boolean;
};

const TABS: { key: TabKey; label: string; to: string; Icon: typeof ExploreIcon; auth: boolean }[] = [
  { key: 'explore', label: 'Explore', to: '/find-your-car', Icon: ExploreIcon, auth: false },
  { key: 'trips', label: 'Trips', to: '/profile/trips', Icon: TripsIcon, auth: true },
  { key: 'messages', label: 'Messages', to: '/messages', Icon: MessagesIcon, auth: true },
  { key: 'profile', label: 'Profile', to: '/profile', Icon: ProfileIcon, auth: true },
];

function keyFromPath(path: string): TabKey | undefined {
  if (path.startsWith('/find-your-car') || path === '/') return 'explore';
  if (path.startsWith('/profile/trips')) return 'trips';
  if (path.startsWith('/messages')) return 'messages';
  if (path.startsWith('/profile') || path.startsWith('/notifications') || path.startsWith('/u/')) return 'profile';
  return undefined;
}

/** Floating glass tab bar. Phones only (hidden at 768px and up unless `inline`). */
export default function TabBar({ activeKey, inline, messagesUnread, signedIn }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { unreadTotal } = useMessagingUnread();
  const authed = signedIn ?? isAuthenticated;
  const unread = messagesUnread ?? unreadTotal;
  const current = activeKey ?? keyFromPath(location.pathname);

  useEffect(() => {
    if (inline) return;
    const root = document.documentElement;
    root.classList.add('ryr-has-tabbar');
    return () => root.classList.remove('ryr-has-tabbar');
  }, [inline]);

  return (
    <nav className={cx('ui-tabbar', inline && 'ui-tabbar--inline')} aria-label="Primary">
      <div className="ui-tabbar__bar ui-glass">
        {TABS.map(({ key, label, to, Icon, auth }) => {
          const active = current === key;
          const badge = key === 'messages' ? formatUnreadBadge(unread) : null;
          const inner = (
            <>
              <span className="ui-tabbar__icon">
                <Icon />
                {badge ? (
                  <span className="ui-tabbar__badge" aria-hidden="true">
                    {badge}
                  </span>
                ) : null}
              </span>
              {active ? label : <span className="ui-sr-only">{label}</span>}
            </>
          );
          if (auth && !authed) {
            return (
              <button
                key={key}
                type="button"
                className="ui-tabbar__tab"
                onClick={() =>
                  navigate('/login', { state: withAuthBackground(location, { from: to }) })
                }
              >
                {inner}
              </button>
            );
          }
          return (
            <SmartLink
              key={key}
              href={to}
              className="ui-tabbar__tab"
              aria-current={active ? 'page' : undefined}
            >
              {inner}
            </SmartLink>
          );
        })}
      </div>
    </nav>
  );
}
