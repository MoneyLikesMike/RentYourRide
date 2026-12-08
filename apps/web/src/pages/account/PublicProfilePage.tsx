import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../api/http';
import { listingPhotoUrl, type ListingPhoto } from '../../api/listings';
import { getPublicProfile, type PublicProfile } from '../../api/users';
import AccountShell from '../../components/account/AccountShell';
import { useAuth } from '../../auth/AuthContext';
import PageMeta from '../../components/PageMeta';
import {
  Avatar,
  Button,
  Card,
  CheckIcon,
  ListingCard,
  Note,
  PageShell,
  Skeleton,
  StarIcon,
} from '../../components/ui';
import { tidyName } from '../../utils/rideName';

function photoOf(photos: unknown): string | null {
  return listingPhotoUrl({ photos: Array.isArray(photos) ? (photos as ListingPhoto[]) : [] });
}

function ProfileView({
  profile,
  own,
}: {
  profile: PublicProfile;
  own: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const reviews = useMemo(
    () => [...(profile.reviews || [])].sort((a, b) => (b.submittedAt ?? 0) - (a.submittedAt ?? 0)),
    [profile.reviews],
  );
  const visible = showAll ? reviews : reviews.slice(0, 2);
  const meta = [
    profile.city ? `Lives in ${profile.city}` : '',
    profile.joinedYear ? `Joined ${profile.joinedYear}` : '',
  ].filter(Boolean).join(' · ');
  const ticks = [
    profile.verified.email ? 'Email' : '',
    profile.verified.phone ? 'Phone number' : '',
    profile.verified.licence ? 'Driver’s licence' : '',
  ].filter(Boolean);

  return (
    <div className="acct-page">
      <div className="acct-head">
        <h1 className="acct-title">Public profile</h1>
        {own ? (
          <Button href="/profile/personal-info" variant="secondary" size="sm">
            Edit
          </Button>
        ) : null}
      </div>
      <Card padding="none" className="acct-hero">
        <Avatar url={profile.avatarUrl} firstName={profile.firstName} size={88} />
        <div className="acct-hero__text">
          <p className="acct-hero__name">{profile.firstName}</p>
          {meta ? <p className="acct-muted">{meta}</p> : null}
        </div>
      </Card>

      {ticks.length ? (
        <ul className="acct-ticks">
          {ticks.map((label) => (
            <li key={label}>
              <CheckIcon size={16} /> {label}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="acct-stats">
        <div>
          <b>{profile.tripCount}</b>
          <span>Trips</span>
        </div>
        <div>
          <b>{profile.reviewCount}</b>
          <span>Reviews</span>
        </div>
        <div>
          <b>{profile.rating != null ? profile.rating.toFixed(1) : '—'}</b>
          <span>Rating</span>
        </div>
      </div>

      {profile.about ? (
        <section>
          <h2 className="acct-section">About</h2>
          <p className="acct-body">{profile.about}</p>
        </section>
      ) : null}

      <section>
        <div className="acct-head">
          <h2 className="acct-section">Reviews · {profile.reviewCount}</h2>
          {reviews.length > 2 && !showAll ? (
            <button type="button" className="acct-textbtn" onClick={() => setShowAll(true)}>
              See all {reviews.length} reviews
            </button>
          ) : null}
        </div>
        {visible.length === 0 ? <p className="acct-muted">No reviews yet.</p> : null}
        <div className="acct-reviews">
          {visible.map((review) => {
            const href = review.reviewerUserId
              ? `/u/${encodeURIComponent(review.reviewerUserId)}`
              : null;
            return (
              <article key={review.id} className="acct-review">
                {href ? (
                  <Link to={href} aria-label={`${review.reviewerName}’s profile`}>
                    <Avatar name={review.reviewerName} size={40} />
                  </Link>
                ) : (
                  <Avatar name={review.reviewerName} size={40} />
                )}
                <div>
                  {href ? (
                    <Link to={href} className="acct-review__name">
                      <b>{review.reviewerName}</b>
                    </Link>
                  ) : (
                    <b>{review.reviewerName}</b>
                  )}
                  <p className="acct-muted">
                    {review.submittedAt
                      ? new Date(review.submittedAt).toLocaleDateString('en-CA', {
                          month: 'long',
                          year: 'numeric',
                        })
                      : ''}
                    {review.reviewerRole === 'host'
                      ? ' · Host'
                      : review.reviewerRole === 'guest'
                        ? ' · Guest'
                        : ''}
                    {review.vehicleTitle ? ` · ${tidyName(review.vehicleTitle)}` : ''}
                  </p>
                  <p className="acct-stars" aria-label={`${review.rating} stars`}>
                    <StarIcon size={14} /> {review.rating}
                  </p>
                  {review.publicText ? <p>{review.publicText}</p> : null}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="acct-section">{profile.firstName}’s rides</h2>
        {profile.listings.length === 0 ? <p className="acct-muted">No live rides right now.</p> : null}
        <div className="acct-favgrid">
          {profile.listings.map((ride) => (
            <ListingCard
              key={ride.id}
              href={`/find-your-car/${encodeURIComponent(ride.id)}`}
              imageUrl={photoOf(ride.photos)}
              title={tidyName(ride.title)}
              sub={[ride.city, ride.hostRating != null ? `★ ${ride.hostRating.toFixed(1)}` : '', ride.guestReviewCount ? `${ride.guestReviewCount} reviews` : '']
                .filter(Boolean)
                .join(' · ')}
              price={`$${Math.round(ride.pricePerDay)}`}
            />
          ))}
        </div>
      </section>

      {own ? (
        <Note>
          This is what hosts and guests see. Your last name, address and contact details stay private.
        </Note>
      ) : null}
    </div>
  );
}

function PublicBody({ userId, own }: { userId: string; own: boolean }) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setProfile(null);
    setMissing(false);
    (async () => {
      try {
        const data = await getPublicProfile(userId);
        if (!cancelled) setProfile(data);
      } catch (err) {
        if (!cancelled) setMissing(!(err instanceof ApiError) || err.status !== 0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (missing && !profile) {
    return (
      <div className="acct-page">
        <h1 className="acct-title">Public profile</h1>
        <Note tone="error">This profile isn’t available.</Note>
      </div>
    );
  }
  if (!profile) {
    return (
      <div className="acct-loading" aria-busy="true">
        <Skeleton height={32} width="40%" />
        <Skeleton height={120} />
      </div>
    );
  }
  return <ProfileView profile={profile} own={own} />;
}

function OwnBody() {
  const { user } = useAuth();
  if (!user?.id) return null;
  return <PublicBody userId={user.id} own />;
}

export function OwnPublicProfilePage() {
  return (
    <AccountShell title="Your public profile">
      <OwnBody />
    </AccountShell>
  );
}

export default function PublicProfilePage() {
  const { userId } = useParams();
  const { user, isAuthenticated } = useAuth();
  const id = (userId || '').trim();
  const own = !!user?.id && user.id === id;

  return (
    <PageShell tabBar={isAuthenticated} pageBg="headerStrip">
      <PageMeta title="Profile | Rent Your Ride" noindex />
      <div className="acct-public">
        {!id ? <Note tone="error">This profile isn’t available.</Note> : <PublicBody userId={id} own={own} />}
        {own ? (
          <p className="acct-muted">
            <Button href="/profile" variant="link">Back to your account</Button>
          </p>
        ) : null}
      </div>
    </PageShell>
  );
}
