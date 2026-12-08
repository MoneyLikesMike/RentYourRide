import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ApiError } from '../../api/http';
import { getMe, type MeUser } from '../../api/users';
import { useAuth } from '../../auth/AuthContext';
import PageMeta from '../PageMeta';
import { BackIcon, Button, Note, PageShell, SideNav, Skeleton } from '../ui';
import { ACCOUNT_NAV } from './nav';

type AccountContextValue = {
  me: MeUser;
  setMe: (user: MeUser) => void;
  reload: () => Promise<void>;
};

const AccountContext = createContext<AccountContextValue | null>(null);

export function useAccount(): AccountContextValue {
  const ctx = useContext(AccountContext);
  if (!ctx) throw new Error('useAccount must be used inside AccountShell');
  return ctx;
}

type Props = {
  title: string;
  children: ReactNode;
};

/** Signed-in account pages: redesign header, side list, and phone tab bar. */
export default function AccountShell({ title, children }: Props) {
  const { isAuthenticated, applyMeUser } = useAuth();
  const location = useLocation();
  const [me, setMeState] = useState<MeUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const data = await getMe();
    setMeState(data);
    applyMeUser(data);
    setError(null);
  }, [applyMeUser]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await getMe();
        if (cancelled) return;
        setMeState(data);
        applyMeUser(data);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof ApiError ? 'We couldn’t load your account. Try again.' : 'We couldn’t load your account. Try again.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyMeUser, isAuthenticated, location.pathname]);

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  const setMe = (user: MeUser) => {
    setMeState(user);
    applyMeUser(user);
  };

  const path = location.pathname.replace(/\/$/, '') || '/';
  const isHub = path === '/profile';

  return (
    <PageShell tabBar pageBg={isHub ? 'page' : 'headerStrip'}>
      <PageMeta title={`${title} | Rent Your Ride`} noindex />
      <div className="acct-layout">
        <SideNav title="Account" label="Account" activePath={location.pathname} items={ACCOUNT_NAV} />
        <div className="acct-main">
          {!isHub ? (
            <Link to="/profile" className="acct-back acct-phone-only">
              <BackIcon size={16} /> Profile
            </Link>
          ) : null}
          {error && !me ? (
            <Note tone="error" title="Couldn’t load your account">
              <p>{error}</p>
              <Button onClick={() => void reload()}>Try again</Button>
            </Note>
          ) : null}
          {!me && !error ? (
            <div className="acct-loading" aria-busy="true" aria-live="polite">
              <Skeleton height={28} width="40%" />
              <Skeleton height={120} />
              <Skeleton height={180} />
            </div>
          ) : null}
          {me ? (
            <AccountContext.Provider value={{ me, setMe, reload }}>
              {children}
            </AccountContext.Provider>
          ) : null}
        </div>
      </div>
    </PageShell>
  );
}
