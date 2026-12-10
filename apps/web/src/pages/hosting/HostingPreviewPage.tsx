import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  DEFAULT_KM_OVERAGE_FEE,
  previewHostListing,
  publishHostListing,
} from '../../api/hostListings';
import {
  CAR_FEATURE_ICONS,
  CAR_FEATURE_LABELS,
  listingMediaItems,
  listingPhotoUrl,
  type ListingDetail,
} from '../../api/listings';
import {
  isPayoutAccountReady,
  payoutRequirements,
  payoutsAccountStatus,
} from '../../api/payouts';
import { useAuth } from '../../auth/AuthContext';
import { isGoogleMapsConfigured } from '../../components/googleMaps';
import HostingShell from '../../components/hosting/HostingShell';
import ListingGallery from '../../components/listing/ListingGallery';
import ListingLocationMap from '../../components/ListingLocationMap';
import {
  Avatar,
  BoltIcon,
  Button,
  GaugeIcon,
  Note,
  Pill,
  PinIcon,
  ShieldCheckIcon,
  Skeleton,
  StarIcon,
  TagIcon,
} from '../../components/ui';
import { formatCadMoney } from '../../utils/formatMoney';
import { formatDailyKm } from '../../utils/dailyKm';
import { sanitizeHostBioForDisplay } from '../../utils/hostBioDisplay';
import {
  formatListingTripLabel,
  getHostDisplayRating,
  getHostTripCount,
  getListingDisplayRating,
  getListingTripCount,
  listingHasGuestReviews,
} from '../../utils/listingRating';
import { listingStatus, rideLabel } from '../../utils/listingStatus';
import {
  blockingWizardSteps,
  formatListingVehicleType,
  missingWizardSteps,
} from '../../utils/wizardSteps';

type Phase = 'preview' | 'verify' | 'live';

function editHref(id: string, step: number) {
  return `/list-your-ride/${encodeURIComponent(id)}/${step}`;
}

