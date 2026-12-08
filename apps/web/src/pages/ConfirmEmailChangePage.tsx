import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { confirmEmailChange } from '../api/auth';
import type { MeUser } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import StatePage from '../components/auth/StatePage';
import { Button } from '../components/ui';

type Status = 'ready' | 'working' | 'success' | 'error';

/**
 * Email-change confirmation from the inbox link.
 * Confirm applies the new email, then stays on the website.
 */
export default function ConfirmEmailChangePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { isAuthenticated, applyMeUser, refreshProfile } = useAuth();
  const [status, setStatus] = useState<Status>('ready');
  const [newEmail, setNewEmail] = useState<string | null>(null);

  const token = useMemo(
    () => (params.get('token') || params.get('emailChangeToken') || '').trim(),
    [params],
  );

  useEffect(() => {
    if (!token) setStatus('error');
  }, [token]);

  const onConfirm = useCallback(async () => {
    if (!token || status === 'working') return;
    setStatus('working');
    try {
      const result = await confirmEmailChange(token);
      const user = result?.user as MeUser | undefined;
      setNewEmail(user?.email ?? null);
      if (user && isAuthenticated) {
        applyMeUser(user);
        await refreshProfile().catch(() => null);
      }
      setStatus('success');
    } catch {
      setStatus('error');
    }
  }, [applyMeUser, isAuthenticated, refreshProfile, status, token]);

  if (status === 'success') {
    return (
      <StatePage
        illustration="emailUpdated"
        title="Email updated"
        text={newEmail ? `We’ll use ${newEmail} from now on.` : 'We’ll use your new email from now on.'}
        actions={
          <Button onClick={() => navigate(isAuthenticated ? '/profile/security' : '/login', { replace: true })}>
            Done
          </Button>
        }
      />
    );
  }

  if (status === 'error') {
    return (
      <StatePage
        illustration="linkExpired"
        title="That link expired"
        text="Links only work for a short time."
        actions={
          <Button onClick={() => navigate(isAuthenticated ? '/profile/security' : '/login')}>
            Send a new link
          </Button>
        }
      />
    );
  }

  return (
    <StatePage
      illustration="newEmail"
      title="Confirm your new email"
      text="Confirm to finish updating your email address."
      actions={
        <Button loading={status === 'working'} onClick={() => void onConfirm()}>
          Confirm
        </Button>
      }
    />
  );
}
