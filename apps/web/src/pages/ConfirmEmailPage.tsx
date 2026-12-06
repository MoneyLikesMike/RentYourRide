import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/http';
import { startEmailVerification } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import StatePage from '../components/auth/StatePage';
import { Button, Note } from '../components/ui';

const RESEND_SECONDS = 30;

/** After phone verification: ask for the email link. Browsing isn't blocked while waiting. */
export default function ConfirmEmailPage() {
  const { user, isAuthenticated, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const next = (location.state as { next?: string } | null)?.next;
  const [wait, setWait] = useState(RESEND_SECONDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  // Pick up the confirmation if the link was opened in another tab.
  useEffect(() => {
    const onFocus = () => void refreshProfile().catch(() => null);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshProfile]);

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: '/confirm-email' }} />;
  if (user?.emailVerified) return <Navigate to={next ?? '/'} replace />;

  const resend = async () => {
    setBusy(true);
    setError(null);
    try {
      await startEmailVerification();
      setWait(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the link. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StatePage
      illustration="confirmEmail"
      title="Confirm your email"
      text={
        <>
          Tap the link we sent to {user?.email}. You can keep browsing while you wait.
        </>
      }
      actions={
        <>
          <Button href="mailto:">Open my email</Button>
          <Button variant="secondary" loading={busy} disabled={wait > 0} onClick={() => void resend()}>
            {wait > 0 ? `Resend in 0:${String(wait).padStart(2, '0')}` : 'Resend link'}
          </Button>
          <div style={{ flexBasis: '100%' }}>
            {error ? <Note tone="error">{error}</Note> : null}
          </div>
          <Button variant="link" onClick={() => navigate('/profile/contact-information')}>
            Wrong address? Change it
          </Button>
        </>
      }
    />
  );
}
