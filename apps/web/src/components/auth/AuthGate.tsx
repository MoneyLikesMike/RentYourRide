import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { SESSION_CLEARED_EVENT } from '../../api/storage';
import { AppleLogoIcon, Button, Checkbox, Dialog, GoogleLogoIcon, Note } from '../ui';
import { LAST_METHOD_KEY } from './useSocialSignIn';
import TermsLabel from './TermsLabel';

/** Pages that must stay reachable while sign-up is unfinished. */
const EXEMPT_PREFIXES = [
  '/verify-phone',
  '/confirm-email',
  '/terms-conditions',
  '/didit/callback',
  '/reset-password',
  '/verify-email',
  '/confirm-email-change',
  '/session-expired',
  '/studio',
  '/dev/',
];

/** Paths that need a signed-in person; losing the session there shows "Please log in again". */
const PRIVATE_PREFIXES = ['/profile', '/messages'];

/**
 * Account gates for signed-in people:
 *  1. Terms of Service and Privacy Policy must be accepted (Apple and Google first sign-in).
 *  2. Sign-up isn't finished until the phone is verified, so everything else waits for /verify-phone.
 *  3. A session that can't be renewed explains itself instead of silently dropping to the home page.
 */
export default function AuthGate() {
  const { user, isAuthenticated, acceptTerms, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  useEffect(() => {
    const onCleared = () => {
      let expired = false;
      try {
        expired = sessionStorage.getItem('ryr_session_expired') === '1';
        sessionStorage.removeItem('ryr_session_expired');
      } catch {
        /* private mode */
      }
      const path = window.location.pathname;
      if (expired && PRIVATE_PREFIXES.some((p) => path.startsWith(p))) {
        navigate('/session-expired', {
          replace: true,
          state: { from: `${path}${window.location.search}` },
        });
      }
    };
    window.addEventListener(SESSION_CLEARED_EVENT, onCleared);
    return () => window.removeEventListener(SESSION_CLEARED_EVENT, onCleared);
  }, [navigate]);

  if (!isAuthenticated || !user) return null;

  // `undefined` means an older stored profile that hasn't refreshed yet: don't gate on a guess.
  const needsTerms = user.termsAcceptedAt === null;
  const needsPhone = user.termsAcceptedAt !== null && user.onboardingCompletedAt === null;
  const exempt = EXEMPT_PREFIXES.some((p) => location.pathname.startsWith(p));

  if (needsPhone && !exempt) {
    return <Navigate to="/verify-phone" replace />;
  }

  let method: string | null = null;
  try {
    method = sessionStorage.getItem(LAST_METHOD_KEY);
  } catch {
    /* private mode */
  }
  const provider = method === 'apple' ? 'Apple' : method === 'google' ? 'Google' : null;

  return (
    <Dialog
      open={needsTerms}
      onClose={() => undefined}
      dismissible={false}
      showTitle={false}
      title="One last thing"
    >
      <div className="ui-auth__acct">
        <span className="ui-auth__acct-icon" aria-hidden="true">
          {provider === 'Google' ? <GoogleLogoIcon /> : <AppleLogoIcon />}
        </span>
        <div className="ui-auth__acct-text">
          <b>{provider ? `Signed in with ${provider}` : 'Signed in'}</b>
          <span>{user.email}</span>
        </div>
      </div>
      <p className="ui-dialog__title" aria-hidden="true">
        One last thing
      </p>
      <p className="ui-auth__sub ui-auth__sub--dialog">
        Please agree to our terms to finish creating your account.
      </p>
      <div className="ui-auth__form">
        <Checkbox checked={agreed} onChange={setAgreed}>
          <TermsLabel />
        </Checkbox>
        {error ? <Note tone="error">{error}</Note> : null}
        <div className="ui-auth__stack">
          <Button
            full
            loading={saving}
            disabled={!agreed}
            onClick={async () => {
              setSaving(true);
              setError(null);
              try {
                await acceptTerms();
              } catch (e) {
                setError(e instanceof Error ? e.message : 'Could not save. Try again.');
              } finally {
                setSaving(false);
              }
            }}
          >
            Agree and continue
          </Button>
          <Button variant="secondary" full disabled={saving} onClick={signOut}>
            Cancel
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
