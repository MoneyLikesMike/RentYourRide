import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { paymentMethodName } from '../components/account/format';
import {
  createBooking,
  previewAutoExtend,
  type AutoExtendedResult,
  type AutoExtendPreview,
  type BookingDto,
  type CreateBookingBody,
} from '../api/bookings';
import { ApiError } from '../api/http';
import { getListing, listingPhotoUrl, type ListingDetail } from '../api/listings';
import { listPaymentMethods, type StripePaymentMethod } from '../api/payments';
import { getReferralsSummary } from '../api/referrals';
import { useAuth } from '../auth/AuthContext';
import { distanceKm } from '../utils/listingCardMeta';
import { getUseTravelCredit, setUseTravelCredit } from '../utils/travelCreditPref';
import {
  freeCancelUntil,
  formatStop,
  formatTripDays,
  money,
  readTripWindow,
  tripQuery,
  windowToNavDates,
} from '../book/tripWindow';
import { useBookingQuote } from '../book/useBookingQuote';
import AddCardPanel, { getStripePromise } from '../components/AddCardPanel';
import WalletExpressCheckout, {
  hostReplyDeadlineMs,
  walletMethodLabel,
} from '../components/WalletExpressCheckout';
import {
  BookedScreen,
  CardDeclinedScreen,
  DatesBookedScreen,
  RequestSavedScreen,
  RequestSentScreen,
  type TripSummary,
} from '../components/checkout/ResultScreens';
import PageMeta from '../components/PageMeta';
import WhereField from '../components/search/WhereField';
import {
  BackIcon,
  BoltIcon,
  Button,
  CardIcon,
  CheckIcon,
  Dialog,
  GaugeIcon,
  PageShell,
  Pill,
  Segmented,
  ShieldCheckIcon,
  Skeleton,
  StarIcon,
  StateScreen,
  TextField,
  Toggle,
} from '../components/ui';
import type { SearchTripDates } from '../types/search';
import { trackEvent } from '../utils/analytics';
import { carTimeNote } from '../utils/carTime';
import { getListingDisplayRating, listingHasGuestReviews, formatListingTripLabel } from '../utils/listingRating';
import { rideName } from '../utils/rideName';
import { validateTripDates } from '../utils/tripDates';
import type { SearchPlace } from '../search/searchState';
import { useCrispAvoidBottomBar } from '../components/CrispChat';
import { formatDailyKm } from '../utils/dailyKm';

export type CheckoutNavState = {
  dates?: SearchTripDates;
  listing?: ListingDetail;
  backTo?: string;
};

type Outcome =
  | { kind: 'booked'; booking: BookingDto }
  | { kind: 'request'; booking: BookingDto }
  | { kind: 'saved'; booking: BookingDto }
  | { kind: 'declined'; message?: string }
  | { kind: 'dates-booked' };

const EXTRA_COPY: Record<'unlimitedKm' | 'fuel' | 'cleaning', { name: string; sub: string; key: 'unlimitedKm' | 'prepaidFuel' | 'prepaidClean' }> = {
  unlimitedKm: { name: 'Unlimited km', sub: 'Drive as far as you like', key: 'unlimitedKm' },
  fuel: { name: 'Prepaid fuel', sub: 'Return it on any fuel level', key: 'prepaidFuel' },
  cleaning: { name: 'Prepaid cleaning', sub: 'No need to wash it', key: 'prepaidClean' },
};

const TRIP_FEE_NOTE =
  'The trip fee helps keep the platform safe and reliable, and pays for support when you need it.';

function errorPayload(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError)) return null;
  const body = err.body;
  if (!body || typeof body !== 'object') return null;
  const msg = (body as { message?: unknown }).message;
  if (msg && typeof msg === 'object') return msg as Record<string, unknown>;
  return body as Record<string, unknown>;
}

function Stars({ value }: { value: number }) {
  return (
    <span className="ck-rate">
      <StarIcon size={13} /> <strong>{value.toFixed(1)}</strong>
    </span>
  );
}

