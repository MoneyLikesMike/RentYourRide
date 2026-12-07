import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { getMe, type MeUser } from '../api/users';
import { useAuth } from '../auth/AuthContext';
import { Frame, Timeline } from '../components/checkout/ResultScreens';
import PageMeta from '../components/PageMeta';
import { Button, Card, Note } from '../components/ui';

type LocationState = { from?: string; fromState?: unknown } | null;

/** "Checking your licence": shown while the Didit review is pending (WebBookStates, panel 3). */
export default function LicenceUnderReviewPage() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const nav = (location.state as LocationState) ?? null;
  const [me, setMe] = useState<MeUser | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    getMe()
      .then((m) => {
        if (!cancelled) setMe(m);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  const approved = !!me?.licenseVerified;

  return (
    <Frame
      title={approved ? 'Your licence is approved' : 'Checking your licence'}
      text={
        approved
          ? 'You’re all set. Book any ride in one click.'
          : 'We’ll send you a notification and an email as soon as it’s done.'
      }
      actions={
        <>
          <Button href={nav?.from && approved ? nav.from : '/find-your-car'}>
            {approved && nav?.from ? 'Back to your booking' : 'Keep browsing'}
          </Button>
        </>
      }
    >
      <PageMeta title="Checking your licence | Rent Your Ride" noindex />
      <Card className="rs-card">
        <Timeline
          tone="amber"
          steps={[
            { title: 'Licence submitted', sub: 'We have your photos and details.', state: 'done' },
            {
              title: 'Under review',
              sub: 'Usually a few minutes. Sometimes up to a day.',
              state: approved ? 'done' : 'now',
            },
            { title: 'Ready to book', sub: 'Book any ride in one click.', state: approved ? 'done' : 'next' },
          ]}
        />
      </Card>
      {approved ? null : (
        <Note>
          You can still request rides. We’ll save your request and send it to the host the moment you’re approved.
        </Note>
      )}
      <p className="rs-card__link">
        <Link to="/verify-licence" state={nav ?? undefined}>
          See your account checks
        </Link>
        {approved ? null : (
          <>
            <br />
            <span className="rs-support">
              Taking longer than a day? <Link to="/contact">Contact support</Link>
            </span>
          </>
        )}
      </p>
    </Frame>
  );
}
