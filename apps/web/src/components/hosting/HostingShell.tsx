import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { getMe, type MeUser } from '../../api/users';
import { useAuth } from '../../auth/AuthContext';
import PageMeta from '../PageMeta';
import { BackIcon, Button, Note, PageShell, SideNav, Skeleton } from '../ui';
import { HOSTING_NAV } from './nav';

type HostingContextValue = {
  me: MeUser;
  setMe: (user: MeUser) => void;
  reload: () => Promise<void>;
};

const HostingContext = createContext<HostingContextValue | null>(null);

export function useHosting(): HostingContextValue {
  const ctx = useContext(HostingContext);
  if (!ctx) throw new Error('useHosting must be used inside HostingShell');
  return ctx;
}

type Props = {
  title: string;
  children: ReactNode;
};

/** Signed-in hosting pages: redesign header + hosting side list. */
export default function HostingShell({ title, children }: Props) {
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
      } catch {
        if (cancelled) return;
        setError('We couldn’t load your account. Try again.');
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
  const isHub = path === '/hosting';

  return (
    <PageShell tabBar pageBg="headerStrip">
      <PageMeta title={`${title} | Rent Your Ride`} noindex />
      <div className="acct-layout host-layout">
        <SideNav title="Hosting" label="Hosting" activePath={location.pathname} items={HOSTING_NAV} />
        <div className="acct-main">
          {!isHub ? (
            <Link to="/hosting" className="acct-back acct-phone-only">
              <BackIcon size={16} /> Your rides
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
            <HostingContext.Provider value={{ me, setMe, reload }}>
              {children}
            </HostingContext.Provider>
          ) : null}
        </div>
      </div>
    </PageShell>
  );
}
