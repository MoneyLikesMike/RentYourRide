import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  CAR_FEATURE_ICONS,
  CAR_FEATURE_LABELS,
  getListing,
  listingMediaItems,
  type GuestListingReview,
  type ListingDetail,
} from '../api/listings';
import { addFavorite, listFavorites, removeFavorite } from '../api/favorites';
import { ApiError } from '../api/http';
import { useAuth } from '../auth/AuthContext';
import { withAuthBackground } from '../auth/authModal';
import { isGoogleMapsConfigured } from '../components/googleMaps';
import ListingGallery from '../components/listing/ListingGallery';
import PriceCard from '../components/listing/PriceCard';
import ShareMenu from '../components/listing/ShareMenu';
import ListingLocationMap from '../components/ListingLocationMap';
import PageMeta, { SITE_ORIGIN } from '../components/PageMeta';
import {
  Avatar,
  BoltIcon,
  Button,
  GaugeIcon,
  HeartIcon,
  IconButton,
  Illustration,
  PageShell,
  Pill,
  Skeleton,
  StarIcon,
  StateScreen,
  TagIcon,
  BackIcon,
  PinIcon,
  ShieldCheckIcon,
} from '../components/ui';
import { readTripWindow, tripQuery, windowToNavDates, money, type TripWindow } from '../book/tripWindow';
import { useBookingQuote } from '../book/useBookingQuote';
import type { SearchTripDates } from '../types/search';
import { trackEvent } from '../utils/analytics';
import { sanitizeHostBioForDisplay } from '../utils/hostBioDisplay';
import { listingToBlockedCalendarData, tripOverlapsBlocked } from '../utils/listingAvailability';
import {
  formatListingTripLabel,
  getHostDisplayRating,
  getHostTripCount,
  getListingDisplayRating,
  getListingTripCount,
  listingHasGuestReviews,
} from '../utils/listingRating';
import { rememberPendingFavorite, takePendingFavorite } from '../utils/pendingFavorite';
import { rideName } from '../utils/rideName';
import { validateTripDates, tripDatesErrorMessage } from '../utils/tripDates';
import { useCrispAvoidBottomBar } from '../components/CrispChat';
import { formatDailyKm } from '../utils/dailyKm';
import { formatListingVehicleType } from '../utils/wizardSteps';

export type ListingDetailNavState = {
  dates?: SearchTripDates;
  /** The results page to return to ("/find-your-car?city=…"). */
  backTo?: string;
};

function titleCase(s: string): string {
  const t = s.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
}