export default function CheckoutPage() {
  useCrispAvoidBottomBar();
  const { listingId = '' } = useParams<{ listingId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const navState = (location.state as CheckoutNavState | null) ?? {};

  const trip = useMemo(
    () => readTripWindow(location.search, navState.dates),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location.search, navState.dates?.start, navState.dates?.end],
  );

  const [listing, setListing] = useState<ListingDetail | null>(navState.listing ?? null);
  const [loadFailed, setLoadFailed] = useState(false);

  const [mode, setMode] = useState<'pickup' | 'delivery'>('pickup');
  const [addressText, setAddressText] = useState('');
  const [deliveryPlace, setDeliveryPlace] = useState<SearchPlace | null>(null);
  const [extraKeys, setExtraKeys] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState('');

  const [methods, setMethods] = useState<StripePaymentMethod[]>([]);
  const [methodsLoading, setMethodsLoading] = useState(false);
  const [methodId, setMethodId] = useState<string | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [addingCard, setAddingCard] = useState(false);

  const [creditBalance, setCreditBalance] = useState(0);
  const [useCredit, setUseCredit] = useState(() => getUseTravelCredit());

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const submittingRef = useRef(false);
  const beganRef = useRef(false);
  const addInfoRef = useRef(false);

  const idempotencyKey = useRef(
    `book_${listingId}_${trip?.start ?? ''}_${trip?.end ?? ''}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
  );

  // Still have this car? Then these dates extend the trip instead of booking again (the server decides).
  const [autoExtend, setAutoExtend] = useState<AutoExtendPreview | null>(null);
  const [autoExtendNonce, setAutoExtendNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setAutoExtend(null);
    if (!isAuthenticated || !listingId || !trip) return undefined;
    previewAutoExtend(listingId, { start: trip.start, end: trip.end })
      .then((result) => {
        if (live && result) setAutoExtend(result);
      })
      .catch(() => undefined); // a normal booking is always the fallback
    return () => {
      live = false;
    };
  }, [isAuthenticated, listingId, trip?.start, trip?.end, autoExtendNonce]);
  const extending = autoExtend?.applies === true ? autoExtend : null;

  const delivers = !!listing && (listing.deliveryEnabled === true || Number(listing.deliveryPrice) > 0);
  const deliveryOn = mode === 'delivery' && delivers;

  const { quote, error: quoteError } = useBookingQuote(listing?.id, trip, {
    extraUnlimitedKm: !!extraKeys.unlimitedKm,
    extraPrepaidFuel: !!extraKeys.prepaidFuel,
    extraPrepaidClean: !!extraKeys.prepaidClean,
    deliveryEnabled: deliveryOn,
  });

  useEffect(() => {
    if (!isAuthenticated || listing || !listingId) return;
    let cancelled = false;
    getListing(listingId)
      .then((l) => {
        if (!cancelled) setListing(l);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, listing, listingId]);

  const refreshMethods = async (prefer?: string) => {
    setMethodsLoading(true);
    try {
      const list = await listPaymentMethods();
      setMethods(list);
      setMethodId((prev) => {
        if (prefer && list.some((m) => m.id === prefer)) return prefer;
        if (prev && list.some((m) => m.id === prev)) return prev;
        return list.find((m) => m.isDefault)?.id ?? list[0]?.id ?? null;
      });
    } catch {
      setMethods([]);
    } finally {
      setMethodsLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshMethods();
    getReferralsSummary()
      .then((r) => {
        const n = Number(r.creditsBalance);
        setCreditBalance(Number.isFinite(n) && n > 0 ? n : 0);
      })
      .catch(() => setCreditBalance(0));
  }, [isAuthenticated]);

  const selected = methods.find((m) => m.id === methodId) ?? null;
  const name = listing ? rideName(listing) : '';

  useEffect(() => {
    if (!listing || !quote || beganRef.current) return;
    beganRef.current = true;
    trackEvent('begin_checkout', {
      currency: 'CAD',
      value: quote.grandTotal,
      items: [{ item_id: listing.id, item_name: name }],
    });
  }, [listing, quote, name]);

  useEffect(() => {
    if (!selected || addInfoRef.current) return;
    addInfoRef.current = true;
    trackEvent('add_payment_info', { payment_type: selected.funding || 'card' });
  }, [selected]);

  const credit = useMemo(() => {
    if (extending || !quote || creditBalance <= 0 || !useCredit) return 0;
    const cap = Number(quote.travelCreditCap ?? 0);
    if (!(cap > 0)) return 0;
    return Math.round(Math.min(creditBalance, cap) * 100) / 100;
  }, [quote, creditBalance, useCredit, extending]);

  const creditCap = Number(quote?.travelCreditCap ?? 0);
  const total = extending
    ? extending.total
    : quote
      ? Math.max(0, Math.round((quote.grandTotal - credit) * 100) / 100)
      : 0;

  // Delivery radius check (host's radius, measured from the ride's approximate location).
  const radiusKm = Number(listing?.deliveryRadiusKm ?? 0);
  const deliveryDistance =
    deliveryOn &&
    deliveryPlace?.latitude != null &&
    deliveryPlace?.longitude != null &&
    typeof listing?.latitude === 'number' &&
    typeof listing?.longitude === 'number'
      ? distanceKm(listing.latitude, listing.longitude, deliveryPlace.latitude, deliveryPlace.longitude)
      : null;
  const outsideRadius = radiusKm > 0 && deliveryDistance != null && deliveryDistance > radiusKm;

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{
          from: `${location.pathname}${location.search}`,
          checkout: { dates: trip ? windowToNavDates(trip) : undefined, listing, backTo: navState.backTo },
          prompt: 'Log in to book this ride',
        }}
      />
    );
  }

  if (!trip || validateTripDates(new Date(trip.start), new Date(trip.end))) {
    return <Navigate to={`/find-your-car/${listingId}`} replace state={{ backTo: navState.backTo }} />;
  }

  const listingPath = `/find-your-car/${listingId}${tripQuery(trip)}`;
  const tz = listing?.timeZone;

  const summary: TripSummary | null = listing
    ? {
        rideName: name,
        days: formatTripDays(trip, tz),
        pickupTime: formatStop(trip.start, tz).split(', ')[1] ?? '',
        place: listing.city,
        hostName: listing.hostName,
        listingId,
        startMs: trip.start,
        endMs: trip.end,
      }
    : null;

  if (outcome && summary) {
    if (outcome.kind === 'booked') {
      return (
        <BookedScreen
          s={{
            ...summary,
            pickupAddress: outcome.booking.pickupAddress,
            bookingId: outcome.booking.id,
          }}
        />
      );
    }
    if (outcome.kind === 'request') {
      return <RequestSentScreen s={{ ...summary, bookingId: outcome.booking.id }} />;
    }
    if (outcome.kind === 'saved') {
      return <RequestSavedScreen s={{ ...summary, bookingId: outcome.booking.id }} />;
    }
    if (outcome.kind === 'dates-booked') {
      return (
        <DatesBookedScreen
          onPickDates={() => navigate(`/find-your-car/${listingId}`, { state: { backTo: navState.backTo } })}
          similarHref={navState.backTo || '/find-your-car'}
          datesLabel={summary.days}
        />
      );
    }
    if (outcome.kind === 'declined') {
      return (
        <CardDeclinedScreen
          message={outcome.message}
          onUseAnother={() => {
            setOutcome(null);
            setPayOpen(true);
            setAddingCard(true);
          }}
          onTryAgain={() => {
            setOutcome(null);
            submittingRef.current = false;
            setSubmitting(false);
          }}
        />
      );
    }
  }

  if (loadFailed) {
    return (
      <PageShell width="center" tinted>
        <StateScreen
          illustration="somethingWrong"
          title="We couldn’t load this ride"
          text="Check your connection and try again."
          actions={<Button href={listingPath}>Back to the ride</Button>}
        />
      </PageShell>
    );
  }

  const onSubmit = async () => {
    if (submittingRef.current || !listing || (!quote && !extending) || !selected) return;
    if (!extending && deliveryOn && !addressText.trim()) {
      setSubmitError('Enter the address where the host should drop it off.');
      return;
    }
    if (!extending && outsideRadius) {
      setSubmitError(`This host delivers within ${radiusKm} km of the ride.`);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    setNeedsVerification(false);

    const guestName =
      [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() || user?.fullName || 'Guest';
    const pickup = listing.pickupAddress || listing.city || '';
    const body: CreateBookingBody = {
      listingId: listing.id,
      listingSnapshot: {
        id: listing.id,
        title: listing.title,
        photos: listing.photos,
        pickupAddress: pickup,
        hostName: listing.hostName,
        hostPhotoUri: listing.hostPhotoUri,
        year: listing.vehicleData?.year,
        make: listing.vehicleData?.make,
        model: listing.vehicleData?.model,
        vehicleData: listing.vehicleData ? { ...listing.vehicleData } : undefined,
      },
      bookingDates: {
        start: trip.start,
        end: trip.end,
      },
      pickupAddress: pickup,
      dropoffAddress: deliveryOn ? addressText.trim() : pickup,
      deliveryEnabled: deliveryOn,
      extras: extending ? [] : (quote?.selectedExtras ?? []).map((e) => ({ key: e.key, label: e.label, amount: e.amount })),
      introMessage: message.trim() || undefined,
      pricing: { ...(quote ?? {}) },
      selectedPaymentMethod: {
        id: selected.id,
        type: selected.type,
        brand: selected.brand,
        last4: selected.last4,
        funding: selected.funding,
        walletType: selected.walletType ?? null,
      },
      instantBooking: listing.instantBooking === true,
      guestName,
      supportsAuthentication: true,
      useTravelCredit: credit > 0,
      creditsToApply: credit > 0 ? credit : undefined,
      ...(extending ? { autoExtend: { tripId: extending.tripId } } : {}),
    };

    const finish = (booking: BookingDto) => {
      const done = booking.autoExtended as AutoExtendedResult | undefined;
      if (done) {
        // Same result scenes as an extension from the trip: requested (host answers) or approved.
        trackEvent(done.outcome === 'approved' ? 'extension_approved' : 'extension_requested', {
          days: done.days,
          value: done.amount,
          currency: 'CAD',
        });
        const q = new URLSearchParams({
          outcome: done.outcome,
          days: String(done.days),
          amount: String(done.amount),
          newEndMs: String(done.newEndMs),
          prevEndMs: String(done.previousEndMs),
        });
        navigate(`/profile/trips/${encodeURIComponent(done.tripId)}/extension?${q.toString()}`, {
          replace: true,
          state: { fromCheckout: true },
        });
        return;
      }
      const status = String(booking.status || '');
      trackEvent(
        status === 'confirmed' ? 'booking_confirmed' : status === 'awaiting_verification' ? 'booking_saved' : 'booking_requested',
        { currency: 'CAD', value: total, item_id: listing.id },
      );
      // The real status decides the screen, never the listing's instant-book setting.
      if (status === 'confirmed') setOutcome({ kind: 'booked', booking });
      else if (status === 'awaiting_verification') setOutcome({ kind: 'saved', booking });
      else setOutcome({ kind: 'request', booking });
      window.scrollTo({ top: 0 });
    };

    try {
      let booking: BookingDto;
      try {
        booking = await createBooking(body, idempotencyKey.current);
      } catch (err) {
        const p = errorPayload(err);
        if (
          err instanceof ApiError &&
          err.status === 402 &&
          p?.code === 'PAYMENT_AUTHENTICATION_REQUIRED' &&
          typeof p.clientSecret === 'string' &&
          typeof p.paymentIntentId === 'string'
        ) {
          const stripe = await getStripePromise();
          if (!stripe) throw new Error('Card verification isn’t available right now.');
          const result = await stripe.handleNextAction({ clientSecret: p.clientSecret });
          if (result.error) {
            submittingRef.current = false;
            setSubmitting(false);
            setOutcome({
              kind: 'declined',
              message: 'Your bank couldn’t verify this card. You haven’t been charged and nothing is booked.',
            });
            return;
          }
          booking = await createBooking({ ...body, stripePaymentIntentId: p.paymentIntentId }, idempotencyKey.current);
        } else {
          throw err;
        }
      }
      finish(booking);
    } catch (err) {
      submittingRef.current = false;
      setSubmitting(false);
      const p = errorPayload(err);
      const text = err instanceof Error ? err.message : 'Booking failed';
      if (extending && p?.code === 'AUTO_EXTEND_CHANGED') {
        setSubmitError(typeof p.message === 'string' ? p.message : 'Your trip changed. Please check the details and try again.');
        setAutoExtendNonce((n) => n + 1);
        return;
      }
      if (p?.code === 'VERIFICATION_INCOMPLETE') {
        setNeedsVerification(true);
        setSubmitError('Finish your account checks before booking. Your trip details are kept.');
        return;
      }
      if (err instanceof ApiError && err.status === 409 && /no longer available|blocked|booked/i.test(text)) {
        setOutcome({ kind: 'dates-booked' });
        return;
      }
      if (/declin|insufficient|card|bank|payment/i.test(text) && !/not configured/i.test(text)) {
        setOutcome({ kind: 'declined', message: text });
        return;
      }
      setSubmitError(text);
    }
  };

  const photo = listing ? listingPhotoUrl(listing) : null;
  const rating = listing ? getListingDisplayRating(listing) : null;
  const cancel = freeCancelUntil(trip.start, tz);
  const extraRows = listing
    ? (['unlimitedKm', 'fuel', 'cleaning'] as const)
        .map((k) => ({ k, cfg: listing.extras?.[k] as { enabled?: boolean; price?: number | string } | undefined }))
        .filter((r) => r.cfg?.enabled)
    : [];
  const canSubmit = extending
    ? !!selected && !submitting
    : !!quote && !!selected && !quoteError && !submitting && !outsideRadius;
  const instant = listing?.instantBooking === true;

  return (
    <PageShell width="content" pageBg="page">
      <PageMeta title="Review and request | Rent Your Ride" noindex />
      <div className="ck">
        <button type="button" className="ld-back" onClick={() => navigate(listingPath)}>
          <BackIcon size={16} /> Back to the ride
        </button>
        <h1 className="ck-title">{extending ? 'Extend your trip' : instant ? 'Review and book' : 'Review and request'}</h1>
        {autoExtend?.message ? (
          <p className="ck-notice" role="status">
            {autoExtend.message}
          </p>
        ) : null}

        {!listing ? (
          <div className="ck-cols" aria-busy="true">
            <div className="ck-main">
              <Skeleton height={190} radius={28} />
              <Skeleton height={190} radius={28} />
            </div>
            <Skeleton height={380} radius={28} />
          </div>
        ) : (
          <div className="ck-cols">
            <div className="ck-main">
              {extending ? null : (
              <section className="ck-card" aria-labelledby="ck-get">
                <h2 id="ck-get" className="ck-h2">
                  How you’ll get it
                </h2>
                {delivers ? (
                  <Segmented
                    label="How you’ll get it"
                    value={mode}
                    onChange={(v) => setMode(v as 'pickup' | 'delivery')}
                    options={[
                      { value: 'pickup', label: 'Pick up' },
                      {
                        value: 'delivery',
                        label: Number(listing.deliveryPrice) > 0 ? `Delivery · ${money(Number(listing.deliveryPrice))}` : 'Delivery',
                      },
                    ]}
                  />
                ) : null}
                {deliveryOn ? (
                  <div className="ck-delivery">
                    <div className="ck-where">
                      <span className="ck-where__label">Delivery address</span>
                      <WhereField
                        text={addressText}
                        onTextChange={(t) => {
                          setAddressText(t);
                          setDeliveryPlace(null);
                        }}
                        onPick={setDeliveryPlace}
                        placeholder="Street address"
                        showRecents={false}
                        preciseLocation
                        aria-label="Delivery address"
                      />
                    </div>
                    {outsideRadius ? (
                      <p className="ck-error" role="alert">
                        This host delivers within {radiusKm} km of the ride. Pick an address closer by or choose pick up.
                      </p>
                    ) : null}
                    <p className="ck-hint">
                      Dropped off at {formatStop(trip.start, tz).split(', ')[1]}. The host picks it up from here after.
                    </p>
                  </div>
                ) : (
                  <p className="ck-hint">
                    Pick up at {formatStop(trip.start, tz).split(', ')[1]}. You’ll get the exact address once your
                    booking is confirmed.
                  </p>
                )}
                <p className="ck-hint">{carTimeNote(tz)}</p>
              </section>
              )}

              {!extending && extraRows.length > 0 ? (
                <section className="ck-card" aria-labelledby="ck-extras">
                  <div className="ck-card__head">
                    <h2 id="ck-extras" className="ck-h2">
                      Add extras
                    </h2>
                    <span className="ck-optional">Optional</span>
                  </div>
                  <div className="ck-extras">
                    {extraRows.map(({ k, cfg }) => {
                      const copy = EXTRA_COPY[k];
                      const on = !!extraKeys[copy.key];
                      const price = Number(cfg?.price);
                      return (
                        <button
                          key={k}
                          type="button"
                          className={`ck-extra${on ? ' is-on' : ''}`}
                          aria-pressed={on}
                          onClick={() => setExtraKeys((s) => ({ ...s, [copy.key]: !s[copy.key] }))}
                        >
                          <span className="ck-extra__check" aria-hidden>
                            {on ? <CheckIcon size={14} /> : null}
                          </span>
                          <span className="ck-extra__name">{copy.name}</span>
                          <span className="ck-extra__sub">{copy.sub}</span>
                          {Number.isFinite(price) && price > 0 ? <span className="ck-extra__price">{money(price)}</span> : null}
                        </button>
                      );
                    })}
                  </div>
                </section>
              ) : null}

              {extending ? null : (
              <section className="ck-card" aria-labelledby="ck-hi">
                <h2 id="ck-hi" className="ck-h2">
                  Say hi to {listing.hostName || 'your host'}
                </h2>
                <TextField
                  multiline
                  rows={3}
                  label="Message (optional)"
                  placeholder="What’s the trip for?"
                  value={message}
                  maxLength={2000}
                  onChange={(e) => setMessage((e.target as HTMLTextAreaElement).value)}
                />
              </section>
              )}

              <section className="ck-card" aria-labelledby="ck-pay">
                <h2 id="ck-pay" className="ck-h2">
                  Pay with
                </h2>
                {methodsLoading && methods.length === 0 ? <Skeleton height={56} radius={18} /> : null}
                {!methodsLoading ? (
                  <WalletExpressCheckout
                    className="ck-wallet"
                    tripTotalDollars={total}
                    deferredPaymentDateMs={hostReplyDeadlineMs({
                      instantBooking: instant,
                      pickupMs: trip?.start ?? null,
                    })}
                    footer="or-card"
                    dark={typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'}
                    onSaved={async ({ paymentMethodId }) => {
                      await refreshMethods(paymentMethodId);
                    }}
                    onError={(message) => setSubmitError(message)}
                  />
                ) : null}
                {selected ? (
                  <div className="ck-pay">
                    <span className="ck-pay__icon" aria-hidden>
                      <CardIcon size={20} />
                    </span>
                    <span className="ck-pay__text">
                      {walletMethodLabel({
                        walletType: selected.walletType,
                        brand: selected.brand,
                        last4: selected.last4,
                      })}
                    </span>
                    <button
                      type="button"
                      className="ld-link"
                      aria-label={`Change payment method (${walletMethodLabel(selected)})`}
                      onClick={() => setPayOpen(true)}
                    >
                      Change
                    </button>
                  </div>
                ) : !methodsLoading ? (
                  <div className="ck-pay ck-pay--empty">
                    <span className="ck-pay__text">Add a card to continue. It isn’t charged until the host says yes.</span>
                    <Button
                      size="sm"
                      onClick={() => {
                        setAddingCard(true);
                        setPayOpen(true);
                      }}
                    >
                      Add a card
                    </Button>
                  </div>
                ) : null}
              </section>

              <section className="ck-submit">
                <p className="ck-terms">
                  I agree to the total, the <Link to="/terms-conditions?section=terms-of-service">Terms of Service</Link>, the{' '}
                  <Link to="/terms-conditions?section=cancelation">cancellation policy</Link> and the{' '}
                  <Link to="/terms-conditions?section=privacy">Privacy Policy</Link>.
                </p>
                {submitError ? (
                  <p className="ck-error" role="alert">
                    {submitError}{' '}
                    {needsVerification ? (
                      <Link
                        to="/verify-licence"
                        state={{ from: `${location.pathname}${location.search}`, fromState: location.state ?? undefined }}
                      >
                        Finish your checks
                      </Link>
                    ) : null}
                  </p>
                ) : null}
                {quoteError ? (
                  <p className="ck-error" role="alert">
                    {quoteError}
                  </p>
                ) : null}
                <Button full loading={submitting} disabled={!canSubmit} onClick={() => void onSubmit()}>
                  {extending ? 'Extend trip' : instant ? 'Book instantly' : 'Request to book'}
                </Button>
                <p className="ck-hint ck-hint--center">
                  {extending
                    ? extending.needsHost
                      ? `${listing.hostName || 'Your host'} will be asked to approve the extra days. Your card is held now and only charged if they approve.`
                      : 'Your new return time is confirmed the moment you extend.'
                    : instant
                      ? 'Your trip is confirmed the moment you book.'
                      : 'Hosts have up to 8 hours to reply, or the request is cancelled and you aren’t charged.'}
                </p>
              </section>
            </div>

            <aside className="ck-summary" aria-label="Trip summary">
              {photo ? <img className="ck-summary__photo" src={photo} alt={name} /> : <div className="ck-summary__photo" />}
              <div className="ck-summary__body">
                <h2 className="ck-summary__name">{name}</h2>
                <p className="ck-summary__meta">
                  {listingHasGuestReviews(listing) && rating != null ? <Stars value={rating} /> : <Pill tone="yellow">New host</Pill>}
                  <span>{formatListingTripLabel(listing)}</span>
                </p>
                <p className="ck-summary__dates">
                  {formatTripDays(trip, tz)} · {formatStop(trip.start, tz).split(', ')[1]}
                </p>
                {!cancel.ended ? (
                  <p className="ck-summary__cancel">
                    <ShieldCheckIcon size={16} /> Free cancellation until {cancel.label}
                  </p>
                ) : null}

                {extending ? (
                  <dl className="ck-lines">
                    <div>
                      <dt>
                        Extension · {extending.days} {extending.days === 1 ? 'day' : 'days'}
                      </dt>
                      <dd>{money(extending.total, true)}</dd>
                    </div>
                    <div className="ck-lines__total">
                      <dt>Total (CAD)</dt>
                      <dd>{money(extending.total, true)}</dd>
                    </div>
                  </dl>
                ) : quote ? (
                  <dl className="ck-lines">
                    <div>
                      <dt>
                        {money(quote.pricePerDay)} × {quote.tripDays} {quote.tripDays === 1 ? 'day' : 'days'}
                      </dt>
                      <dd>{money(quote.baseTripSubtotal, true)}</dd>
                    </div>
                    {quote.tripDiscountSavings > 0 ? (
                      <div className="ck-lines__discount">
                        <dt>
                          {quote.appliesMonthlyDiscount
                            ? `Monthly discount (${listing.monthlyDiscount || `${quote.monthlyDiscountPct}%`})`
                            : `Weekly discount (${listing.weeklyDiscount || `${quote.weeklyDiscountPct}%`})`}
                        </dt>
                        <dd>− {money(quote.tripDiscountSavings, true)}</dd>
                      </div>
                    ) : null}
                    {(quote.selectedExtras ?? []).map((e) => (
                      <div key={e.key} className="ck-lines__extra">
                        <dt>{e.label}</dt>
                        <dd>{money(e.amount, true)}</dd>
                      </div>
                    ))}
                    <div>
                      <dt title={TRIP_FEE_NOTE}>Trip fee</dt>
                      <dd>{money(quote.tripFee, true)}</dd>
                    </div>
                    {creditBalance > 0 && creditCap > 0 ? (
                      <div className="ck-credit">
                        <dt>
                          <span className="ck-credit__name">Travel credit</span>
                          <span className="ck-credit__sub">
                            {money(creditBalance, true)} available · covers the trip price
                          </span>
                        </dt>
                        <dd>
                          <Toggle
                            checked={useCredit}
                            onChange={(on) => {
                              setUseCredit(on);
                              setUseTravelCredit(on);
                            }}
                            label="Use travel credit"
                          />
                          <span className={useCredit ? 'ck-lines__discount' : ''}>
                            {useCredit && credit > 0 ? `− ${money(credit, true)}` : ''}
                          </span>
                        </dd>
                      </div>
                    ) : null}
                    <div className="ck-lines__total">
                      <dt>Total (CAD)</dt>
                      <dd>{money(total, true)}</dd>
                    </div>
                  </dl>
                ) : (
                  <div className="ck-lines-skel">
                    <Skeleton height={16} />
                    <Skeleton height={16} />
                    <Skeleton height={24} />
                  </div>
                )}

                {!extending && quote ? (
                  <div className="ck-km">
                    <span className="ck-km__icon">
                      <GaugeIcon size={20} />
                    </span>
                    <span>
                      <span className="ck-km__title">Kilometres included</span>
                      <span className="ck-km__sub">{formatDailyKm(listing.dailyKm)}</span>
                    </span>
                    <strong>{quote.kmIncludedLabel}</strong>
                  </div>
                ) : null}
                {!extending && credit > 0 ? (
                  <p className="ck-hint">
                    Credit comes off the trip price, not the trip fee, deposits or after-trip charges. Turn it off to save
                    it for later.
                  </p>
                ) : null}
                {instant ? (
                  <p className="ck-instant">
                    <BoltIcon size={14} /> Instant book
                  </p>
                ) : null}
              </div>
            </aside>
          </div>
        )}
      </div>

      <Dialog
        open={payOpen}
        onClose={() => {
          setPayOpen(false);
          setAddingCard(false);
        }}
        title={addingCard ? 'Add a card' : 'Pay with'}
      >
        {addingCard ? (
          <AddCardPanel
            redesigned
            onSaved={(id) => {
              setAddingCard(false);
              setPayOpen(false);
              void refreshMethods(id);
            }}
            onCancel={() => setAddingCard(false)}
          />
        ) : (
          <div className="ck-methods">
            <WalletExpressCheckout
              className="ck-wallet"
              tripTotalDollars={total}
              deferredPaymentDateMs={hostReplyDeadlineMs({
                instantBooking: instant,
                pickupMs: trip?.start ?? null,
              })}
              footer="or-card"
              dark={typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'}
              onSaved={async ({ paymentMethodId }) => {
                setAddingCard(false);
                setPayOpen(false);
                setSubmitError(null);
                await refreshMethods(paymentMethodId);
              }}
              onError={(message) => setSubmitError(message)}
            />
            {submitError ? (
              <p className="ck-error" role="alert">
                {submitError}
              </p>
            ) : null}
            <ul role="radiogroup" aria-label="Cards">
              {methods.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={m.id === methodId}
                    aria-label={paymentMethodName({ walletType: m.walletType, brand: m.brand, last4: m.last4 })}
                    className={`ck-method${m.id === methodId ? ' is-on' : ''}`}
                    onClick={() => {
                      setMethodId(m.id);
                      setPayOpen(false);
                    }}
                  >
                    <CardIcon size={20} />
                    <span>
                      {walletMethodLabel({
                        walletType: m.walletType,
                        brand: m.brand,
                        last4: m.last4,
                      })}
                    </span>
                    {m.id === methodId ? <CheckIcon size={18} /> : null}
                  </button>
                </li>
              ))}
            </ul>
            <Button variant="secondary" full onClick={() => setAddingCard(true)}>
              Add a card
            </Button>
          </div>
        )}
      </Dialog>
    </PageShell>
  );
}
