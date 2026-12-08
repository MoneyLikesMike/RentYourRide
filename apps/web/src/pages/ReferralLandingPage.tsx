import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { storeReferralCode } from '../auth/referral';
import { useAuth } from '../auth/AuthContext';
import { lookupInvite } from '../api/referrals';
import { ApiError } from '../api/http';
import PageMeta from '../components/PageMeta';
import { Button, PageShell } from '../components/ui';
import { trackEvent } from '../utils/analytics';

export { REFERRAL_CODE_STORAGE_KEY } from '../auth/referral';

type InviteState =
  | { status: 'loading' }
  | { status: 'valid'; firstName: string | null }
  | { status: 'invalid' };

export default function ReferralLandingPage() {
  const { code: pathCode } = useParams<{ code?: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const code = (pathCode || params.get('code') || params.get('ref') || '').trim();
  const [invite, setInvite] = useState<InviteState>({ status: 'loading' });

  useEffect(() => {
    if (!code) return;
    let active = true;
    lookupInvite(code)
      .then((res) => {
        if (!active) return;
        if (res?.valid) {
          storeReferralCode(code);
          setInvite({ status: 'valid', firstName: res.firstName || null });
        } else {
          setInvite({ status: 'invalid' });
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 400)) {
          setInvite({ status: 'invalid' });
          return;
        }
        // Network / bedev hiccup — still let them sign up with the code stored.
        storeReferralCode(code);
        setInvite({ status: 'valid', firstName: null });
      });
    trackEvent('invite_landing_view', { has_code: Boolean(code) });
    return () => {
      active = false;
    };
  }, [code]);

  if (!code) {
    return <Navigate to="/signup" replace />;
  }

  const signupTo = `/signup?ref=${encodeURIComponent(code)}`;
  const valid = invite.status === 'valid';
  const firstName = valid ? invite.firstName : null;
  const heroTitle = firstName ? (
    <>
      <span className="mkt-mark">{firstName}</span> gave you $25
    </>
  ) : (
    <>
      You’ve got <span className="mkt-mark">$25</span>
    </>
  );

  const pageTitle =
    invite.status === 'invalid'
      ? 'Invite link not valid | Rent Your Ride'
      : invite.status === 'loading'
        ? 'Checking invite | Rent Your Ride'
        : 'You’ve got $25 | Rent Your Ride';

  return (
    <PageShell>
      <PageMeta title={pageTitle} noindex />
      <div className="mkt">
        <header className="mkt__hero">
          <p className="mkt__eyebrow">Invite</p>
          {invite.status === 'loading' ? (
            <>
              <h1 className="mkt__title">Checking your invite…</h1>
              <p className="mkt__lead">One moment.</p>
            </>
          ) : invite.status === 'invalid' ? (
            <>
              <h1 className="mkt__title">This invite link isn’t valid</h1>
              <p className="mkt__lead">
                You can still create an account. Welcome credit applies when you sign up with a valid
                invite.
              </p>
            </>
          ) : (
            <>
              <h1 className="mkt__title">{heroTitle}</h1>
              <p className="mkt__lead">
                $25 off your first trip. Rent a car from people across Manitoba and Saskatchewan.
                Your credit is added when you create your account.
              </p>
            </>
          )}
        </header>

        {valid ? (
          <div className="mkt-card" style={{ maxWidth: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
              <span>Example trip</span>
              <span>$120.00</span>
            </div>
            <p>2 days at $60</p>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 800,
                color: 'var(--ui-primary)',
              }}
            >
              <span>Welcome credit</span>
              <span>–$25.00</span>
            </div>
            <hr style={{ border: 0, borderTop: '1px solid var(--ui-sep)', margin: '8px 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800 }}>
              <span>You pay</span>
              <span>$95.00</span>
            </div>
            <p>Plus the trip fee. Credit covers the trip price.</p>
          </div>
        ) : null}

        {invite.status === 'loading' ? null : isAuthenticated ? (
          <section className="mkt-card">
            <h2>Welcome credit is for new accounts</h2>
            <p>You’re already signed in. Find a ride whenever you’re ready.</p>
            <div className="mkt__actions">
              <Button href="/find-your-car">Find a ride</Button>
            </div>
          </section>
        ) : (
          <>
            <div className="mkt__actions">
              <Button
                onClick={() => {
                  if (valid) storeReferralCode(code);
                  trackEvent('invite_signup_start', { method: 'apple' });
                  navigate(signupTo);
                }}
              >
                Sign up with Apple
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  if (valid) storeReferralCode(code);
                  trackEvent('invite_signup_start', { method: 'google' });
                  navigate(signupTo);
                }}
              >
                Sign up with Google
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  if (valid) storeReferralCode(code);
                  trackEvent('invite_signup_start', { method: 'email' });
                  navigate(signupTo);
                }}
              >
                Sign up with email
              </Button>
            </div>
            <p className="mkt__lead">
              Already have an account? Welcome credit is for new accounts.{' '}
              <Link to="/login">Log in</Link>
            </p>
          </>
        )}

        {valid ? (
          <ol className="mkt-steps">
            <li>
              <span className="mkt-steps__n">1</span>
              <div className="mkt-steps__body">
                <b>Create your account</b>
                <span>Your $25 credit is applied automatically.</span>
              </div>
            </li>
            <li>
              <span className="mkt-steps__n">2</span>
              <div className="mkt-steps__body">
                <b>Find a ride</b>
                <span>Search Manitoba and Saskatchewan for dates that work.</span>
              </div>
            </li>
            <li>
              <span className="mkt-steps__n">3</span>
              <div className="mkt-steps__body">
                <b>Book and go</b>
                <span>Credit comes off the trip price at checkout — not the trip fee.</span>
              </div>
            </li>
          </ol>
        ) : null}
      </div>
    </PageShell>
  );
}
