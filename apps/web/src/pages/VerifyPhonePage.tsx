import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/http';
import { finishPhoneVerification, startPhoneVerification } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import { consumePostAuthTarget } from '../auth/postAuth';
import AuthSurface from '../components/auth/AuthSurface';
import StatePage from '../components/auth/StatePage';
import { LAST_METHOD_KEY } from '../components/auth/useSocialSignIn';
import PageMeta from '../components/PageMeta';
import PhoneCountrySelect, {
  detectCountryFromE164,
  nationalFromE164,
} from '../components/PhoneCountrySelect';
import { Avatar, Button, CheckIcon, CodeInput, Note, TextField } from '../components/ui';
import { OTP_ALLOWED_COUNTRY_CODES } from '../data/otpAllowedCountries';
import {
  formatNationalPhone,
  formatPhoneForDisplay,
  placeholderForCountry,
  toE164,
} from '../utils/phoneFormat';

const RESEND_SECONDS = 30;

type Step = 'intro' | 'number' | 'code' | 'mismatch' | 'done';

/** +1 (204) 555-0142 for North American numbers, as on the boards. */
function displayPhone(e164: string, countryCode: string): string {
  const digits = e164.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+1 (${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return formatPhoneForDisplay(e164, countryCode) || e164;
}

function clock(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Last step of sign-up: verify the phone so hosts can reach the guest on trip day.
 * Everything else on the site waits for this (see AuthGate).
 */
export default function VerifyPhonePage() {
  const { user, isAuthenticated, refreshProfile, signOut } = useAuth();
  const navigate = useNavigate();

  const initial = detectCountryFromE164(null);
  const [countryCode, setCountryCode] = useState(initial.cca2);
  const [callingCode, setCallingCode] = useState(initial.callingCode);
  const [national, setNational] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  /** Came back later (no sign-up in this session): explain where they are first. */
  const cameBack = useRef(!sessionStorageHas('ryr.postAuthReturn')).current;
  const [step, setStep] = useState<Step>(cameBack ? 'intro' : 'number');
  const target = useRef<{ path: string; state?: unknown } | null>(null);

  useEffect(() => {
    if (seconds <= 0) return;
    const id = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [seconds]);

  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: '/verify-phone' }} />;
  if (step !== 'done' && user?.onboardingCompletedAt) {
    // Already verified (e.g. followed an old link): nothing to do here.
    const next = consumePostAuthTarget();
    return <Navigate to={next?.path ?? '/'} replace state={next?.state} />;
  }

  const e164 = toE164(national, countryCode, callingCode);

  const send = async () => {
    if (!national.trim()) {
      setError('Enter your phone number.');
      return;
    }
    setBusy('send');
    setError(null);
    setHint(null);
    try {
      const res = await startPhoneVerification(e164);
      setSentTo(displayPhone(e164, countryCode));
      setCode('');
      setSeconds(RESEND_SECONDS);
      if (res?.devCode) setHint(`Dev code: ${res.devCode}`);
      setStep('code');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Could not send code');
    } finally {
      setBusy(null);
    }
  };

  const verify = async (value = code) => {
    if (value.length !== 6 || busy === 'verify') return;
    setBusy('verify');
    setError(null);
    try {
      await finishPhoneVerification(value);
      target.current = consumePostAuthTarget();
      // Show the success step before the profile refresh flips onboardingCompletedAt.
      setStep('done');
      await refreshProfile();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : '';
      // An expired code reads differently from a wrong one.
      setError(/expired/i.test(message) ? message : null);
      setCode('');
      setStep('mismatch');
    } finally {
      setBusy(null);
    }
  };

  const finish = () => {
    const next = target.current;
    // Email sign-ups still need to confirm the address; Apple and Google arrive verified.
    if (user && !user.emailVerified) {
      navigate('/confirm-email', { replace: true, state: { next: next?.path } });
      return;
    }
    navigate(next?.path ?? '/', { replace: true, state: next?.state });
  };

  if (step === 'mismatch') {
    return (
      <StatePage
        illustration="codeMismatch"
        title="That code didn’t match"
        text={error ?? 'Check the text and try again.'}
        actions={
          <>
            <Button onClick={() => setStep('code')}>Try again</Button>
            <Button variant="secondary" onClick={() => void send()} loading={busy === 'send'}>
              Resend code
            </Button>
          </>
        }
      />
    );
  }

  if (step === 'done') {
    return (
      <StatePage
        illustration="phoneVerified"
        title="Phone verified"
        text={`Trip texts go to ${(sentTo || displayPhone(e164, countryCode)).replace(/^\+1 /, '')}.`}
        actions={<Button onClick={finish}>Done</Button>}
      />
    );
  }

  if (step === 'intro') {
    const method = (() => {
      try {
        return sessionStorage.getItem(LAST_METHOD_KEY);
      } catch {
        return null;
      }
    })();
    return (
      <AuthSurface
        mode="page"
        title="Let’s finish signing up"
        subtitle="Your account is made. Verify your phone so hosts can reach you on trip day."
      >
        <PageMeta title="Finish signing up | Rent Your Ride" noindex />
        <ul className="ui-auth__steps">
          <li className="ui-auth__step">
            <span className="ui-auth__step-dot">
              <CheckIcon size={18} />
            </span>
            <span className="ui-auth__step-text">
              <span className="ui-auth__step-title">Account created</span>
              <span className="ui-auth__step-sub">
                {method === 'apple' || method === 'google'
                  ? `Signed in with ${method === 'apple' ? 'Apple' : 'Google'}`
                  : user?.email}
              </span>
            </span>
            <Avatar name={user?.firstName ?? user?.email ?? ''} size={36} />
          </li>
          <li className="ui-auth__step">
            <span className="ui-auth__step-dot ui-auth__step-dot--todo">2</span>
            <span className="ui-auth__step-text">
              <span className="ui-auth__step-title">Verify your phone</span>
              <span className="ui-auth__step-sub">A 6-digit code by text</span>
            </span>
          </li>
        </ul>
        <div className="ui-auth__stack">
          <Button full onClick={() => setStep('number')}>
            Verify my phone
          </Button>
          <Button variant="secondary" full onClick={signOut}>
            Log out
          </Button>
        </div>
      </AuthSurface>
    );
  }

  if (step === 'number') {
    return (
      <AuthSurface
        mode="page"
        title="Verify your phone"
        subtitle="We’ll text you a 6-digit code so hosts can reach you on trip day."
      >
        <PageMeta title="Verify your phone | Rent Your Ride" noindex />
        <form
          className="ui-auth__form"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <div className="ui-auth__phone">
            <PhoneCountrySelect
              countryCode={countryCode}
              callingCode={callingCode}
              allowedCca2={OTP_ALLOWED_COUNTRY_CODES}
              onChange={(c) => {
                setCountryCode(c.cca2);
                setCallingCode(c.callingCode);
                setNational((prev) => formatNationalPhone(nationalFromE164(prev, c.callingCode), c.cca2));
              }}
            />
            <TextField
              label="Mobile phone"
              value={national}
              onChange={(e) => setNational(formatNationalPhone(e.target.value, countryCode))}
              placeholder={placeholderForCountry(countryCode)}
              inputMode="tel"
              autoComplete="tel-national"
              autoFocus
            />
          </div>
          {error ? <Note tone="error">{error}</Note> : null}
          <Button type="submit" full loading={busy === 'send'}>
            Send code
          </Button>
        </form>
        <p className="ui-auth__alt">
          <button type="button" className="ui-auth__link" onClick={signOut}>
            Log out
          </button>
        </p>
      </AuthSurface>
    );
  }

  return (
    <AuthSurface
      mode="page"
      title="Verify your phone"
      subtitle={`We texted a code to ${sentTo}.`}
    >
      <PageMeta title="Verify your phone | Rent Your Ride" noindex />
      <form
        className="ui-auth__form"
        onSubmit={(e) => {
          e.preventDefault();
          void verify();
        }}
      >
        <CodeInput
          value={code}
          onChange={(v) => {
            setCode(v);
            setError(null);
          }}
          onComplete={(v) => void verify(v)}
          autoFocus
          disabled={busy === 'verify'}
        />
        {hint ? <Note>{hint}</Note> : null}
        {error ? <Note tone="error">{error}</Note> : null}
        <p className="ui-auth__timer ui-auth__timer--center">
          {seconds > 0 ? (
            `Resend in ${clock(seconds)}`
          ) : (
            <button type="button" className="ui-auth__link" onClick={() => void send()} disabled={busy === 'send'}>
              Resend code
            </button>
          )}
        </p>
        <Button type="submit" full loading={busy === 'verify'} disabled={code.length !== 6}>
          Verify and continue
        </Button>
      </form>
      <p className="ui-auth__alt">
        <button type="button" className="ui-auth__link" onClick={() => setStep('number')}>
          Change number
        </button>
      </p>
    </AuthSurface>
  );
}

function sessionStorageHas(key: string): boolean {
  try {
    return sessionStorage.getItem(key) != null;
  } catch {
    return false;
  }
}
