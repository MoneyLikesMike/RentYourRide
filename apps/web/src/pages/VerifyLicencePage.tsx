import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  abandonDiditLicenseSession,
  createDiditLicenseSession,
  DIDIT_RETURN_PATH_KEY,
  DIDIT_RETURN_STATE_KEY,
  diditWebCallbackUrl,
} from '../api/didit';
import { ApiError } from '../api/http';
import { getMe, startEmailVerification, type MeUser } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import AuthSurface from '../components/auth/AuthSurface';
import PageMeta from '../components/PageMeta';
import { Button, ListGroup, ListRow, Note, Pill } from '../components/ui';
import { CheckIcon } from '../components/ui/icons';
import { formatPhoneForDisplay } from '../utils/phoneFormat';

type LocationState = { from?: string; fromState?: unknown } | null;

const ShieldIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);
const rowIcon = (children: JSX.Element) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

/** Only ever send people back to a page on this site. */
function safeInternalPath(path: string | null | undefined): string {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : '/';
}

/**
 * First booking: one quick check before the first trip (WebVerify). Licence check stays on the
 * existing Didit integration; this page is the screen before it. Email and phone show their state.
 */
export default function VerifyLicencePage() {
  const { user, isAuthenticated, applyMeUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const nav = (location.state as LocationState) ?? null;
  const next = safeInternalPath(nav?.from ?? new URLSearchParams(location.search).get('next'));

  const [me, setMe] = useState<MeUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const profile = await getMe();
        if (cancelled) return;
        setMe(profile);
        applyMeUser(profile);
      } catch {
        /* the page still works from the stored profile */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, applyMeUser]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  const profile = me ?? user;
  const licenceOk = !!profile?.licenseVerified;
  const status = (me?.licenseVerificationStatus || '').trim();
  const inReview = !licenceOk && status === 'pending_review';
  const retry = !licenceOk && (status === 'in_progress' || status === 'awaiting_user');
  const emailOk = !!profile?.emailVerified;
  const phoneOk = !!profile?.phoneVerified;
  const allDone = licenceOk && emailOk && phoneOk;

  const startDidit = async () => {
    if (inReview) {
      navigate('/didit/callback');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (retry) {
        try {
          await abandonDiditLicenseSession();
        } catch {
          /* still attempt a new session */
        }
      }
      sessionStorage.setItem(DIDIT_RETURN_PATH_KEY, next);
      if (nav?.fromState !== undefined) {
        sessionStorage.setItem(DIDIT_RETURN_STATE_KEY, JSON.stringify(nav.fromState));
      } else {
        sessionStorage.removeItem(DIDIT_RETURN_STATE_KEY);
      }
      const session = await createDiditLicenseSession(diditWebCallbackUrl());
      if (!session?.url) throw new Error('Could not start the check.');
      window.location.assign(session.url);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Could not start the check. Try again.',
      );
      setBusy(false);
    }
  };

  const resendEmail = async () => {
    setResending(true);
    setError(null);
    try {
      await startEmailVerification();
      setResent(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the link. Try again.');
    } finally {
      setResending(false);
    }
  };

  const cta = allDone
    ? 'Continue'
    : inReview
      ? 'View check status'
      : retry
        ? 'Try the check again'
        : 'Verify my licence';

  return (
    <AuthSurface
      mode="page"
      wide
      title={allDone ? 'You’re ready for your first trip' : 'One quick check before your first trip'}
      subtitle={
        allDone
          ? 'Everything is verified. Your booking is saved.'
          : 'Hosts hand keys only to verified guests. You do this once.'
      }
    >
      <PageMeta title="Licence check | Rent Your Ride" noindex />

      {allDone ? null : (
        <div className="ui-idcheck" aria-hidden="true">
          <div className="ui-idcheck__card">
            <div className="ui-idcheck__face ui-idcheck__face--front">
              <span className="ui-idcheck__photo" />
              <span className="ui-idcheck__lines">
                <span />
                <span />
                <span />
                <span />
              </span>
              <b>FRONT</b>
            </div>
            <div className="ui-idcheck__face ui-idcheck__face--back">
              <span className="ui-idcheck__bars" />
              <b>BACK</b>
            </div>
          </div>
          <div className="ui-idcheck__frame">
            <i className="ui-idcheck__corner ui-idcheck__corner--tl" />
            <i className="ui-idcheck__corner ui-idcheck__corner--tr" />
            <i className="ui-idcheck__corner ui-idcheck__corner--bl" />
            <i className="ui-idcheck__corner ui-idcheck__corner--br" />
            <span className="ui-idcheck__scan" />
          </div>
        </div>
      )}

      {error ? <Note tone="error">{error}</Note> : null}

      <ListGroup>
        <ListRow
          icon={rowIcon(
            <>
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <circle cx="9" cy="12" r="2.5" />
              <path d="M14 10h4M14 14h3" />
            </>,
          )}
          title="Driver’s licence"
          sub={
            licenceOk
              ? 'Verified'
              : inReview
                ? 'We’re reviewing it. We’ll email you.'
                : 'Quick secure check · about 1 min'
          }
          right={
            licenceOk ? (
              <CheckIcon size={20} />
            ) : inReview ? (
              <Pill tone="yellow">In review</Pill>
            ) : (
              <Pill tone="yellow">1 min</Pill>
            )
          }
          chevron={!licenceOk}
          onClick={
            licenceOk
              ? undefined
              : inReview
                ? () => navigate('/licence-under-review', { state: nav ?? undefined })
                : () => void startDidit()
          }
        />
        <ListRow
          icon={rowIcon(
            <>
              <rect x="3" y="5" width="18" height="14" rx="3" />
              <path d="M4 7l8 6 8-6" />
            </>,
          )}
          title="Email"
          sub={emailOk ? profile?.email : `Tap the link we sent to ${profile?.email ?? 'your email'}`}
          right={
            emailOk ? (
              <CheckIcon size={20} />
            ) : (
              <Button variant="secondary" size="sm" loading={resending} disabled={resent} onClick={() => void resendEmail()}>
                {resent ? 'Sent' : 'Resend'}
              </Button>
            )
          }
        />
        <ListRow
          icon={rowIcon(
            <>
              <rect x="7" y="3" width="10" height="18" rx="3" />
              <path d="M11 18h2" />
            </>,
          )}
          title="Phone number"
          sub={profile?.phone ? formatPhoneForDisplay(profile.phone, 'CA') || profile.phone : 'Add your number'}
          right={phoneOk ? <CheckIcon size={20} /> : <Pill tone="yellow">To do</Pill>}
          chevron={!phoneOk}
          onClick={phoneOk ? undefined : () => navigate('/verify-phone', { state: { next: `${location.pathname}${location.search}` } })}
        />
      </ListGroup>

      <Button
        full
        icon={<ShieldIcon />}
        loading={busy}
        className="ui-idcheck__go"
        onClick={() => {
          if (licenceOk) navigate(next, { replace: true, state: nav?.fromState });
          else void startDidit();
        }}
      >
        {cta}
      </Button>

      <p className="ui-idcheck__fine">
        <ShieldIcon size={14} /> Secure ID check by Didit. You can finish on this computer or your phone, and your booking stays saved.
      </p>
    </AuthSurface>
  );
}