function titleCase(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

function percent(v?: string): number {
  const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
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
  const [payoutReady, setPayoutReady] = useState(false);

  const load = useCallback(async () => {
    if (!listingId) return;
    setLoading(true);
    setError(null);
    try {
      const [row, status, needs] = await Promise.all([
        previewHostListing(listingId),
        payoutsAccountStatus().catch(() => null),
        payoutRequirements().catch(() => null),
      ]);
      setListing(row);
      const ready =
        isPayoutAccountReady(status) &&
        !needs?.currentlyDue?.length &&
        !needs?.pastDue?.length &&
        !needs?.rows?.some((r) => r.status === 'needed') &&
        !needs?.payoutsPaused;
      setPayoutReady(ready);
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
  const hostStatus = listing ? listingStatus(listing) : 'draft';
  /** Listed / snoozed / unpublished-complete — no publish checklist. */
  const alreadyLive =
    hostStatus === 'listed' || hostStatus === 'snoozed' || hostStatus === 'unpublished';
  const missing = useMemo(() => {
    if (!listing || alreadyLive) return [];
    // Shared rail rule (Get paid unfinished until payouts ready).
    return missingWizardSteps(listing, { payoutReady });
  }, [listing, payoutReady, alreadyLive]);
  // App rule: payouts can wait — only steps 1–7 (e.g. 6 photos) block Publish.
  const blocking = useMemo(() => {
    if (!listing || alreadyLive) return [];
    return blockingWizardSteps(listing);
  }, [listing, alreadyLive]);
  const canPublish = !alreadyLive && blocking.length === 0;
  const verifiedEnough = Boolean(
    user?.emailVerified && user?.phoneVerified && user?.licenseVerified,
  );

  const onPublish = async () => {
    if (!listingId || !canPublish) return;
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
        <h1 className="acct-title">
          Your {name} is now showing to guests{listing.city ? ` in ${listing.city}` : ''}
        </h1>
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
            {!user?.emailVerified ? <Link to="/profile/security">Verify email</Link> : null}
          </li>
          <li>
            <span>Phone</span>
            <b>{user?.phoneVerified ? 'Verified' : 'Needed'}</b>
            {!user?.phoneVerified ? <Link to="/verify-phone">Add phone</Link> : null}
          </li>
          <li>
            <span>Driver’s licence</span>
            <b>{user?.licenseVerified ? 'Verified' : 'Needed'}</b>
            {!user?.licenseVerified ? (
              <Link
                to={`/verify-licence?return=${encodeURIComponent(`/hosting/rides/${listingId}/preview`)}`}
              >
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
          <Button loading={publishing} disabled={!verifiedEnough} onClick={() => void onPublish()}>
            Publish
          </Button>
        </div>
      </div>
    );
  }

  const vd = listing.vehicleData ?? {};
  const transmission = titleCase(String(vd.transmission ?? vd.transmissionType ?? ''));
  const seats = vd.seats ? `${vd.seats} seats` : '';
  const facts = [formatListingVehicleType(listing.vehicleType), transmission, seats].filter(Boolean);
  const weekly = percent(listing.weeklyDiscount);
  const monthly = percent(listing.monthlyDiscount);
  const kmRaw = formatDailyKm(listing.dailyKm);
  const overageRaw = listing.extras?.kmOverageFee as number | string | null | undefined;
  const overageParsed = Number(overageRaw);
  const overage =
    overageRaw != null && String(overageRaw).trim() !== '' && Number.isFinite(overageParsed) && overageParsed >= 0
      ? overageParsed
      : DEFAULT_KM_OVERAGE_FEE;
  const bio = sanitizeHostBioForDisplay(listing.hostBio);
  const listingRating = getListingDisplayRating(listing);
  const hostRating = getHostDisplayRating(listing);
  const hostTrips = getHostTripCount(listing);
  const hasListingReviews = listingHasGuestReviews(listing);
  const listingTrips = getListingTripCount(listing);
  const rideIsNew = listingTrips === 0 && !hasListingReviews;
  const hostIsNew = hostTrips === 0;
  const showListingRating = !rideIsNew && hasListingReviews && listingRating != null;
  const features = (listing.carFeatures ?? []).map((key) => ({
    key,
    label: CAR_FEATURE_LABELS[key] || key,
    icon: CAR_FEATURE_ICONS[key] || null,
  }));
  const extras = listing.extras || {};
  const mapLat = Number(listing.latitude);
  const mapLng = Number(listing.longitude);
  const hasMap =
    isGoogleMapsConfigured() && Number.isFinite(mapLat) && Number.isFinite(mapLng);

  return (
    <div className="host-preview ld">
      <Pill tone="yellow">Preview · what guests see</Pill>
      {error ? (
        <Note tone="error" title="Couldn’t publish">
          <p>{error}</p>
        </Note>
      ) : null}

      <header className="ld-head">
        <div className="ld-head__text">
          <div className="host-preview__block-head">
            <h1 className="ld-title">{name}</h1>
            <Link to={editHref(listingId, 1)}>Edit</Link>
          </div>
          <p className="ld-sub">
            {rideIsNew ? (
              <Pill tone="yellow">New</Pill>
            ) : showListingRating ? (
              <>
                <span className="ld-sub__rating">
                  <StarIcon size={14} /> <strong>{listingRating!.toFixed(1)}</strong>
                </span>
                <span>· {formatListingTripLabel(listing)}</span>
              </>
            ) : (
              <span>{formatListingTripLabel(listing)}</span>
            )}
            {facts.length ? <span>· {facts.join(' · ')}</span> : null}
          </p>
        </div>
      </header>

      <div className="host-preview__block-head">
        <span className="acct-muted">Photos</span>
        <Link to={editHref(listingId, 2)}>Edit</Link>
      </div>
      <ListingGallery media={media} title={name} />

      <div className="ld-cols">
        <div className="ld-side">
          <div className="host-preview__price-card">
            <div className="host-preview__block-head">
              <span className="acct-muted">Price</span>
              <Link to={editHref(listingId, 4)}>Edit</Link>
            </div>
            <b className="host-preview__price">{formatCadMoney(price)} / day</b>
            {alreadyLive ? (
              <div className="host-preview__missing">
                <p className="acct-muted">
                  {hostStatus === 'listed'
                    ? `Listed · showing to guests${listing.city ? ` in ${listing.city}` : ''}`
                    : hostStatus === 'snoozed'
                      ? `Snoozed${listing.city ? ` · ${listing.city}` : ''}`
                      : `Unpublished${listing.city ? ` · ${listing.city}` : ''}`}
                </p>
                <p>
                  <Link to={`/hosting/rides/${encodeURIComponent(listingId)}`}>Manage a ride</Link>
                </p>
              </div>
            ) : missing.length ? (
              <div className="host-preview__missing">
                <p className="acct-muted">
                  {blocking.length
                    ? 'Finish these before you publish:'
                    : 'Before you publish (Get paid can wait):'}
                </p>
                <ul>
                  {missing.map((item) => (
                    <li key={item.step}>
                      <Link to={editHref(listingId, item.step)}>{item.label}</Link>
                      {item.step === 8 && blocking.length === 0 ? (
                        <span className="acct-muted"> · reminder</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {alreadyLive ? null : (
              <Button loading={publishing} disabled={!canPublish} onClick={() => void onPublish()}>
                Publish
              </Button>
            )}
          </div>
        </div>

        <div className="ld-main">
          <section className="ld-host" aria-label="Your host">
            <Avatar url={listing.hostPhotoUri} name={listing.hostName || 'Host'} size={52} />
            <div className="ld-host__text">
              <p className="ld-host__name">Hosted by {listing.hostName || 'a local host'}</p>
              <p className="ld-host__meta">
                {!hostIsNew && hostRating != null ? (
                  <>
                    <StarIcon size={12} /> {hostRating.toFixed(1)} ·{' '}
                  </>
                ) : null}
                {hostIsNew
                  ? 'New to Rent Your Ride'
                  : `${hostTrips} ${hostTrips === 1 ? 'trip' : 'trips'}`}
                {listing.hostJoinedYear != null ? ` · Joined ${listing.hostJoinedYear}` : ''}
              </p>
            </div>
          </section>
          {bio ? (
            <div className="ld-bio">
              <p className="is-open">{bio}</p>
            </div>
          ) : null}

          <ul className="ld-perks">
            {listing.instantBooking ? (
              <li>
                <span className="ld-perks__icon">
                  <BoltIcon size={20} />
                </span>
                <div>
                  <div className="host-preview__block-head">
                    <p className="ld-perks__title">Instant book</p>
                    <Link to={editHref(listingId, 7)}>Edit</Link>
                  </div>
                  <p className="ld-perks__text">
                    Your trip is confirmed the moment you book. No waiting for the host to accept.
                  </p>
                </div>
              </li>
            ) : null}
            {weekly || monthly ? (
              <li>
                <span className="ld-perks__icon">
                  <TagIcon size={20} />
                </span>
                <div>
                  <div className="host-preview__block-head">
                    <p className="ld-perks__title">Longer trips cost less</p>
                    <Link to={editHref(listingId, 4)}>Edit</Link>
                  </div>
                  <p className="ld-perks__text">
                    {[weekly ? `${weekly}% off trips of 7+ days` : '', monthly ? `${monthly}% off 30+ days` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </li>
            ) : null}
            <li>
              <span className="ld-perks__icon">
                <GaugeIcon size={20} />
              </span>
              <div>
                <div className="host-preview__block-head">
                  <p className="ld-perks__title">{kmRaw ? `${kmRaw} included` : 'Kilometres included'}</p>
                  <Link to={editHref(listingId, 4)}>Edit</Link>
                </div>
                <p className="ld-perks__text">
                  {`Then ${formatCadMoney(overage)} for each extra km`}
                </p>
              </div>
            </li>
          </ul>

          {features.length ? (
            <section className="ld-section">
              <div className="host-preview__block-head">
                <h2 className="ld-h2">Car features</h2>
                <Link to={editHref(listingId, 3)}>Edit</Link>
              </div>
              <ul className="ld-features">
                {features.map((f) => (
                  <li key={f.key} className="ld-feature">
                    {f.icon ? <img src={f.icon} alt="" /> : null}
                    <span>{f.label}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="ld-section">
            <div className="host-preview__block-head">
              <h2 className="ld-h2">About this ride</h2>
              <Link to={editHref(listingId, 3)}>Edit</Link>
            </div>
            <p className="ld-text">
              {listing.description || 'Add a description so guests know why this ride is special.'}
            </p>
          </section>

          {(extras.fuel?.enabled || extras.cleaning?.enabled || extras.unlimitedKm?.enabled || listing.deliveryEnabled) ? (
            <section className="ld-section">
              <div className="host-preview__block-head">
                <h2 className="ld-h2">Extras and delivery</h2>
                <Link to={editHref(listingId, 5)}>Edit</Link>
              </div>
              <ul className="host-preview__extras">
                {listing.deliveryEnabled ? (
                  <li>Delivery · {formatCadMoney(Number(listing.deliveryPrice) || 0)}</li>
                ) : null}
                {extras.fuel?.enabled ? (
                  <li>Prepaid fuel · {formatCadMoney(Number(extras.fuel.price) || 0)}</li>
                ) : null}
                {extras.unlimitedKm?.enabled ? (
                  <li>Unlimited kilometres · {formatCadMoney(Number(extras.unlimitedKm.price) || 0)}</li>
                ) : null}
                {extras.cleaning?.enabled ? (
                  <li>Prepaid cleaning · {formatCadMoney(Number(extras.cleaning.price) || 0)}</li>
                ) : null}
              </ul>
            </section>
          ) : null}

          <section className="ld-section">
            <div className="host-preview__block-head">
              <h2 className="ld-h2">Pickup &amp; drop-off</h2>
              <Link to={editHref(listingId, 1)}>Edit</Link>
            </div>
            {hasMap ? (
              <div className="ld-map">
                <ListingLocationMap latitude={mapLat} longitude={mapLng} />
              </div>
            ) : null}
            <p className="ld-where">
              <PinIcon size={16} /> {listing.city || 'Pickup area shared after booking'}
            </p>
            <p className="ld-hint">Guests see an approximate area, not your exact pin.</p>
            <p className="ld-hint">You’ll get the exact address once your booking is confirmed.</p>
            <p className="ld-hint ld-hint--safe">
              <ShieldCheckIcon size={16} /> Every trip has a signed agreement and check-in photos.
            </p>
          </section>
        </div>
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
