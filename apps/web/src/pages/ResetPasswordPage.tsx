import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../api/auth';
import { ApiError } from '../api/http';
import { PASSWORD_MIN, validatePassword } from '../auth/validation';
import AuthSurface from '../components/auth/AuthSurface';
import StatePage from '../components/auth/StatePage';
import PageMeta from '../components/PageMeta';
import { Button, Note, TextField } from '../components/ui';

/**
 * Completes password recovery from the email link
 * (`/reset-password?token=…`). Missing or expired links land on "Reset link expired".
 */
export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const token = useMemo(
    () => (params.get('token') || params.get('passwordRecoveryVerificationToken') || '').trim(),
    [params],
  );

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(!token);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const pwdErr = validatePassword(newPassword);
    setNewError(pwdErr ?? null);
    const matchErr = confirmPassword !== newPassword ? 'Passwords do not match' : undefined;
    setConfirmError(matchErr ?? null);
    if (pwdErr || matchErr) return;

    setLoading(true);
    try {
      await resetPassword(token, newPassword);
      setDone(true);
    } catch (err) {
      // A bad token is a 4xx; anything else (offline, 5xx) can be retried on this screen.
      if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
        setExpired(true);
      } else {
        setFormError(err instanceof Error ? err.message : 'Could not save your password. Try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <StatePage
        illustration="passwordChanged"
        title="Password changed"
        text="Use it next time you log in."
        actions={<Button onClick={() => navigate('/login', { replace: true })}>Done</Button>}
      />
    );
  }

  if (expired) {
    return (
      <StatePage
        illustration="resetLinkExpired"
        title="Reset link expired"
        text="Request a new one and use it soon after."
        actions={
          <>
            <Button onClick={() => navigate('/forgot-password')}>Send a new link</Button>
            <Button variant="secondary" onClick={() => navigate('/login')}>
              Back to log in
            </Button>
          </>
        }
      />
    );
  }

  return (
    <AuthSurface mode="page" title="Set a new password" subtitle={`Make it at least ${PASSWORD_MIN} characters.`}>
      <PageMeta title="Set a new password | Rent Your Ride" noindex />
      <form className="ui-auth__form" onSubmit={onSubmit} noValidate>
        <TextField
          label="New password"
          type="password"
          name="newPassword"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          hint={`At least ${PASSWORD_MIN} characters`}
          error={newError ?? undefined}
        />
        <TextField
          label="Confirm password"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={confirmError ?? undefined}
        />
        {formError ? <Note tone="error">{formError}</Note> : null}
        <Button type="submit" full loading={loading}>
          Save password
        </Button>
      </form>
      <p className="ui-auth__alt">
        <Link to="/login">Back to log in</Link>
      </p>
    </AuthSurface>
  );
}
