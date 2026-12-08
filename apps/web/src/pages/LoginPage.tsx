import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/http';
import { withAuthBackground, type AuthLocationState } from '../auth/authModal';
import { useAuth } from '../auth/AuthContext';
import { validateEmail, validateLoginPassword } from '../auth/validation';
import AuthSurface from '../components/auth/AuthSurface';
import SocialButtons from '../components/auth/SocialButtons';
import { LAST_METHOD_KEY, useSocialSignIn } from '../components/auth/useSocialSignIn';
import PageMeta from '../components/PageMeta';
import { Button, Note, TextField, useToast } from '../components/ui';

/** Only ever send people back to a page on this site. */
function safeInternalPath(path: string | null | undefined): string | null {
  return path && path.startsWith('/') && !path.startsWith('//') ? path : null;
}

export default function LoginPage() {
  const { isAuthenticated, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const loginReturn = (location.state as AuthLocationState | null) ?? {};
  const nextParam = safeInternalPath(new URLSearchParams(location.search).get('next'));
  const from = safeInternalPath(loginReturn.from) ?? nextParam ?? '/';
  const returnState = loginReturn.checkout ?? loginReturn.listingDetail;
  const background = loginReturn.backgroundLocation;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const social = useSocialSignIn();

  const busy = loading || social.busy;

  const closeLogin = () => {
    if (background) {
      navigate(`${background.pathname}${background.search}${background.hash}`, {
        replace: true,
        state: background.state,
      });
      return;
    }
    if (loginReturn.from) {
      navigate(from, { replace: true, state: returnState ?? undefined });
      return;
    }
    navigate('/', { replace: true });
  };

  if (isAuthenticated) {
    return <Navigate to={from} replace state={returnState ?? undefined} />;
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    social.setError(null);

    const errors: Record<string, string> = {};
    const emailErr = validateEmail(email.trim());
    const passwordErr = validateLoginPassword(password);
    if (emailErr) errors.email = emailErr;
    if (passwordErr) errors.password = passwordErr;
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setLoading(true);
    try {
      const result = await signIn(email.trim(), password);
      try {
        sessionStorage.setItem(LAST_METHOD_KEY, 'email');
      } catch {
        /* private mode */
      }
      if (result?.deletionCancelled) {
        toast.show(
          'Signing in cancelled your scheduled account deletion. Your account is active again.',
        );
      }
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Log in failed',
      );
    } finally {
      setLoading(false);
    }
  };

  const error = formError ?? social.error;

  return (
    <AuthSurface
      mode={background ? 'dialog' : 'page'}
      onClose={closeLogin}
      title="Welcome back"
      subtitle={loginReturn.prompt ?? 'Log in to pick up where you left off.'}
    >
      <PageMeta title="Log in | Rent Your Ride" noindex />
      <SocialButtons
        onApple={social.apple}
        onGoogle={social.google}
        appleBusy={social.appleBusy}
        googleBusy={social.googleBusy}
        disabled={busy}
      />

      <div className="ui-auth__or">or</div>

      <form className="ui-auth__form" onSubmit={onSubmit} noValidate>
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <TextField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />
        <div className="ui-auth__row">
          <Link className="ui-auth__link" to="/forgot-password">
            Forgot password?
          </Link>
        </div>

        {error ? <Note tone="error">{error}</Note> : null}

        <Button type="submit" full loading={loading} disabled={busy}>
          Log in
        </Button>
      </form>

      <p className="ui-auth__alt">
        New here?{' '}
        <Link to="/signup" state={withAuthBackground(location, { from: loginReturn.from })}>
          Create an account
        </Link>
      </p>
    </AuthSurface>
  );
}
