import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { withAuthBackground } from '../../auth/authModal';
import { useMessagingUnread } from '../../auth/MessagingUnreadContext';
import LogoutDialog from '../account/LogoutDialog';
import HeaderBell from '../HeaderBell';
import Avatar from './Avatar';
import Button from './Button';
import IconButton from './IconButton';
import Logo from './Logo';
import SmartLink from './SmartLink';
import { MessagesIcon } from './icons';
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
  {
    label: 'Host your ride',
    to: '/host',
    match: ['/host', '/hosting', '/list-your-ride', '/profile/list-your-ride'],
  },
] as const;

const MENU = [
  { label: 'Profile', to: '/profile' },
  { label: 'Trips', to: '/profile/trips' },
  { label: 'Your rides', to: '/hosting' },
  { label: 'Favourites', to: '/profile/favourites' },
  { label: 'Payments', to: '/profile/payments' },
  { label: 'Travel credit', to: '/profile/credit' },
  { label: 'Invite friends', to: '/profile/invite' },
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
  const { isAuthenticated, user } = useAuth();
  const { unreadTotal } = useMessagingUnread();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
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
              const href =
                item.label === 'Host your ride' && authed ? '/hosting' : item.to;
              const active = item.match.some((m) => path === m || path.startsWith(`${m}/`));
              /* Trips + Host: dark active pill. Explore keeps the light fill pill. */
              const solidActive = active && item.label !== 'Explore';
              return (
                <SmartLink
                  key={item.to}
                  href={href}
                  className={cx(
                    'ui-header__link',
                    active && 'ui-header__link--active',
                    solidActive && 'ui-header__link--solid',
                  )}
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
                <HeaderBell
                  previewUnread={
                    notificationsUnread === undefined ? undefined : notificationsUnread
                  }
                />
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
                          setLogoutOpen(true);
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
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </header>
  );
}