function percent(v?: string): number {
  const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function kmPerDay(dailyKm?: string): { label: string; unlimited: boolean } {
  const raw = String(dailyKm ?? '');
  if (/unlimited/i.test(raw)) return { label: 'Unlimited km', unlimited: true };
  const km = formatDailyKm(raw);
  return { label: km ? `${km} included` : 'Kilometres included', unlimited: false };
}

function reviewDate(ms?: number): string {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-CA', { month: 'short', year: 'numeric' }).format(ms);
}

function Stars({ value }: { value: number }) {
  const on = Math.round(value);
  return (
    <span className="ld-stars" role="img" aria-label={`${on} of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <StarIcon key={i} size={14} className={i < on ? 'is-on' : ''} />
      ))}
    </span>
  );
}

function ReviewCard({ r }: { r: GuestListingReview }) {
  const profileHref = r.guestUserId ? `/u/${encodeURIComponent(r.guestUserId)}` : null;
  const name = r.guestName || 'Guest';
  return (
    <li className="ld-review">
      <div className="ld-review__head">
        {profileHref ? (
          <Link to={profileHref} className="ld-host__link" aria-label={`${name}’s profile`}>
            <Avatar url={r.guestPhotoUri} name={name} size={36} />
          </Link>
        ) : (
          <Avatar url={r.guestPhotoUri} name={name} size={36} />
        )}
        <div>
          {profileHref ? (
            <Link to={profileHref} className="ld-review__name">
              {name}
            </Link>
          ) : (
            <p className="ld-review__name">{name}</p>
          )}
          <p className="ld-review__date">{reviewDate(r.submittedAt)}</p>
        </div>
      </div>
      <Stars value={r.rating} />
      {r.publicText ? <p className="ld-review__text">{r.publicText}</p> : null}
    </li>
  );
}

export default function ListingDetailPage() {
  useCrispAvoidBottomBar();
  const { listingId = '' } = useParams<{ listingId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const navState = (location.state as ListingDetailNavState | null) ?? {};

  const [listing, setListing] = useState<ListingDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'missing' | 'error'>('loading');
  const [datesOpen, setDatesOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [bioOpen, setBioOpen] = useState(false);
  const [allReviews, setAllReviews] = useState(false);

  const trip = useMemo(
    () => readTripWindow(location.search, navState.dates),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.search, navState.dates?.start, navState.dates?.end],
  );

  const setTrip = (w: TripWindow | null) => {
    setError(null);
    navigate(
      { pathname: location.pathname, search: tripQuery(w) },
      { replace: true, state: { ...navState, dates: w ? windowToNavDates(w) : undefined } },
    );
  };

  const { quote, loading: quoteLoading, error: quoteError } = useBookingQuote(listing?.id, trip);

  useEffect(() => {
    if (!listingId) {
      navigate('/find-your-car', { replace: true });
      return;
    }
    let cancelled = false;
    setStatus('loading');
    getListing(listingId)
      .then((data) => {
        if (cancelled) return;
        setListing(data);
        setStatus('ok');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus(err instanceof ApiError && err.status === 404 ? 'missing' : 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [listingId, navigate]);

  useEffect(() => {
    if (!isAuthenticated || !listingId) {
      setIsFavorite(false);
      return;
    }
    let cancelled = false;
    (async () => {
      if (takePendingFavorite(listingId)) {
        try {
          await addFavorite(listingId);
          if (!cancelled) setNotice('Saved to favourites');
        } catch {
          if (!cancelled) setNotice('Could not update favourites');
        }
      }
      try {
        const rows = await listFavorites();
        if (!cancelled) setIsFavorite(rows.some((r) => String(r.id) === listingId));
      } catch {
        if (!cancelled) setIsFavorite(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, listingId]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), notice.startsWith('Copy this link') ? 15000 : 2500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const media = useMemo(() => (listing ? listingMediaItems(listing) : []), [listing]);
  const name = listing ? rideName(listing) : '';

  useEffect(() => {
    if (!listing) return;
    trackEvent('view_item', {
      currency: 'CAD',
      value: listing.pricePerDay,
      items: [{ item_id: listing.id, item_name: name, price: listing.pricePerDay }],
    });
    // one event per ride opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listing?.id]);

  const features = useMemo(
    () =>
      (listing?.carFeatures ?? []).map((key) => ({
        key,
        label: CAR_FEATURE_LABELS[key] || key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        icon: CAR_FEATURE_ICONS[key] || null,
      })),
    [listing],
  );

  const featureSummary = features
    .slice(0, 3)
    .map((f) => f.label)
    .join(', ');
  const vehicleType = listing?.vehicleType?.trim() || 'Cars';

  const toggleFavorite = async () => {
    if (!isAuthenticated) {
      rememberPendingFavorite(listingId);
      navigate('/login', {
        state: withAuthBackground(location, {
          from: `${location.pathname}${location.search}`,
          prompt: 'Create an account to book',
        }),
      });
      return;
    }
    const was = isFavorite;
    setFavBusy(true);
    setIsFavorite(!was);
    try {
      if (was) await removeFavorite(listingId);
      else await addFavorite(listingId);
    } catch {
      setIsFavorite(was);
      setNotice('Could not update favourites');
    } finally {
      setFavBusy(false);
    }
  };

  const goBack = () => {
    if (navState.backTo) navigate(navState.backTo);
    else if (window.history.length > 1) navigate(-1);
    else navigate('/find-your-car');
  };

  const onContinue = () => {
    if (!listing) return;
    if (!trip) {
      setDatesOpen(true);
      return;
    }
    const issue = validateTripDates(new Date(trip.start), new Date(trip.end));
    if (issue) {
      setError(tripDatesErrorMessage(issue));
      return;
    }
    if (tripOverlapsBlocked(trip.start, trip.end, listingToBlockedCalendarData(listing))) {
      setError('Those dates are no longer free for this ride. Pick different dates.');
      setDatesOpen(true);
      return;
    }
    setError(null);
    const path = `/find-your-car/${listingId}/checkout${tripQuery(trip)}`;
    const state = { dates: windowToNavDates(trip), listing, backTo: navState.backTo };
    if (!isAuthenticated) {
      navigate('/login', {
        state: withAuthBackground(location, {
          from: path,
          checkout: state,
          prompt: 'Log in to book this ride',
        }),
      });
      return;
    }
    navigate(path, { state });
  };

  const seo = useMemo(() => {
    if (!listing) return null;
    const canonical = `${SITE_ORIGIN}/find-your-car/${listingId}`;
    const where = listing.city?.trim();
    const price = money(listing.pricePerDay);
    const displayName = rideName(listing);
    const title = [`Rent a ${displayName}`, where ? `in ${where}` : '', '| Rent Your Ride'].filter(Boolean).join(' ');
    const description = [
      `Rent this ${displayName}`,
      where ? `in ${where}` : '',
      `from ${price}/day on Rent Your Ride.`,
      featureSummary ? `Features include ${featureSummary}.` : '',
      'Book directly with a local host.',
    ]
      .filter(Boolean)
      .join(' ');
    const vd = listing.vehicleData ?? {};
    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: displayName,
      description: listing.description || description,
      url: canonical,
      ...(media.length
        ? {
            image: media
              .filter((m) => m.type === 'image')
              .map((m) => m.url)
              .concat(media.filter((m) => m.type === 'video').map((m) => m.url)),
          }
        : {}),
      ...(vd.make ? { brand: { '@type': 'Brand', name: vd.make } } : {}),
      ...(vd.model ? { model: String(vd.model) } : {}),
      category: `${vehicleType} rental`,
      offers: {
        '@type': 'Offer',
        price: listing.pricePerDay,
        priceCurrency: 'CAD',
        availability: 'https://schema.org/InStock',
        url: canonical,
        priceSpecification: {
          '@type': 'UnitPriceSpecification',
          price: listing.pricePerDay,
          priceCurrency: 'CAD',
          unitCode: 'DAY',
        },
      },
    };
    if (listing.hostRating > 0 && listing.guestReviews.length > 0) {
      jsonLd.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: listing.hostRating,
        reviewCount: listing.guestReviews.length,
      };
    }
    return {
      title,
      description,
      canonical,
      image: media.find((m) => m.type === 'image')?.url || media[0]?.url,
      jsonLd: [
        jsonLd,
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { name: 'Home', item: `${SITE_ORIGIN}/` },
            { name: 'Find Your Ride', item: `${SITE_ORIGIN}/find-your-car` },
            { name: displayName, item: canonical },
          ].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.item })),
        },
      ],
    };
  }, [listing, listingId, media, featureSummary, vehicleType]);

  if (status === 'loading') {
    return (
      <PageShell width="content">
        <PageMeta title="Find Your Ride | Rent Your Ride" noindex />
        <div className="ld ld--loading" aria-busy="true" aria-label="Loading ride">
          <Skeleton height={44} width="48%" />
          <Skeleton height={380} radius={24} />
          <Skeleton height={120} radius={24} />
        </div>
      </PageShell>
    );
  }

  if (status !== 'ok' || !listing) {
    return (
      <PageShell width="center" tinted>
        <PageMeta title="Ride not found | Rent Your Ride" noindex />
        <StateScreen
          illustration={status === 'missing' ? 'noRides' : 'somethingWrong'}
          title={status === 'missing' ? 'This ride isn’t available' : 'We couldn’t load this ride'}
          text={
            status === 'missing'
              ? 'The host may have paused it or taken it down.'
              : 'Check your connection and try again.'
          }
          actions={
            <>
              <Button href="/find-your-car">Find another ride</Button>
              {status === 'error' ? (
                <Button variant="secondary" onClick={() => window.location.reload()}>
                  Try again
                </Button>
              ) : null}
            </>
          }
        />
      </PageShell>
    );
  }

  const listingRating = getListingDisplayRating(listing);
  const listingTrips = getListingTripCount(listing);
  const hasListingReviews = listingHasGuestReviews(listing);
  const hostRating = getHostDisplayRating(listing);
  const hostTrips = getHostTripCount(listing);
  const hostIsNew = hostTrips === 0;
  const rideIsNew = listingTrips === 0 && !hasListingReviews;
  const vd = listing.vehicleData ?? {};
  const transmission = titleCase(String(vd.transmission ?? vd.transmissionType ?? ''));
  const seats = vd.seats ? `${vd.seats} seats` : '';
  const facts = [formatListingVehicleType(vehicleType), transmission, seats].filter(Boolean);
  const weekly = percent(listing.weeklyDiscount);
  const monthly = percent(listing.monthlyDiscount);
  const km = kmPerDay(listing.dailyKm);
  const overage = listing.extras?.kmOverageFee;
  const bio = sanitizeHostBioForDisplay(listing.hostBio);
  const reviews = listing.guestReviews ?? [];
  const shownReviews = allReviews ? reviews : reviews.slice(0, 4);
  const place = listing.city ? `${listing.city}` : '';
  const hasMap =
    isGoogleMapsConfigured() && typeof listing.latitude === 'number' && typeof listing.longitude === 'number';

  return (
    <PageShell width="content">
      {seo ? (
        <PageMeta
          title={seo.title}
          description={seo.description}
          canonical={seo.canonical}
          image={seo.image}
          jsonLd={seo.jsonLd}
        />
      ) : null}

      <div className="ld">
        <header className="ld-head">
          <div className="ld-head__text">
            <button type="button" className="ld-back" onClick={goBack}>
              <BackIcon size={16} /> Back to rides
            </button>
            {place ? (
              <Pill tone="mint" icon={<PinIcon size={12} />}>
                {place}
              </Pill>
            ) : null}
            <h1 className="ld-title">{name}</h1>
            <p className="ld-sub">
              {rideIsNew ? (
                <Pill tone="yellow">New</Pill>
              ) : hasListingReviews && listingRating != null ? (
                <>
                  <span className="ld-sub__rating">
                    <StarIcon size={14} /> <strong>{listingRating.toFixed(1)}</strong>
                  </span>
                  <span>· {formatListingTripLabel(listing)}</span>
                </>
              ) : (
                <span>{formatListingTripLabel(listing)}</span>
              )}
              {facts.length ? <span>· {facts.join(' · ')}</span> : null}
            </p>
          </div>
          <div className="ld-head__actions">
            <ShareMenu listingId={listingId} title={name} onNotice={setNotice} />
            <IconButton
              label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
              aria-pressed={isFavorite}
              disabled={favBusy}
              onClick={() => void toggleFavorite()}
              className={isFavorite ? 'ld-heart is-on' : 'ld-heart'}
            >
              <HeartIcon size={20} fill={isFavorite ? 'currentColor' : 'none'} />
            </IconButton>
          </div>
          {notice ? (
            <p className="ld-notice" role="status" aria-live="polite">
              {notice}
            </p>
          ) : null}
        </header>

        <ListingGallery media={media} title={name} />

        <div className="ld-cols">
          <div className="ld-side">
            <PriceCard
              listing={listing}
              window={trip}
              onWindowChange={setTrip}
              quote={quote}
              quoteLoading={quoteLoading}
              quoteError={quoteError}
              error={error}
              onContinue={onContinue}
              datesOpen={datesOpen}
              setDatesOpen={setDatesOpen}
            />
          </div>
          <div className="ld-main">
            <section className="ld-host" aria-label="Your host">
              {listing.hostUserId ? (
                <Link to={`/u/${encodeURIComponent(listing.hostUserId)}`} className="ld-host__link">
                  <Avatar url={listing.hostPhotoUri} name={listing.hostName || 'Host'} size={52} />
                </Link>
              ) : (
                <Avatar url={listing.hostPhotoUri} name={listing.hostName || 'Host'} size={52} />
              )}
              <div className="ld-host__text">
                {listing.hostUserId ? (
                  <Link to={`/u/${encodeURIComponent(listing.hostUserId)}`} className="ld-host__name">
                    Hosted by {listing.hostName || 'a local host'}
                  </Link>
                ) : (
                  <p className="ld-host__name">Hosted by {listing.hostName || 'a local host'}</p>
                )}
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
                <p className={bioOpen ? 'is-open' : ''}>{bio}</p>
                <button type="button" className="ld-link" onClick={() => setBioOpen((o) => !o)}>
                  {bioOpen ? 'Show less' : 'Read more'}
                </button>
              </div>
            ) : null}

            <ul className="ld-perks">
              {listing.instantBooking ? (
                <li>
                  <span className="ld-perks__icon">
                    <BoltIcon size={20} />
                  </span>
                  <div>
                    <p className="ld-perks__title">Instant book</p>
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
                    <p className="ld-perks__title">Longer trips cost less</p>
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
                  <p className="ld-perks__title">{km.label}</p>
                  <p className="ld-perks__text">
                    {km.unlimited
                      ? 'Drive as far as you like.'
                      : typeof overage === 'number'
                        ? `Then ${money(overage, true)} for each extra km`
                        : 'Ask your host about extra kilometres.'}
                  </p>
                </div>
              </li>
            </ul>

            {features.length > 0 ? (
              <section className="ld-section">
                <h2 className="ld-h2">Car features</h2>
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

            {listing.description ? (
              <section className="ld-section">
                <h2 className="ld-h2">About this ride</h2>
                <p className="ld-text">{listing.description}</p>
              </section>
            ) : null}

            <section className="ld-section">
              <h2 className="ld-h2">What guests say</h2>
              {reviews.length > 0 ? (
                <>
                  <ul className="ld-reviews">
                    {shownReviews.map((r) => (
                      <ReviewCard key={r.bookingId} r={r} />
                    ))}
                  </ul>
                  {reviews.length > 4 ? (
                    <Button variant="secondary" size="sm" onClick={() => setAllReviews((o) => !o)}>
                      {allReviews ? 'Show fewer' : `Show all ${reviews.length} reviews`}
                    </Button>
                  ) : null}
                </>
              ) : (
                <div className="ld-newhost">
                  <Illustration name="noRides" size={96} />
                  <div>
                    <p className="ld-newhost__title">No reviews yet</p>
                    <p className="ld-newhost__text">
                      {hostIsNew
                        ? `${listing.hostName || 'This host'} is new to Rent Your Ride. Every host is verified, and every trip has a signed agreement and check-in photos.`
                        : 'This ride has no reviews yet. Every host is verified, and every trip has a signed agreement and check-in photos.'}
                    </p>
                  </div>
                </div>
              )}
            </section>

            <section className="ld-section">
              <h2 className="ld-h2">Pickup &amp; drop-off</h2>
              {hasMap ? (
                <div className="ld-map">
                  <ListingLocationMap latitude={listing.latitude as number} longitude={listing.longitude as number} />
                </div>
              ) : null}
              <p className="ld-where">
                <PinIcon size={16} /> {place || 'Pickup area shared after booking'}
              </p>
              <p className="ld-hint">You’ll get the exact address once your booking is confirmed.</p>
              <p className="ld-hint ld-hint--safe">
                <ShieldCheckIcon size={16} /> Every trip has a signed agreement and check-in photos.
              </p>
            </section>
          </div>

        </div>
      </div>
    </PageShell>
  );
}
