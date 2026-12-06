import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/http';
import { withAuthBackground, type AuthLocationState } from '../auth/authModal';
import { useAuth } from '../auth/AuthContext';
import { locationToTarget, rememberPostAuthTarget } from '../auth/postAuth';
import { storeReferralCode } from '../auth/referral';
import { validateEmail, validatePassword, validateRequired, PASSWORD_MIN } from '../auth/validation';
import AuthSurface from '../components/auth/AuthSurface';
import SocialButtons from '../components/auth/SocialButtons';
import TermsLabel from '../components/auth/TermsLabel';
import { LAST_METHOD_KEY, useSocialSignIn } from '../components/auth/useSocialSignIn';
import PageMeta from '../components/PageMeta';
import { Button, Checkbox, Note, TextField } from '../components/ui';

export default function SignupPage() {
  const { isAuthenticated, signUp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const authState = (location.state as AuthLocationState | null) ?? {};
  const background = authState.backgroundLocation;
  const mode = background ? 'dialog' : 'page';

  /** From a booking or favourite we first offer the quick choices, then the email form. */
  const [step, setStep] = useState<'choose' | 'form'>(background ? 'choose' : 'form');
  const [email, setEmail] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const social = useSocialSignIn();
  const busy = loading || social.busy;

  const ref = params.get('ref') || params.get('code');
  useEffect(() => {
    if (ref) storeReferralCode(ref);
  }, [ref]);

  /** Where the person goes once sign-up, including phone verification, is finished. */
  const returnTarget = () => {
    if (background) {
      return {
        path: `${background.pathname}${background.search}${background.hash}`,
        state: background.state ?? undefined,
      };
    }
    if (authState.from) return { path: authState.from, state: undefined };
    return locationToTarget({ pathname: '/', search: '', hash: '', state: null });
  };

  const closeSignup = () => {
    if (background) {
      navigate(`${background.pathname}${background.search}${background.hash}`, {
        replace: true,
        state: background.state,
      });
      return;
    }
    navigate('/', { replace: true });
  };

  if (isAuthenticated) {
    // The sign-up gate sends people who still need to verify their phone to /verify-phone.
    const target = returnTarget();
    return <Navigate to={target.path} replace state={target.state} />;
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    social.setError(null);

    const errors: Record<string, string> = {};
    const emailErr = validateEmail(email.trim(), { rejectTypos: true });
    const firstErr = validateRequired(firstName, 'First name');
    const lastErr = validateRequired(lastName, 'Last name');
    const passwordErr = validatePassword(password);
    if (emailErr) errors.email = emailErr;
    if (firstErr) errors.firstName = firstErr;
    if (lastErr) errors.lastName = lastErr;
    if (passwordErr) errors.password = passwordErr;
    setFieldErrors(errors);
    if (Object.keys(errors).length || !agreed) return;

    setLoading(true);
    try {
      rememberPostAuthTarget(returnTarget());
      await signUp({
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
      try {
        sessionStorage.setItem(LAST_METHOD_KEY, 'email');
      } catch {
        /* private mode */
      }
    } catch (err) {
      rememberPostAuthTarget(null);
      setFormError(
        err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Sign up failed',
      );
    } finally {
      setLoading(false);
    }
  };

  const withTarget = (fn: () => Promise<void>) => () => {
    rememberPostAuthTarget(returnTarget());
    return fn();
  };

  const error = formError ?? social.error;
  const socialButtons = (
    <SocialButtons
      onApple={withTarget(social.apple)}
      onGoogle={withTarget(social.google)}
      appleBusy={social.appleBusy}
      googleBusy={social.googleBusy}
      disabled={busy}
    />
  );
  const loginLink = (
    <p className="ui-auth__alt">
      Already have an account?{' '}
      <Link to="/login" state={withAuthBackground(location, { from: authState.from })}>
        Log in
      </Link>
    </p>
  );

  if (step === 'choose') {
    return (
      <AuthSurface
        mode={mode}
        onClose={closeSignup}
        title="Create an account to book"
        subtitle="Book rides, save favourites and message hosts. It takes less than a minute, and we’ll bring you right back to this ride."
      >
        <PageMeta title="Sign up | Rent Your Ride" noindex />
        {error ? <Note tone="error">{error}</Note> : null}
        <div className="ui-auth__stack">
          <SocialButtons
            onApple={withTarget(social.apple)}
            onGoogle={withTarget(social.google)}
            appleBusy={social.appleBusy}
            googleBusy={social.googleBusy}
            disabled={busy}
          />
          <Button variant="secondary" full onClick={() => setStep('form')} disabled={busy}>
            Continue with email
          </Button>
        </div>
        {loginLink}
      </AuthSurface>
    );
  }

  return (
    <AuthSurface
      mode={mode}
      onClose={closeSignup}
      title="Create your account"
      subtitle="Takes less than a minute."
    >
      <PageMeta title="Sign up | Rent Your Ride" noindex />
      {socialButtons}
      <div className="ui-auth__or">or</div>
      <form className="ui-auth__form" onSubmit={onSubmit} noValidate>
        <div className="ui-auth__names">
          <TextField
            label="First name"
            name="firstName"
            autoComplete="given-name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            error={fieldErrors.firstName}
          />
          <TextField
            label="Last name"
            name="lastName"
            autoComplete="family-name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            error={fieldErrors.lastName}
          />
        </div>
        <p className="ui-auth__fine ui-auth__fine--left">
          Exactly as it appears on your driver’s licence.
        </p>
        <TextField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <TextField
          label="Password"
          type="password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={`At least ${PASSWORD_MIN} characters`}
          error={fieldErrors.password}
        />
        <Checkbox checked={agreed} onChange={setAgreed}>
          <TermsLabel />
        </Checkbox>

        {error ? <Note tone="error">{error}</Note> : null}

        <Button type="submit" full loading={loading} disabled={busy || !agreed}>
          Continue
        </Button>
      </form>
      {loginLink}
    </AuthSurface>
  );
}
