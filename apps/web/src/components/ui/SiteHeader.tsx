import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { withAuthBackground } from '../../auth/authModal';
import { useMessagingUnread } from '../../auth/MessagingUnreadContext';
import Avatar from './Avatar';
import Button from './Button';
import IconButton from './IconButton';
import Logo from './Logo';
import SmartLink from './SmartLink';
import { BellIcon, MessagesIcon } from './icons';
import { cx } from './cx';

type Props = {
  /** "hero" = dark glass with white text, for use over a photo or gradient. */
  tone?: 'default' | 'hero';
  /** Force the signed-in / signed-out layout (used by /dev/ui). Default: follow auth. */
  signedIn?: boolean;
  /**
   * Shows the bell with an unread dot. Left out, the bell is hidden: it has no inbox to open until
   * the notifications inbox is built.
   */
  notificationsUnread?: boolean;
  /** Override the unread message count (otherwise from MessagingUnreadContext). */
  messagesUnread?: number;
  /** Override the highlighted nav item (otherwise from the current path). */
  activePath?: string;
  /** Preview only: don't make the bar sticky. */
  static?: boolean;
};

const NAV = [
  { label: 'Explore', to: '/find-your-car', match: ['/find-your-car'] },
  { label: 'Trips', to: '/profile/trips', match: ['/profile/trips'] },
  { label: 'Host your ride', to: '/host', match: ['/host', '/profile/list-your-ride', '/list-your-ride'] },
] as const;

const MENU = [
  { label: 'Profile', to: '/profile/overview' },
  { label: 'Trips', to: '/profile/trips' },
  { label: 'Your rides', to: '/profile/your-rides' },
  { label: 'Favourites', to: '/profile/favourites' },
  { label: 'Payment information', to: '/profile/payment-information' },
  { label: 'Referrals and credits', to: '/profile/referrals-credits' },
] as const;

/** Floating glass capsule. Signed out: Log in + Sign up. Signed in: bell, messages, avatar menu. */
export default function SiteHeader({
  tone = 'default',
  signedIn,
  notificationsUnread,
  messagesUnread,
  activePath,
  static: isStatic,
}: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user, signOut } = useAuth();
  const { unreadTotal } = useMessagingUnread();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const authed = signedIn ?? isAuthenticated;
  const unread = messagesUnread ?? unreadTotal;
  const path = activePath ?? location.pathname;
  const authState = withAuthBackground(location);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <header
      className={cx('ui-header', tone === 'hero' && 'ui-header--hero', isStatic && 'ui-header--static')}
    >
      <div className="ui-header__inner">
        <div className="ui-header__bar ui-glass">
          <Logo tone={tone === 'hero' ? 'white' : 'auto'} />
          <nav className="ui-header__nav" aria-label="Main">
            {NAV.map((item) => {
              const active = item.match.some((m) => path === m || path.startsWith(`${m}/`));
              return (
                <SmartLink
                  key={item.to}
                  href={item.to}
                  className={cx('ui-header__link', active && 'ui-header__link--active')}
                  aria-current={active ? 'page' : undefined}
                >
                  {item.label}
                </SmartLink>
              );
            })}
          </nav>
          <div className="ui-header__actions">
            {authed ? (
              <>
                {notificationsUnread !== undefined ? (
                  <IconButton
                    plain
                    label="Notifications"
                    href="/profile/notifications"
                    badge={!!notificationsUnread}
                    className="ui-header__icon"
                  >
                    <BellIcon />
                  </IconButton>
                ) : null}
                <IconButton
                  plain
                  label={unread > 0 ? `Messages, ${unread} unread` : 'Messages'}
                  href="/messages"
                  badge={unread > 0 ? unread : false}
                  className="ui-header__icon ui-header__messages"
                >
                  <MessagesIcon />
                </IconButton>
                <div className="ui-header__menu" ref={menuRef}>
                  <button
                    type="button"
                    className="ui-header__avatar"
                    aria-label="Account menu"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    onClick={() => setMenuOpen((v) => !v)}
                  >
                    <Avatar
                      url={user?.avatarUrl}
                      firstName={user?.firstName ?? 'Alex'}
                      lastName={user?.lastName ?? 'Guest'}
                      size={40}
                    />
                  </button>
                  {menuOpen ? (
                    <div className="ui-header__panel" role="menu">
                      {MENU.map((m) => (
                        <SmartLink
                          key={m.to}
                          href={m.to}
                          className="ui-header__item"
                          role="menuitem"
                        >
                          {m.label}
                        </SmartLink>
                      ))}
                      <button
                        type="button"
                        role="menuitem"
                        className="ui-header__item ui-header__item--out"
                        onClick={() => {
                          setMenuOpen(false);
                          signOut();
                          navigate('/');
                        }}
                      >
                        Log out
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <SmartLink href="/login" state={authState} className="ui-header__login">
                  Log in
                </SmartLink>
                <Button href="/signup" size="sm" className="press">
                  Sign up
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
