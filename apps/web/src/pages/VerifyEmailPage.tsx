import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { verifyEmailWithToken } from '../api/auth';
import { startEmailVerification } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import StatePage from '../components/auth/StatePage';
import { Button, Skeleton, useToast } from '../components/ui';

type Status = 'working' | 'success' | 'error';

/**
 * One-click email verification from the inbox link (`/verify-email?token=…`).
 * Works whether or not the person is signed in on this browser.
 */
export default function VerifyEmailPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const { isAuthenticated, refreshProfile } = useAuth();
  const [status, setStatus] = useState<Status>('working');

  const token = (params.get('token') || params.get('emailVerificationToken') || '').trim();

  useEffect(() => {
    if (!token) {
      setStatus('error');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await verifyEmailWithToken(token);
        if (cancelled) return;
        if (isAuthenticated) await refreshProfile();
        if (cancelled) return;
        setStatus('success');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
    // Verify once per token; auth changes mid-flight shouldn't re-run a one-time link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  if (status === 'working') {
    return (
      <StatePage
        title="Confirming your email…"
        text={<Skeleton height={14} width={180} />}
      />
    );
  }

  if (status === 'success') {
    return (
      <StatePage
        illustration="emailUpdated"
        title="Email confirmed"
        text="You’re all set."
        actions={
          <Button onClick={() => navigate(isAuthenticated ? '/' : '/login', { replace: true })}>
            {isAuthenticated ? 'Done' : 'Log in'}
          </Button>
        }
      />
    );
  }

  return (
    <StatePage
      illustration="linkExpired"
      title="That link expired"
      text="Links only work for a short time."
      actions={
        <Button
          onClick={async () => {
            if (!isAuthenticated) {
              navigate('/login', { state: { from: '/confirm-email' } });
              return;
            }
            try {
              await startEmailVerification();
              toast.show('We sent you a new link.');
            } catch {
              toast.show('Could not send a new link. Try again.', 'error');
            }
          }}
        >
          Send a new link
        </Button>
      }
    />
  );
}
