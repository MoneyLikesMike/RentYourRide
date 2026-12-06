import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { forgotPassword } from '../api/auth';
import { ApiError } from '../api/http';
import { validateEmail } from '../auth/validation';
import AuthSurface from '../components/auth/AuthSurface';
import StatePage from '../components/auth/StatePage';
import PageMeta from '../components/PageMeta';
import { Button, Note, TextField, useToast } from '../components/ui';

const RESEND_SECONDS = 30;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const send = async (address: string, resend = false) => {
    setFormError(null);
    setLoading(true);
    try {
      await forgotPassword(address);
      setSentTo(address);
      setWait(RESEND_SECONDS);
      if (resend) toast.show('Link sent again.');
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Request failed',
      );
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const address = email.trim();
    const emailErr = validateEmail(address);
    setFieldError(emailErr ?? null);
    if (emailErr) return;
    await send(address);
  };

  if (sentTo) {
    return (
      <StatePage
        illustration="authCheckInbox"
        title="Check your inbox"
        text={
          <>
            We sent a reset link to {sentTo}. If an account exists for it, the email will arrive in a
            minute.
          </>
        }
        actions={
          <>
            <Button onClick={() => navigate('/login')}>Back to log in</Button>
            <Button
              variant="secondary"
              loading={loading}
              disabled={wait > 0}
              onClick={() => void send(sentTo, true)}
            >
              {wait > 0 ? `Resend in 0:${String(wait).padStart(2, '0')}` : 'Resend link'}
            </Button>
          </>
        }
      />
    );
  }

  return (
    <AuthSurface mode="page" illustration="forgotPassword" centered title="Forgot your password?" subtitle="We’ll email you a reset link.">
      <PageMeta title="Reset your password | Rent Your Ride" noindex />
      <form className="ui-auth__form" onSubmit={onSubmit} noValidate>
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldError ?? undefined}
        />
        {formError ? <Note tone="error">{formError}</Note> : null}
        <Button type="submit" full loading={loading}>
          Send link
        </Button>
      </form>
      <p className="ui-auth__alt">
        <Link to="/login">Back to log in</Link>
      </p>
    </AuthSurface>
  );
}
