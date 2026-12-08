import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  previewHostListing,
  publishHostListing,
} from '../../api/hostListings';
import {
  CAR_FEATURE_LABELS,
  listingMediaItems,
  listingPhotoUrl,
  type ListingDetail,
} from '../../api/listings';
import { useAuth } from '../../auth/AuthContext';
import HostingShell from '../../components/hosting/HostingShell';
import {
  Button,
  Note,
  Pill,
  Skeleton,
} from '../../components/ui';
import { formatCadMoney } from '../../utils/formatMoney';
import { rideLabel } from '../../utils/listingStatus';
import { titleCaseType } from '../../utils/wizardSteps';

type Phase = 'preview' | 'verify' | 'live';

function editHref(id: string, step: number) {
  return `/list-your-ride/${encodeURIComponent(id)}/${step}`;
}

function Body() {
  const { listingId = '' } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user } = useAuth();
  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>(
    params.get('live') === '1' ? 'live' : 'preview',
  );
  const [publishing, setPublishing] = useState(false);

  const load = useCallback(async () => {
    if (!listingId) return;
    setLoading(true);
    setError(null);
    try {
      const row = await previewHostListing(listingId);
      setListing(row);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load preview');
      setListing(null);
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const media = useMemo(() => (listing ? listingMediaItems(listing) : []), [listing]);
  const cover = listing ? listingPhotoUrl(listing) : null;
  const name = listing ? rideLabel(listing) : 'New ride';
  const price = Number(listing?.pricePerDay) || 0;
  const features = (listing?.carFeatures || [])
    .map((key) => CAR_FEATURE_LABELS[key] || key)
    .slice(0, 8);

  const verifiedEnough = Boolean(
    user?.emailVerified && user?.phoneVerified && user?.licenseVerified,
  );

  const onPublish = async () => {
    if (!listingId) return;
    setError(null);
    if (!verifiedEnough) {
      setPhase('verify');
      return;
    }
    setPublishing(true);
    try {
      await publishHostListing(listingId);
      setPhase('live');
      navigate(`/hosting/rides/${encodeURIComponent(listingId)}/preview?live=1`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish');
    } finally {
      setPublishing(false);
    }
  };

  if (loading) {
    return (
      <div className="host-preview" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={280} />
      </div>
    );
  }

  if (!listing) {
    return (
      <Note tone="error" title="Preview unavailable">
        <p>{error || 'This draft could not be loaded.'}</p>
        <Button href="/hosting">Back to your rides</Button>
      </Note>
    );
  }

  if (phase === 'live') {
    return (
      <div className="host-preview host-preview--live">
        <Pill tone="mint">You’re live</Pill>
        <h1 className="acct-title">Your {name} is now showing to guests{listing.city ? ` in ${listing.city}` : ''}</h1>
        <div className="host-preview__chips">
          {listing.instantBooking ? <Pill tone="mint">Instant book on</Pill> : null}
          {listing.smartPricing === true ||
          (typeof listing.smartPricing === 'object' && listing.smartPricing?.enabled) ? (
            <Pill tone="mint">Smart pricing on</Pill>
          ) : null}
        </div>
        {cover ? <img src={cover} alt="" className="host-preview__hero" /> : null}
        <div className="host-preview__actions">
          <Button href="/hosting">Go to your rides</Button>
          <Button
            variant="secondary"
            onClick={() => {
              const url = `${window.location.origin}/find-your-car/${encodeURIComponent(listingId)}`;
              if (navigator.share) void navigator.share({ title: name, url }).catch(() => undefined);
              else void navigator.clipboard.writeText(url);
            }}
          >
            Share your listing
          </Button>
        </div>
      </div>
    );
  }

  if (phase === 'verify') {
    return (
      <div className="host-preview">
        <Pill tone="yellow">Verify before publish</Pill>
        <h1 className="acct-title">A few checks before guests can book</h1>
        {error ? (
          <Note tone="error" title="Couldn’t publish">
            <p>{error}</p>
          </Note>
        ) : null}
        <ul className="host-preview__verify">
          <li>
            <span>Email</span>
            <b>{user?.emailVerified ? 'Verified' : 'Needed'}</b>
            {!user?.emailVerified ? (
              <Link to="/profile/security">Verify email</Link>
            ) : null}
          </li>
          <li>
            <span>Phone</span>
            <b>{user?.phoneVerified ? 'Verified' : 'Needed'}</b>
            {!user?.phoneVerified ? (
              <Link to="/verify-phone">Add phone</Link>
            ) : null}
          </li>
          <li>
            <span>Driver’s licence</span>
            <b>{user?.licenseVerified ? 'Verified' : 'Needed'}</b>
            {!user?.licenseVerified ? (
              <Link to={`/verify-licence?return=${encodeURIComponent(`/hosting/rides/${listingId}/preview`)}`}>
                Verify on phone
              </Link>
            ) : null}
          </li>
        </ul>
        <p className="acct-muted">On a computer you can finish licence verification on your phone.</p>
        <div className="host-preview__actions">
          <Button variant="secondary" onClick={() => setPhase('preview')}>
            Back to preview
          </Button>
          <Button
            loading={publishing}
            disabled={!verifiedEnough}
            onClick={() => void onPublish()}
          >
            Publish
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="host-preview">
      <Pill tone="yellow">Preview · what guests see</Pill>
      {error ? (
        <Note tone="error" title="Couldn’t publish">
          <p>{error}</p>
        </Note>
      ) : null}

      <div className="host-preview__gallery">
        {(media.length ? media : cover ? [{ url: cover, type: 'image' as const }] : []).map((item) =>
          item.type === 'image' ? (
            <img key={item.url} src={item.url} alt="" />
          ) : null,
        )}
      </div>

      <div className="host-preview__block">
        <div className="host-preview__block-head">
          <h1 className="acct-title">{name}</h1>
          <Link to={editHref(listingId, 1)}>Edit</Link>
        </div>
        <p className="acct-muted">
          {[titleCaseType(listing.vehicleType), listing.city].filter(Boolean).join(' · ')}
        </p>
      </div>

      <div className="host-preview__block">
        <div className="host-preview__block-head">
          <h2>About this ride</h2>
          <Link to={editHref(listingId, 3)}>Edit</Link>
        </div>
        <p>{listing.description || 'Add a description so guests know why this ride is special.'}</p>
        {features.length ? (
          <p className="acct-muted">{features.join(' · ')}</p>
        ) : null}
      </div>

      <div className="host-preview__block">
        <div className="host-preview__block-head">
          <h2>Price</h2>
          <Link to={editHref(listingId, 4)}>Edit</Link>
        </div>
        <b className="host-preview__price">{formatCadMoney(price)} / day</b>
      </div>

      <div className="host-preview__footer">
        <div>
          <span className="acct-muted">Guests see</span>
          <b>{formatCadMoney(Math.round(price * 1.1 * 100) / 100)} / day</b>
        </div>
        <Button loading={publishing} onClick={() => void onPublish()}>
          Publish
        </Button>
      </div>
    </div>
  );
}

export default function HostingPreviewPage() {
  const { isAuthenticated } = useAuth();
  const { listingId } = useParams();
  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `/hosting/rides/${listingId || ''}/preview` }}
      />
    );
  }
  return (
    <HostingShell title="Preview">
      <Body />
    </HostingShell>
  );
}
