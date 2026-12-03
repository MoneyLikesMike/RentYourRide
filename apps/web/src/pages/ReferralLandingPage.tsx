import { useEffect } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';

export const REFERRAL_CODE_STORAGE_KEY = 'ryr_referral_code';

function storeReferralCode(code: string) {
  const trimmed = code.trim();
  if (!trimmed) return;
  try {
    sessionStorage.setItem(REFERRAL_CODE_STORAGE_KEY, trimmed);
  } catch {
    // private mode
  }
}

export default function ReferralLandingPage() {
  const { code: pathCode } = useParams<{ code?: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const code = (pathCode || params.get('code') || params.get('ref') || '').trim();

  useEffect(() => {
    if (code) storeReferralCode(code);
  }, [code]);

  if (!code) {
    return <Navigate to="/signup" replace />;
  }

  const signupTo = `/signup?ref=${encodeURIComponent(code)}`;

  return (
    <main className="referral-landing">
      <div className="referral-landing-badge">You&apos;ve got $25 off your first trip</div>
      <div className="referral-landing-hero" aria-hidden>
        <span className="referral-landing-gift">🎁</span>
      </div>
      <h1 className="referral-landing-title">$25 off your first trip</h1>
      <p className="referral-landing-lead">
        Rent a car from people in Winnipeg. Your credit is added when you create your account.
      </p>
      <MotionlessPriceCard />
      <div className="referral-landing-actions">
        <button
          type="button"
          className="referral-landing-btn referral-landing-btn--dark"
          onClick={() => navigate(signupTo)}
        >
          Sign up with Apple
        </button>
        <button
          type="button"
          className="referral-landing-btn referral-landing-btn--light"
          onClick={() => navigate(signupTo)}
        >
          Sign up with email
        </button>
      </div>
      <p className="referral-landing-foot">
        Already have an account? Welcome credit is for new accounts.
      </p>
      <Link to={signupTo} className="referral-landing-sr">
        Continue to sign up with code {code}
      </Link>
    </main>
  );
}

function MotionlessPriceCard() {
  return (
    <div className="referral-landing-card">
      <div className="referral-landing-line">
        <span>Your first trip</span>
        <strong>$120.00</strong>
      </div>
      <small>2 days at $60</small>
      <div className="referral-landing-line referral-landing-line--credit">
        <span>Welcome credit</span>
        <strong>–$25.00</strong>
      </div>
      <small>From a friend&apos;s invite</small>
      <hr />
      <div className="referral-landing-line">
        <span>You pay</span>
        <strong>$95.00</strong>
      </div>
    </div>
  );
}