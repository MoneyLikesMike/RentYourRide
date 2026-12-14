import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { extensionCalendarFor, tripCalendarFor } from '../../components/illustrations/sceneCalendar';
import { Link } from 'react-router-dom';
import {
  acceptBooking,
  cancelBooking,
  cancelBookingPreview,
  declineBooking,
  previewAfterTripCharges,
  quoteAfterTripCharges,
  quoteExtension,
  requestAfterTripHelp,
  requestExtension,
  respondExtension,
  submitAfterTripCharges,
  submitReport,
  submitReview,
  updateBookingPaymentMethod,
  uploadConditionPhoto,
  type CancelPreview,
  type ChargePreview,
  type ChargeQuote,
  type ChargeSelection,
  type ChargeType,
  type ExtensionQuote,
} from '../../api/bookings';
import { ApiError } from '../../api/http';
import { POLICY_COPY } from '../../constants/rentalPolicy.generated';
import { getStripePromise } from '../../components/AddCardPanel';
import WalletExpressCheckout, { walletMethodLabel } from '../../components/WalletExpressCheckout';
import { listPaymentMethods, type StripePaymentMethod } from '../../api/payments';
import { Celebration } from '../../components/trips/Celebration';
import { ChargeSwitchRow, ReceiptLines, type ReceiptLine } from '../../components/trips/parts';
import { IconLine, Lightbox, mediaSrc, PersonCard } from '../../components/trips/TripUi';
import {
  Button,
  CalendarIcon,
  CameraIcon,
  Chip,
  ClockIcon,
  Dialog,
  FuelIcon,
  GaugeIcon,
  ImageIcon,
  MinusIcon,
  PinIcon,
  PlusIcon,
  Radio,
  SmokeIcon,
  SparkleIcon,
  StarIcon,
  TextField,
} from '../../components/ui';
import { trackEvent } from '../../utils/analytics';
import { photoCaptions } from '../../utils/checkInSteps';
import { extensionCalendarLine, guestFirstName, hostEarnLines, monthDay, zoneWhenParts } from '../../utils/hostTripCopy';
import { getHostNetEarnings, hostNoShowEarnings } from '../../utils/hostBookingEarnings';
import { resizePhoto } from '../../utils/photoQueue';
import { directionsHref, formatAddressLine } from '../../utils/formatAddress';
import { formatReturnClock, formatTripRangeShort } from '../../utils/tripLocalDate';
import { afterTripGuestLines, cardLast4, cardName, extraLines, FUEL_LABEL, guestTripLines, moneyLabel, photoList } from '../../utils/tripMoney';
import { openTripHelp, useMessageTrip } from '../../utils/tripActions';
import { displayTitle, formatMoney, modelName, personName, tripNumber, tripZone, type Trip } from '../../utils/tripsList';
import { useHostBookings } from './HostTrip';
import { atLabel, tripRange, whenParts } from './GuestTrip';

const DAY = 86400000;

type ActionProps = { booking: Trip; onClose: () => void; onChanged: () => void };

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

function errorPayload(err: unknown): Record<string, unknown> | null {
  if (!(err instanceof ApiError)) return null;
  const body = err.body;
  if (!body || typeof body !== 'object') return null;
  const msg = (body as { message?: unknown }).message;
  if (msg && typeof msg === 'object') return msg as Record<string, unknown>;
  return body as Record<string, unknown>;
}

function base(booking: Trip) {
  return `/profile/trips/${encodeURIComponent(booking.id)}`;
}

function Shell({ title, onClose, children, wide, dismissible = true }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; dismissible?: boolean }) {
  return (
    <Dialog open onClose={onClose} title={title} showTitle={false} variant={wide ? 'wide' : 'default'} dismissible={dismissible}>
      <div className="trip-dialog">{children}</div>
    </Dialog>
  );
}

function Stars({ value, onChange, words }: { value: number; onChange: (n: number) => void; words: string[] }) {
  const row = useRef<HTMLDivElement | null>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    const next = e.key === 'Home' ? 1 : e.key === 'End' ? 5 : step ? Math.min(5, Math.max(1, value + step)) : 0;
    if (!next) return;
    e.preventDefault();
    onChange(next);
    row.current?.querySelectorAll<HTMLButtonElement>('[role=radio]')[next - 1]?.focus();
  };
  return (
    <div className="trip-stars">
      <div className="trip-stars__row" role="radiogroup" aria-label="Rating" ref={row} onKeyDown={onKeyDown}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? '' : 's'}`}
            tabIndex={value === n ? 0 : -1}
            className={`trip-stars__star${n <= value ? ' is-on' : ''}`}
            onClick={() => onChange(n)}
          >
            <StarIcon size={34} />
          </button>
        ))}
      </div>
      <p className="trip-stars__word" aria-live="polite">{words[value] || ''}</p>
    </div>
  );
}

// ─── Extend (guest) ────────────────────────────────────────────────────────────


/** The month and days for the extension calendar art: the new return date in the trip's time zone. */
function extensionCalendar(booking: Trip, fromMs: number | undefined, toMs: number | undefined, days?: number | null) {
  return extensionCalendarFor(booking.bookingDates, booking.listingSnapshot, fromMs, toMs, days);
}

export function ExtendDialog({ booking, onClose, onChanged }: ActionProps) {
  const [days, setDays] = useState(1);
  const [quote, setQuote] = useState<ExtensionQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ days: number; total: number; newEnd: number } | null>(null);
  const [payMethods, setPayMethods] = useState<StripePaymentMethod[]>([]);
  const [walletOpen, setWalletOpen] = useState(false);
  const idem = useRef(`ext-${booking.id}-${Date.now()}`);
  const host = personName(booking, 'host');
  const pending = booking.status === 'extension_pending';
  const currentEnd = Number(booking.bookingDates?.end || 0);
  const newEnd = currentEnd + days * DAY;
  const message = useMessageTrip(booking.id);

  useEffect(() => {
    let live = true;
    listPaymentMethods()
      .then((rows) => {
        if (live) setPayMethods(rows);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [booking.id]);
  const defaultWallet = payMethods.find((m) => m.isDefault) || payMethods[0] || null;

  useEffect(() => {
    if (pending || !currentEnd || days < 1) {
      setLoading(false);
      return;
    }
    let live = true;
    setLoading(true);
    setError('');
    quoteExtension(booking.id, currentEnd + days * DAY)
      .then((q) => {
        if (!live) return;
        setQuote(q);
        const max = Number(q?.maxExtraDays);
        if (Number.isFinite(max) && max >= 1 && days > max) setDays(max);
      })
      .catch((err) => live && setError(errorText(err, 'Could not price this extension.')))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [booking.id, currentEnd, days, pending]);

  const maxDays = Number(quote?.maxExtraDays);
  const noRoom = quote?.available === false || (Number.isFinite(maxDays) && maxDays < 1);
  const atMax = noRoom || (Number.isFinite(maxDays) && days >= maxDays);
  const priced = !noRoom && Number(quote?.baseTripSubtotal) > 0;
  const total = Number(quote?.grandTotal);
  const until = formatReturnClock({ ...booking.bookingDates, end: newEnd, endDate: undefined }, booking.listingSnapshot);
  // After the return time and the grace period: the API prices from the original return time and adds the late extension fee.
  const lateExtensionTotal = Number(quote?.lateExtensionTotal);
  const lateExtension = quote?.lateExtensionApplies === true && Number.isFinite(lateExtensionTotal) && lateExtensionTotal > 0;
  const lines: ReceiptLine[] = [];
  if (quote) {
    const d = Number(quote.tripDays) || 1;
    lines.push({ label: `${formatMoney(Number(quote.pricePerDay))} × ${d} ${d === 1 ? 'day' : 'days'}`, amount: formatMoney(Number(quote.baseTripSubtotal)) });
    if (Number(quote.tripDiscountSavings) > 0) {
      const kind = quote.appliesMonthlyDiscount ? 'Monthly' : 'Weekly';
      const pct = quote.appliesMonthlyDiscount ? quote.monthlyDiscountPct : quote.weeklyDiscountPct;
      lines.push({ label: `${kind} discount (${quote.totalTripDays}-day trip, ${pct}%)`, amount: `−${formatMoney(Number(quote.tripDiscountSavings))}` });
    }
    lines.push({ label: 'Trip fee (10%)', amount: formatMoney(Number(quote.tripFee)) });
    if (lateExtension) lines.push({ label: 'Late extension fee', amount: formatMoney(lateExtensionTotal) });
  }

  const submit = async () => {
    if (noRoom || days < 1 || busy) return;
    setBusy(true);
    setError('');
    const body = { newEndMs: newEnd, supportsAuthentication: true };
    try {
      try {
        await requestExtension(booking.id, body, idem.current);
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
          if (result.error) throw new Error('Your bank couldn’t verify this card. You haven’t been charged and nothing changed.');
          await requestExtension(booking.id, { ...body, stripePaymentIntentId: p.paymentIntentId }, idem.current);
        } else {
          throw err;
        }
      }
      trackEvent('extension_requested', { days, value: total, currency: 'CAD' });
      setSent({ days, total, newEnd });
      onChanged();
    } catch (err) {
      setError(errorText(err, 'Could not request the extension.'));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    const when = formatReturnClock({ ...booking.bookingDates, end: sent.newEnd, endDate: undefined }, booking.listingSnapshot);
    return (
      <Shell title="Request sent" onClose={onClose}>
        <Celebration
          scene="extensionRequested"
          calendar={extensionCalendar(booking, Number(booking.bookingDates?.end), sent.newEnd)}
          title="Request sent"
          subtitle={`${host} has been asked to extend your trip to ${when}. Until they approve, your return time stays the same.`}
          chips={[{ label: `+${sent.days} day${sent.days === 1 ? '' : 's'}` }, ...(sent.total > 0 ? [{ label: `${formatMoney(sent.total)} if approved` }] : [])]}
          actions={
            <>
              <Button onClick={onClose}>Back to my trip</Button>
              <Button variant="secondary" onClick={message.open} loading={message.busy}>
                Message {host}
              </Button>
            </>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell title="Extend trip" onClose={onClose}>
      <h2 className="trip-dialog__title">Need it longer?</h2>
      {noRoom ? null : <p className="trip-muted">Your host gets a request and can approve it in one click.</p>}
      {pending ? (
        <p className="trip-body">{`You already asked to extend this trip. Waiting for ${host}.`}</p>
      ) : noRoom ? (
        <p className="trip-body">You can't extend — the ride is booked right after your trip.</p>
      ) : (
        <div className="trip-stepper">
          <button type="button" className="trip-stepper__btn" aria-label="One day less" disabled={days <= 1} onClick={() => setDays((n) => Math.max(1, n - 1))}>
            <MinusIcon size={20} />
          </button>
          <div className="trip-stepper__copy">
            <p className="trip-stepper__days">{`+${days} ${days === 1 ? 'day' : 'days'}`}</p>
            <p className="trip-muted">New return: {until.replace(':00', '')}</p>
          </div>
          <button type="button" className="trip-stepper__btn trip-stepper__btn--plus" aria-label="One day more" disabled={atMax} onClick={() => setDays((n) => n + 1)}>
            <PlusIcon size={20} />
          </button>
        </div>
      )}
      {quote?.limitLabel && !noRoom && !pending ? <p className="trip-muted">{quote.limitLabel}</p> : null}
      {loading && !noRoom && !pending ? <p className="trip-muted">Pricing…</p> : null}
      {!loading && priced ? (
        <>
          <ReceiptLines lines={lines} total={Number.isFinite(total) ? { label: 'Total', amount: formatMoney(total) } : undefined} />
          {lateExtension ? <p className="trip-note">{POLICY_COPY.lateExtensionNote}</p> : null}
          <div className="trip-kv">
            <span>Kilometres added</span>
            <span>{quote?.kmAddedLabel || 'Unlimited'}</span>
          </div>
          <div className="trip-kv">
            <span>New return</span>
            <span>{until}</span>
          </div>
        </>
      ) : null}
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions">
        {pending || noRoom ? (
          <Button full variant="secondary" onClick={onClose}>
            Back to my trip
          </Button>
        ) : (
          <Button full onClick={submit} loading={busy} disabled={loading || (Number.isFinite(maxDays) && days > maxDays)}>
            Request extension
          </Button>
        )}
        {!noRoom && Number.isFinite(total) && total > 0 ? (
          <>
            <p className="trip-muted trip-center">
              {`We'll hold ${formatMoney(total)} on ${
                defaultWallet
                  ? walletMethodLabel(defaultWallet)
                  : cardName(booking)
              }. You're only charged if ${host} approves.`}
            </p>
            <button
              type="button"
              className="ld-link trip-center"
              onClick={() => setWalletOpen((v) => !v)}
            >
              {walletOpen ? 'Hide wallet options' : 'Use Apple Pay or Google Pay'}
            </button>
            {walletOpen ? (
              <WalletExpressCheckout
                className="trip-wallet"
                tripTotalDollars={total}
                deferredPaymentDateMs={
                  Number(booking.replyDeadline) > 0
                    ? Number(booking.replyDeadline)
                    : Date.now() + 8 * 60 * 60 * 1000
                }
                footer="or-card"
                dark={typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'}
                onSaved={async ({ paymentMethodId }) => {
                  try {
                    await updateBookingPaymentMethod(booking.id, paymentMethodId);
                    const rows = await listPaymentMethods();
                    setPayMethods(rows);
                    setWalletOpen(false);
                    onChanged();
                  } catch (err) {
                    setError(errorText(err, 'Could not switch payment method.'));
                  }
                }}
                onError={(message) => setError(message)}
              />
            ) : null}
          </>
        ) : null}
      </div>
    </Shell>
  );
}

/**
 * Extension requested / approved / not approved. Opened once from the trip page, from notification links,
 * and straight from checkout when a booking became an extension (the query carries the numbers).
 */
export function ExtensionResultDialog({
  booking,
  outcome,
  onClose,
  shown,
}: {
  booking: Trip;
  outcome: 'requested' | 'approved' | 'declined';
  onClose: () => void;
  shown?: { days?: number; amount?: number; newEndMs?: number; prevEndMs?: number };
}) {
  const host = personName(booking, 'host');
  const message = useMessageTrip(booking.id);
  const ext: Record<string, any> = booking.extension || {};
  const prev = Number(shown?.prevEndMs) || Number(ext.previousEndMs);
  const next = Number(shown?.newEndMs) || Number(ext.newEndMs);
  const when = formatReturnClock(
    outcome === 'declined' ? booking.bookingDates : { ...booking.bookingDates, end: next || booking.bookingDates?.end, endDate: undefined },
    booking.listingSnapshot,
  );
  // The API folds a merge's rows into one outcome: first start, last end, every day added.
  const dayCount = Number(shown?.days) > 0
    ? Number(shown?.days)
    : Number(ext.days) > 0
      ? Number(ext.days)
      : prev && next ? Math.max(1, Math.round((next - prev) / DAY)) : null;
  const combined = outcome === 'approved' && !shown && typeof ext.merged?.tripNumber === 'string' ? String(ext.merged.tripNumber) : '';
  const extraDays = outcome === 'approved' ? dayCount : null;
  const dropoff = formatAddressLine(booking.dropoffAddress || booking.pickupAddress || booking.listingSnapshot?.pickupAddress);
  if (outcome === 'requested') {
    const days = dayCount || 1;
    const cost = Number(shown?.amount);
    return (
      <Shell title="Request sent" onClose={onClose}>
        <Celebration
          scene="extensionRequested"
          calendar={extensionCalendar(booking, Number(ext.previousEndMs) || Number(shown?.prevEndMs) || Number(booking.bookingDates?.end), next)}
          title="Request sent"
          subtitle={`${host} has been asked to extend your trip to ${when}. Until they approve, your return time stays the same.`}
          chips={[{ label: `+${days} day${days === 1 ? '' : 's'}` }, ...(Number.isFinite(cost) && cost > 0 ? [{ label: `${formatMoney(cost)} if approved` }] : [])]}
          actions={
            <>
              <Button onClick={onClose}>Back to my trip</Button>
              <Button variant="secondary" onClick={message.open} loading={message.busy}>
                Message {host}
              </Button>
            </>
          }
        />
      </Shell>
    );
  }
  if (outcome === 'approved') {
    return (
      <Shell title={combined ? 'Trips combined' : 'Trip extended'} onClose={onClose}>
        <Celebration
          scene="extensionApproved"
          calendar={extensionCalendar(booking, prev, next, extraDays)}
          title={combined ? 'Your trips are combined' : 'Trip extended!'}
          subtitle={combined ? `${combined} is now part of this trip. New return: ${when}.` : `New return: ${when}.`}
          chips={extraDays ? [{ label: `+${extraDays} day${extraDays === 1 ? '' : 's'}` }] : []}
          actions={<Button onClick={onClose}>View trip</Button>}
        />
      </Shell>
    );
  }
  return (
    <Shell title="Extension not approved" onClose={onClose}>
      <Celebration
        scene="extensionDeclined"
        title="Extension not approved"
        subtitle={`Please return the ride by ${when}.`}
        actions={
          <>
            {dropoff ? (
              <Button href={directionsHref(dropoff)} target="_blank">
                Get directions
              </Button>
            ) : null}
            <Button variant="secondary" onClick={message.open} loading={message.busy}>
              Message {host}
            </Button>
          </>
        }
      />
    </Shell>
  );
}

// ─── Cancel (guest and host) ───────────────────────────────────────────────────

const CANCEL_REASONS = ['Plans changed', 'Found another ride', 'Booked by mistake', 'Other'];

export function CancelDialog({ booking, onClose, onChanged, viewer }: ActionProps & { viewer: 'guest' | 'host' }) {
  const [reason, setReason] = useState<string | null>(null);
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ refund: number | null } | null>(null);
  const paid = Number(booking.pricing?.grandTotal);
  const last4 = cardLast4(booking);
  const waiting = booking.status === 'pending_host' || booking.status === 'awaiting_verification';
  const guest = guestFirstName(booking);

  useEffect(() => {
    let live = true;
    cancelBookingPreview(booking.id)
      .then((p) => live && setPreview(p))
      .catch(() => live && setPreview(null))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [booking.id]);

  const num = (a: unknown, b: unknown, div = 1) => (Number.isFinite(Number(a)) ? Number(a) : Number.isFinite(Number(b)) ? Number(b) / div : null);
  const refund = preview ? num(preview.refundDollars, preview.refundCents, 100) : null;
  const kept = preview ? num(preview.keptGuestDollars, preview.keptGuestCents, 100) : null;
  const refundLabel = loading ? '…' : refund == null ? 'per the cancellation policy' : refund > 0 ? formatMoney(refund) : 'No refund';

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await cancelBooking(booking.id, reason || undefined);
      trackEvent('trip_cancelled', { role: viewer, reason: reason || 'none' });
      setDone({ refund });
      onChanged();
    } catch (err) {
      setError(errorText(err, 'Could not cancel this trip.'));
      setBusy(false);
    }
  };

  if (done) {
    const amount = done.refund ?? paid;
    return (
      <Shell title="Trip cancelled" onClose={onClose}>
        <Celebration
          scene="tripCancelled"
          title={viewer === 'host' ? 'Booking cancelled' : waiting ? 'Request cancelled' : 'Trip cancelled'}
          subtitle={
            viewer === 'host'
              ? `${guest} gets a full refund and we've let them know.`
              : amount === 0
                ? 'No refund for this cancellation.'
                : `Your refund of ${formatMoney(amount)} goes back to ${last4 ? `the card ending ${last4}` : 'the card you paid with'}.`
          }
          actions={
            viewer === 'host' ? (
              <Button href="/profile/trips?role=host">Back to trips</Button>
            ) : (
              <>
                <Button href="/find-your-car">Find another ride</Button>
                <Button variant="secondary" href="/profile/trips">
                  Back to trips
                </Button>
              </>
            )
          }
        />
      </Shell>
    );
  }

  return (
    <Shell title="Cancel trip" onClose={onClose}>
      <h2 className="trip-dialog__title">{viewer === 'host' ? 'Cancel this booking?' : waiting ? 'Cancel this request?' : 'Cancel this trip?'}</h2>
      <p className="trip-muted">{`${displayTitle(booking)} · ${formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}`}</p>
      <p className="trip-label">What changed? (optional)</p>
      <div className="trip-chips" role="group" aria-label="What changed?">
        {CANCEL_REASONS.map((r) => (
          <Chip key={r} role="checkbox" selected={reason === r} onClick={() => setReason(reason === r ? null : r)}>
            {r}
          </Chip>
        ))}
      </div>
      <div className="trip-fillcard">
        <div className="trip-kv">
          <span>{viewer === 'host' ? `${guest} paid` : 'You paid'}</span>
          <span>{Number.isFinite(paid) ? formatMoney(paid) : '—'}</span>
        </div>
        <div className="trip-kv trip-kv--strong">
          <span>Refund</span>
          <span>{refundLabel}</span>
        </div>
        {kept != null && kept > 0 ? (
          <div className="trip-kv">
            <span>Kept</span>
            <span>{formatMoney(kept)}</span>
          </div>
        ) : null}
        {preview?.reason ? <p className="trip-muted">{String(preview.reason)}</p> : null}
        <p className="trip-muted">{last4 ? `Back to the card ending ${last4}.` : 'Back to the card you paid with.'}</p>
        {Number(preview?.creditRefundDollars) > 0 ? <p className="trip-muted">{`${formatMoney(Number(preview?.creditRefundDollars))} travel credit returns to your account.`}</p> : null}
        <Link className="trip-link" to="/terms-conditions?section=cancelation" target="_blank">
          Cancellation policy
        </Link>
      </div>
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions trip-dialog__actions--row">
        <Button variant="secondary" onClick={onClose}>
          {waiting ? 'Keep my request' : viewer === 'host' ? 'Keep the booking' : 'Keep my trip'}
        </Button>
        <Button variant="danger" onClick={confirm} loading={busy}>
          {waiting ? 'Cancel request' : viewer === 'host' ? 'Cancel booking' : 'Cancel trip'}
        </Button>
      </div>
    </Shell>
  );
}

// ─── Review (guest reviews host) ───────────────────────────────────────────────

const GUEST_WORDS = ['', 'Not great', 'Okay', 'Good', 'Great', 'Amazing!'];
const COMPLIMENTS = [
  { key: 'service', label: 'Excellent Service' },
  { key: 'vehicle', label: 'Cool vehicle' },
  { key: 'value', label: 'Great value' },
  { key: 'communication', label: 'Great communication' },
];

export function GuestReviewDialog({ booking, onClose, onChanged }: ActionProps) {
  const [rating, setRating] = useState(5);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const host = personName(booking, 'host');

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await submitReview(booking.id, {
        role: 'guest',
        rating,
        text: note.trim(),
        compliments: COMPLIMENTS.filter((c) => picked.includes(c.key)).map((c) => c.label),
        privateNote: privateNote.trim(),
      });
      trackEvent('review_submitted', { rating });
      setDone(true);
      onChanged();
    } catch (err) {
      setError(errorText(err, 'Could not submit review.'));
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Shell title="Review sent" onClose={onClose}>
        <Celebration
          scene="reviewSent"
          title="Review sent"
          subtitle="Thanks! Reviews are shared when you both have reviewed, or after 14 days."
          actions={
            <>
              <Button href="/profile/trips?tab=past">Back to trips</Button>
              <Button variant="secondary" href={`/find-your-car/${encodeURIComponent(booking.listingId)}`}>
                Book again
              </Button>
            </>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell title="Review your host" onClose={onClose}>
      <PersonCard
        name={host}
        role={`${displayTitle(booking)} · ${tripRange(booking)}`}
        photo={booking.listingSnapshot?.hostPhotoUri as string | undefined}
        href={booking.hostUserId ? `/u/${encodeURIComponent(booking.hostUserId)}` : undefined}
      />
      <h2 className="trip-dialog__title">How was your trip?</h2>
      <Stars value={rating} onChange={setRating} words={GUEST_WORDS} />
      <div className="trip-chips" role="group" aria-label="Compliments">
        {COMPLIMENTS.map((c) => (
          <Chip key={c.key} role="checkbox" selected={picked.includes(c.key)} onClick={() => setPicked((p) => (p.includes(c.key) ? p.filter((k) => k !== c.key) : [...p, c.key]))}>
            {c.label}
          </Chip>
        ))}
      </div>
      <TextField label="Anything to add? (optional)" multiline rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      <TextField label={`Private note (only ${host} sees this)`} multiline rows={2} value={privateNote} onChange={(e) => setPrivateNote(e.target.value)} />
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions">
        <Button full onClick={submit} loading={busy}>
          Submit review
        </Button>
      </div>
    </Shell>
  );
}

// ─── After-trip charges (guest) ────────────────────────────────────────────────

export function GuestChargesDialog({ booking, onClose }: ActionProps) {
  const host = personName(booking, 'host');
  const zone = tripZone(booking);
  const charges: Record<string, any> = booking.afterTripCharges || {};
  const items: Array<Record<string, any>> = Array.isArray(charges.items) ? charges.items : [];
  const had = items.length > 0 || Number(charges.guestCents) > 0 || ['charged', 'declined', 'support', 'refunded', 'partially_refunded'].includes(String(charges.status));
  const helpUntil = Number(charges.chargedAt) + 48 * 3600000;
  const helpOpen = Boolean(charges.chargedAt) && Date.now() <= helpUntil;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lines = afterTripGuestLines(charges).map((l) => ({
    label: l.label,
    detail: l.label === 'Inconvenience fee' ? `Paid to ${host}` : l.detail,
    amount: moneyLabel(l.amount),
  }));
  const checkIn = photoList(booking.guestCheckInPhotos).length ? photoList(booking.guestCheckInPhotos) : photoList(booking.hostCheckInPhotos);
  const returned = photoList(booking.guestReturnPhotos).length ? photoList(booking.guestReturnPhotos) : photoList(booking.hostReturnPhotos);
  const start: Record<string, any> = booking.guestCheckInReadings || booking.hostCheckInReadings || {};
  const end: Record<string, any> = booking.guestReturnReadings || booking.hostReturnReadings || {};
  const km = (v: unknown) => (Number(v) ? ` · ${Number(v).toLocaleString('en-CA')} km` : '');
  const fuel = (v: unknown) => (v ? ` · ${FUEL_LABEL[String(v)] || v}` : '');
  const slots = [
    { label: 'Odometer', sub: `Pickup${km(start.odometerKm)}`, uri: checkIn[7] },
    { label: 'Odometer', sub: `Return${km(end.odometerKm)}`, uri: returned[7] },
    { label: 'Fuel gauge', sub: `Pickup${fuel(start.fuel)}`, uri: checkIn[6] },
    { label: 'Fuel gauge', sub: `Return${fuel(end.fuel)}`, uri: returned[6] },
    ...items.flatMap((i) => (Array.isArray(i.photoUris) ? i.photoUris : []).map((u: string) => ({ label: i.label || 'Photo', sub: 'Sent with the charge', uri: u }))),
  ].filter((s) => s.uri);
  const [open, setOpen] = useState<number | null>(null);

  const help = async () => {
    setBusy(true);
    setError('');
    try {
      await requestAfterTripHelp(booking.id);
      trackEvent('after_trip_help');
      openTripHelp(booking.id, 'after-trip charges');
    } catch (err) {
      setError(errorText(err, 'Could not ask for help. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title="After-trip charges" onClose={onClose} wide>
      <h2 className="trip-dialog__title">{had ? `${moneyLabel((Number(charges.guestCents) || 0) / 100)} after your trip` : 'No after-trip charges'}</h2>
      {had ? (
        <>
          <p className="trip-muted">{`${host} added charges for your ${displayTitle(booking)} trip, ${tripRange(booking)}.`}</p>
          <ReceiptLines
            lines={lines}
            total={{
              label: <>{charges.chargedAt ? `Charged ${atLabel(charges.chargedAt, zone).split(' at ')[0]}` : 'Charged'} <span className="trip-muted">{cardName(booking)}</span></>,
              amount: moneyLabel((Number(charges.guestCents) || 0) / 100),
            }}
          />
          {slots.length ? (
            <div className="trip-charge-photos">
              {slots.map((s, i) => (
                <button key={s.label + s.sub + i} type="button" className="trip-charge-photo" onClick={() => setOpen(i)} aria-label={`${s.label}, ${s.sub}`}>
                  <img src={mediaSrc(s.uri)} alt="" loading="lazy" />
                  <span>
                    <b>{s.label}</b> {s.sub}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <Lightbox title="Charge photos" photos={slots.map((s) => s.uri)} captions={slots.map((s) => `${s.label} · ${s.sub}`)} index={open} onIndex={setOpen} />
        </>
      ) : (
        <p className="trip-muted">{`${host} closed the trip with no extra charges.`}</p>
      )}
      <p className="trip-fine">
        {`Charges come from the readings in your check-in and return photos. Hosts can choose not to charge. Extra kilometres and fuel use the rates on the listing. Fuel, cleaning and smoking or pets add a $10 inconvenience fee for the host; a late return adds a ${POLICY_COPY.inconvenienceLabel} inconvenience fee for the host. ${POLICY_COPY.lateReturnHostCharges} ${POLICY_COPY.paymentMethodsRule}`}
      </p>
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      {helpOpen ? (
        <div className="trip-dialog__actions">
          <Button variant="secondary" full onClick={help} loading={busy}>
            Something’s not right? Get help
          </Button>
          <p className="trip-muted trip-center">{`You can ask for help until ${atLabel(helpUntil, zone, 'comma')}.`}</p>
        </div>
      ) : null}
    </Shell>
  );
}

// ─── Photos and receipt (from Documents) ───────────────────────────────────────

export function PhotosDialog({ booking, onClose }: ActionProps) {
  const photos = photoList(booking.guestCheckInPhotos).length ? photoList(booking.guestCheckInPhotos) : photoList(booking.hostCheckInPhotos);
  const licence = photoList(booking.guestCheckInPhotos).length > 0;
  const captions = photoCaptions(photos.length, licence);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Shell title="Check-in photos" onClose={onClose} wide>
      <h2 className="trip-dialog__title">Check-in photos</h2>
      {photos.length ? (
        <div className="trip-grid">
          {photos.map((u, i) => (
            <button key={u + i} type="button" className="trip-grid__cell" onClick={() => setOpen(i)} aria-label={`${captions[i]}, photo ${i + 1} of ${photos.length}`}>
              <img src={mediaSrc(u)} alt="" loading="lazy" />
              <span>{captions[i]}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="trip-muted">No check-in photos yet.</p>
      )}
      <Lightbox title="Check-in" photos={photos} captions={captions} index={open} onIndex={setOpen} />
    </Shell>
  );
}

export function ReceiptDialog({ booking, onClose }: ActionProps) {
  const receipt = guestTripLines(booking);
  const lines = [...receipt.lines, ...extraLines(booking)];
  return (
    <Shell title="Receipt" onClose={onClose}>
      <h2 className="trip-dialog__title">Receipt</h2>
      <p className="trip-muted">{`${displayTitle(booking)} · ${tripRange(booking)} · Trip #${tripNumber(booking)}`}</p>
      <ReceiptLines lines={lines} total={{ label: <>Paid <span className="trip-muted">{cardName(booking)}</span></>, amount: moneyLabel(receipt.total) }} />
    </Shell>
  );
}

// ─── Host: request accepted / decline ──────────────────────────────────────────

export async function acceptRequest(booking: Trip): Promise<void> {
  await acceptBooking(booking.id);
  trackEvent('request_accepted');
}

export function AcceptedDialog({ booking, onClose }: ActionProps) {
  const guest = guestFirstName(booking);
  const message = useMessageTrip(booking.id);
  const start = Number(booking.bookingDates?.start);
  const tz = booking.bookingDates?.timeZone as string | undefined;
  const w = start ? zoneWhenParts(start, tz) : null;
  const clock = String(booking.bookingDates?.startTime || '').trim() || w?.time || '';
  const range = formatTripRangeShort(booking.bookingDates, booking.listingSnapshot);
  return (
    <Shell title="Trip confirmed" onClose={onClose}>
      <Celebration
        scene="requestAccepted"
        calendar={tripCalendarFor(booking.bookingDates, booking.listingSnapshot, booking.guestName)}
        title="Trip confirmed!"
        subtitle={w ? `${guest}'s card has been charged. Pickup is on ${w.weekdayLong}, ${w.monthShort} ${w.day} at ${clock}.` : 'The trip is on your calendar.'}
        chips={[...(range ? [{ label: `${range} blocked` }] : []), { label: `You earn ${moneyLabel(getHostNetEarnings(booking))}` }]}
        note="We'll remind you both the day before."
        actions={
          <>
            <Button onClick={onClose}>See the trip</Button>
            <Button variant="secondary" onClick={message.open} loading={message.busy}>
              Message {guest}
            </Button>
          </>
        }
      />
    </Shell>
  );
}

const DECLINE_REASONS = ["The dates don't work any more", 'The ride needs repairs', "I'm not comfortable with this trip", 'Something else'];

export function DeclineDialog({ booking, onClose, onChanged }: ActionProps) {
  const guest = guestFirstName(booking);
  const [reason, setReason] = useState(DECLINE_REASONS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(booking.status === 'declined');

  const decline = async () => {
    setBusy(true);
    setError('');
    try {
      const stored = reason === 'Something else' ? note.trim() || reason : reason;
      await declineBooking(booking.id, stored);
      trackEvent('request_declined');
      setDone(true);
      onChanged();
    } catch (err) {
      setError(errorText(err, 'Could not decline this request.'));
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Shell title="Request declined" onClose={onClose}>
        <Celebration
          scene="requestDeclined"
          calendar={tripCalendarFor(booking.bookingDates, booking.listingSnapshot, booking.guestName)}
          title="Request declined"
          subtitle="The guest is not charged."
          actions={
            <>
              <Button variant="secondary" href="/profile/trips?role=host">
                Back to trips
              </Button>
              <Button href={`/profile/edit-ride/${encodeURIComponent(booking.listingId)}`}>Block those dates</Button>
            </>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell title={`Decline ${guest}'s request?`} onClose={onClose}>
      <h2 className="trip-dialog__title">{`Decline ${guest}'s request?`}</h2>
      <p className="trip-muted">{`${guest} isn't charged, and they'll see other rides for the same dates. Why? Only Rent Your Ride sees this.`}</p>
      <div className="trip-radios" role="radiogroup" aria-label="Reason">
        {DECLINE_REASONS.map((r) => (
          <Radio key={r} name="decline-reason" value={r} checked={reason === r} onChange={setReason} title={r} />
        ))}
      </div>
      {reason === 'Something else' ? <TextField label="Reason" value={note} onChange={(e) => setNote(e.target.value)} /> : null}
      <p className="trip-note">Declining often can lower your ride in search. If the dates don’t work, block them on your calendar.</p>
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions trip-dialog__actions--row">
        <Button variant="secondary" onClick={onClose}>
          Keep the request
        </Button>
        <Button variant="danger" onClick={decline} loading={busy}>
          Decline request
        </Button>
      </div>
    </Shell>
  );
}

// ─── Host: extension request ───────────────────────────────────────────────────

export function HostExtensionDialog({ booking, onClose, onChanged }: ActionProps) {
  const others = useHostBookings();
  const guest = guestFirstName(booking);
  const ext: Record<string, any> = booking.extension || {};
  const tz = booking.bookingDates?.timeZone as string | undefined;
  const nowW = ext.previousEndMs ? zoneWhenParts(Number(ext.previousEndMs), tz) : null;
  const nextW = ext.newEndMs ? zoneWhenParts(Number(ext.newEndMs), tz) : null;
  const earned = ext.pricing ? hostEarnLines({ pricing: ext.pricing, extras: [] } as unknown as Trip) : null;
  const held = Number(ext.pricing?.grandTotal || 0);
  const localFit = extensionCalendarLine(booking, others);
  const clash = ext.conflict === true || localFit.kind === 'conflict';
  const fit = clash && localFit.kind === 'free' ? { ...localFit, text: '' } : localFit;
  const [busy, setBusy] = useState<'approve' | 'decline' | null>(null);
  const [error, setError] = useState('');
  const [approved, setApproved] = useState(false);
  // Keep the dates from the moment of approval; the refresh afterwards can clear the extension.
  const [approvedAt, setApprovedAt] = useState<{ fromMs?: number; toMs?: number }>({});
  const pending = booking.status === 'extension_pending';

  const reply = async (ok: boolean) => {
    setBusy(ok ? 'approve' : 'decline');
    setError('');
    try {
      await respondExtension(booking.id, ok);
      if (ok) setApprovedAt({ fromMs: Number(ext.previousEndMs) || undefined, toMs: Number(ext.newEndMs) || undefined });
      onChanged();
      if (ok) setApproved(true);
      else onClose();
    } catch (err) {
      setError(errorText(err, 'Could not update this extension.'));
    } finally {
      setBusy(null);
    }
  };

  if (approved) {
    const net = Number(ext.pricing?.hostReceiveTotal || 0);
    const blockedW = approvedAt.toMs ? zoneWhenParts(approvedAt.toMs, tz) : nextW;
    return (
      <Shell title="Extension approved" onClose={onClose}>
        <Celebration
          scene="hostExtensionApproved"
          calendar={extensionCalendar(booking, approvedAt.fromMs, approvedAt.toMs)}
          title="Extension approved"
          subtitle="The extra time is on the trip."
          chips={[...(blockedW ? [{ label: `${blockedW.monthShort} ${blockedW.day} blocked` }] : []), ...(net ? [{ label: `+${moneyLabel(net)}` }] : [])]}
          actions={<Button onClick={onClose}>See the trip</Button>}
        />
      </Shell>
    );
  }

  const tile = (kicker: string, w: ReturnType<typeof zoneWhenParts> | null, tint?: boolean) => (
    <div className={`trip-tile${tint ? ' trip-tile--tint' : ''}`}>
      <span className="trip-tile__kicker">{kicker}</span>
      <b>{w ? `${w.weekday}, ${w.monthShort} ${w.day}` : '—'}</b>
      <span className="trip-muted">{w?.time || ''}</span>
    </div>
  );

  return (
    <Shell title="Extension request" onClose={onClose} wide>
      <PersonCard
        name={booking.guestName ? String(booking.guestName) : 'Guest'}
        role="Guest"
        photo={booking.guestPhotoUri as string | undefined}
        href={booking.guestUserId ? `/u/${encodeURIComponent(booking.guestUserId)}` : undefined}
      />
      {ext.guestMessage ? <p className="trip-quote">“{String(ext.guestMessage)}”</p> : null}
      <h2 className="trip-dialog__title">New return time</h2>
      {ext.autoExtended ? <p className="trip-muted">Booked while still on their trip, so we added it as an extension.</p> : null}
      {pending ? null : <p className="trip-note">This request is no longer waiting for you.</p>}
      <div className="trip-tiles">
        {tile('Now', nowW)}
        {tile('If you approve', nextW, true)}
      </div>
      {fit.text ? (
        <p className={`trip-fitline trip-fitline--${fit.kind}`}>
          <CalendarIcon size={16} /> {fit.text}
        </p>
      ) : null}
      <div className="trip-fillcard">
        <p className="trip-body trip-body--strong">You earn for the extra time</p>
        {earned ? <ReceiptLines lines={earned.lines} total={{ label: 'You earn', amount: moneyLabel(earned.net) }} /> : null}
        {ext.pricing?.lateExtensionApplies === true ? (
          <p className="trip-muted">{`This extension includes the ${POLICY_COPY.lateExtensionFeeLabel} late extension fee, which you keep in full.`}</p>
        ) : null}
        <p className="trip-muted">{held > 0 ? `${guest}'s card is held for ${moneyLabel(held)}. It's only charged if you approve.` : 'The card is only charged if you approve.'}</p>
        {ext.pricing?.lateExtensionApplies === true ? (
          <p className="trip-muted">The guest asked after the return time, so they still have your ride. Reply as soon as you can.</p>
        ) : (
          <p className="trip-muted">Reply before the current return time. After that the request closes.</p>
        )}
      </div>
      {clash && localFit.kind !== 'conflict' ? <p className="trip-error">You can't approve — this extension overlaps another trip.</p> : null}
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions trip-dialog__actions--row">
        <Button variant="secondary" onClick={() => reply(false)} loading={busy === 'decline'} disabled={!pending || busy != null}>
          Decline
        </Button>
        <Button onClick={() => reply(true)} loading={busy === 'approve'} disabled={!pending || clash || busy != null}>
          Approve
        </Button>
      </div>
    </Shell>
  );
}

// ─── Host: report an issue ─────────────────────────────────────────────────────

const ISSUES = ['New damage', 'Low fuel', 'Needs cleaning', 'Late return', 'Other'];

async function uploadPicked(bookingId: string, file: File): Promise<string> {
  const blob = await resizePhoto(file);
  const saved = await uploadConditionPhoto(bookingId, new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
  if (!saved?.uri) throw new Error('The photo didn’t save. Try again.');
  return saved.uri;
}

function PhotoPicker({ label, onPick, busy }: { label: string; onPick: (f: File) => void; busy?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button variant="secondary" size="sm" icon={<CameraIcon size={16} />} onClick={() => ref.current?.click()} loading={busy}>
        {label}
      </Button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = '';
        }}
      />
    </>
  );
}

export function ReportDialog({ booking, onClose }: ActionProps) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const checkIn = photoList(booking.guestCheckInPhotos).length ? photoList(booking.guestCheckInPhotos) : photoList(booking.hostCheckInPhotos);
  const [compare, setCompare] = useState<number | null>(null);

  const add = async (f: File) => {
    setUploading(true);
    setError('');
    try {
      const uri = await uploadPicked(booking.id, f);
      setPhotos((p) => [...p, uri]);
    } catch (err) {
      setError(errorText(err, 'The photo didn’t save. Try again.'));
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await submitReport(booking.id, { issues: picked, note, photoUris: photos });
      trackEvent('issue_reported', { issues: picked.length });
      setDone(true);
    } catch (err) {
      setError(errorText(err, 'Could not send the report.'));
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Shell title="Report submitted" onClose={onClose}>
        <Celebration
          scene="reportSent"
          title="Report submitted"
          subtitle="We’ve shared it with the guest and our support team. Updates will come in Messages."
          actions={<Button onClick={onClose}>Done</Button>}
        />
      </Shell>
    );
  }

  return (
    <Shell title="Report an issue" onClose={onClose} wide>
      <h2 className="trip-dialog__title">Report an issue</h2>
      <p className="trip-muted">Compare with check-in photos and tell us what happened.</p>
      <div className="trip-compare">
        <button type="button" className="trip-compare__tile" onClick={() => checkIn.length && setCompare(0)} disabled={!checkIn.length} aria-label="Open check-in photos">
          {checkIn.length ? <img src={mediaSrc(checkIn[checkIn.length - 1])} alt="" /> : <span>No check-in photo</span>}
          <span className="trip-compare__cap">Check-in</span>
        </button>
        <div className="trip-compare__tile trip-compare__tile--add">
          {photos.length ? <img src={mediaSrc(photos[photos.length - 1])} alt="" /> : null}
          <PhotoPicker label={photos.length ? `Add another (${photos.length})` : 'Add after photo'} onPick={add} busy={uploading} />
          <span className="trip-compare__cap">Return</span>
        </div>
      </div>
      <Lightbox title="Check-in" photos={checkIn} captions={photoCaptions(checkIn.length, photoList(booking.guestCheckInPhotos).length > 0)} index={compare} onIndex={setCompare} />
      <div className="trip-chips" role="group" aria-label="Issues">
        {ISSUES.map((i) => (
          <Chip key={i} role="checkbox" selected={picked.includes(i)} onClick={() => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))}>
            {i}
          </Chip>
        ))}
      </div>
      <TextField label="What happened?" multiline rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions">
        <Button full onClick={submit} loading={busy} disabled={uploading || (!picked.length && !note.trim())}>
          Submit report
        </Button>
      </div>
    </Shell>
  );
}

// ─── Host: review the guest ────────────────────────────────────────────────────

const HOST_TAGS = [
  { key: 'on_time', label: 'On time' },
  { key: 'respectful', label: 'Respectful' },
  { key: 'squeaky_clean', label: 'Squeaky clean' },
  { key: 'would_host_again', label: 'Would host again' },
];
const HOST_WORDS = ['', 'Not great', 'Could be better', 'Okay', 'Good', 'Amazing'];

export function HostReviewDialog({ booking, onClose, onChanged }: ActionProps) {
  const guest = guestFirstName(booking);
  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await submitReview(booking.id, { role: 'host', rating, text: text.trim(), compliments: tags, privateNote: privateNote.trim() });
      trackEvent('guest_reviewed', { rating });
      setDone(true);
      onChanged();
    } catch (err) {
      setError(errorText(err, 'Could not send the review.'));
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Shell title="Review sent" onClose={onClose}>
        <Celebration
          scene="hostReviewSent"
          title="Thanks for your review!"
          subtitle="Reviews are shared when you both have reviewed, or after 14 days."
          actions={<Button href="/profile/trips?role=host&tab=past">Back to trips</Button>}
        />
      </Shell>
    );
  }

  return (
    <Shell title="Review the guest" onClose={onClose}>
      <PersonCard
        name={guest}
        role={`${modelName(booking) || displayTitle(booking)} · ${tripRange(booking)}`}
        photo={booking.guestPhotoUri as string | undefined}
        href={booking.guestUserId ? `/u/${encodeURIComponent(booking.guestUserId)}` : undefined}
      />
      <h2 className="trip-dialog__title">{`How was ${guest} as a guest?`}</h2>
      <Stars value={rating} onChange={setRating} words={HOST_WORDS} />
      <div className="trip-chips" role="group" aria-label="What stood out?">
        {HOST_TAGS.map((t) => (
          <Chip key={t.key} role="checkbox" selected={tags.includes(t.key)} onClick={() => setTags((p) => (p.includes(t.key) ? p.filter((k) => k !== t.key) : [...p, t.key]))}>
            {t.label}
          </Chip>
        ))}
      </div>
      <TextField label="Your review (other hosts see this)" multiline rows={3} value={text} onChange={(e) => setText(e.target.value)} />
      <TextField label={`Private note (only ${guest} sees this)`} multiline rows={2} value={privateNote} onChange={(e) => setPrivateNote(e.target.value)} />
      <p className="trip-muted">Reviews are shared when you both have reviewed, or after 14 days.</p>
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-dialog__actions">
        <Button full onClick={submit} loading={busy}>
          Submit review
        </Button>
      </div>
    </Shell>
  );
}

// ─── Host: return inspection and after-trip charges ────────────────────────────

const CHARGE_ICON: Record<ChargeType, ReactNode> = {
  extra_km: <GaugeIcon size={18} />,
  fuel: <FuelIcon size={18} />,
  cleaning: <SparkleIcon size={18} />,
  smoking: <SmokeIcon size={18} />,
  late: <ClockIcon size={18} />,
  improper_return: <PinIcon size={18} />,
};

function lateSentence(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 30) return 'on time';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const span = !h ? `${m} min` : m ? `${h} h ${m} min` : `${h} h`;
  return `${span} after the return time`;
}

function hoursLeft(closesAt: number, now: number): string {
  const ms = closesAt - now;
  if (!Number.isFinite(ms) || ms <= 0) return 'The 24-hour window has closed';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  return `${h} h ${m} min left in the 24-hour window`;
}

const CLOSED = ['none', 'charged', 'declined', 'support', 'refunded', 'partially_refunded'];

export function InspectionDialog({ booking, onClose, onChanged }: ActionProps) {
  const guest = guestFirstName(booking);
  const ride = modelName(booking) || 'ride';
  const zone = tripZone(booking);
  const [preview, setPreview] = useState<ChargePreview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [on, setOn] = useState<Record<string, boolean>>({});
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [fuelDollars, setFuelDollars] = useState('');
  const [quote, setQuote] = useState<ChargeQuote | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState<{ hostCents: number; items: Array<{ label: string }> } | null>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);
  const returned = photoList(booking.guestReturnPhotos).length ? photoList(booking.guestReturnPhotos) : photoList(booking.hostReturnPhotos);
  const checkIn = photoList(booking.guestCheckInPhotos).length ? photoList(booking.guestCheckInPhotos) : photoList(booking.hostCheckInPhotos);
  const start: Record<string, any> = booking.guestCheckInReadings || booking.hostCheckInReadings || {};
  const end: Record<string, any> = booking.guestReturnReadings || booking.hostReturnReadings || {};
  const startKm = Number(start.odometerKm);
  const endKm = Number(end.odometerKm);
  const driven = startKm > 0 && endKm > 0 ? Math.max(0, Math.round(endKm - startKm)) : null;
  const returnedAt = Number(end.at || booking.guestCheckedOutAt);

  useEffect(() => {
    let live = true;
    previewAfterTripCharges(booking.id)
      .then((p) => {
        if (!live) return;
        setPreview(p);
        setOn(Object.fromEntries((p.items || []).map((i) => [i.type, !!i.defaultOn])));
      })
      .catch((err) => live && setLoadError(errorText(err, 'Could not load charges')));
    return () => {
      live = false;
    };
  }, [booking.id]);

  const selection: ChargeSelection[] = useMemo(() => {
    if (!preview) return [];
    return preview.items
      .filter((i) => on[i.type])
      .map((i) => {
        const row: ChargeSelection = { type: i.type };
        if (photos[i.type]) row.photoUris = [photos[i.type]];
        if (notes[i.type]) row.note = notes[i.type];
        if (i.needsAmount) {
          const cents = Math.round(Number(fuelDollars) * 100);
          if (Number.isFinite(cents) && cents > 0) row.amountCents = cents;
        }
        return row;
      });
  }, [preview, on, photos, notes, fuelDollars]);

  useEffect(() => {
    if (!preview) return;
    let live = true;
    const t = setTimeout(() => {
      quoteAfterTripCharges(booking.id, selection)
        .then((q) => live && setQuote(q))
        .catch(() => live && setQuote(null));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [booking.id, preview, selection]);

  const sentRecord = (preview?.sent && CLOSED.includes(String(preview.sent.status)) ? preview.sent : null) as Record<string, any> | null;
  const missing = quote?.missing || [];
  const needLabel = (m: { type: string; need: string }) => {
    const item = preview?.items.find((i) => i.type === m.type);
    const name = item?.label || m.type;
    return m.need === 'photo' ? `${name}: add a photo` : m.need === 'note' ? `${name}: add a short note` : `${name}: type the receipt amount ($1–$200)`;
  };
  const any = selection.length > 0;
  const now = Date.now();

  const pickFile = async (type: string, f: File) => {
    setUploading(type);
    setError('');
    try {
      const uri = await uploadPicked(booking.id, f);
      setPhotos((p) => ({ ...p, [type]: uri }));
    } catch (err) {
      setError(errorText(err, 'The photo didn’t save. Try again.'));
    } finally {
      setUploading(null);
    }
  };

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const record = (await submitAfterTripCharges(booking.id, selection)) as unknown as Record<string, any>;
      trackEvent('after_trip_charges_sent', { count: selection.length });
      setClosed({ hostCents: Number(record?.hostCents ?? quote?.hostCents ?? 0), items: Array.isArray(record?.items) ? record.items : quote?.items || [] });
      onChanged();
    } catch (err) {
      setError(errorText(err, 'Try again.'));
      setBusy(false);
    }
  };

  if (closed) {
    const none = !selection.length;
    return (
      <Shell title="Trip closed" onClose={onClose}>
        <Celebration
          scene="hostTripClosed"
          title="Trip closed"
          subtitle={none ? `Thanks for hosting ${guest}.` : `${guest} has been charged and notified. You get ${moneyLabel(closed.hostCents / 100)} in after-trip charges, on top of your trip earnings.`}
          chips={none ? [] : closed.items.map((i) => ({ label: i.label }))}
          note={none ? undefined : 'They can ask for help within 48 hours. We’ll let you know if they do.'}
          actions={
            <>
              <Button onClick={onClose}>See trip earnings</Button>
              <Button variant="secondary" href="/profile/trips?role=host">
                Back to trips
              </Button>
            </>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell title="Return inspection" onClose={onClose} wide>
      <h2 className="trip-dialog__title">Anything to charge?</h2>
      <p className="trip-muted">
        {`${guest} returned your ${ride}${returnedAt ? ` on ${whenParts(returnedAt, zone).weekday}, ${atLabel(returnedAt, zone)}, ${lateSentence(preview ? Number(preview.lateMinutes) : Math.round((returnedAt - Number(booking.bookingDates?.end)) / 60000))}` : ''}. Check the readings, then choose what to charge. It’s up to you.`}
      </p>

      <div className="trip-fillcard">
        <div className="trip-box__head">
          <p className="trip-body trip-body--strong">Readings</p>
          <Button variant="link" size="sm" onClick={() => setCompare(true)} icon={<ImageIcon size={16} />}>
            Compare photos
          </Button>
        </div>
        <div className="trip-readings">
          <div>
            <p className="trip-label">Odometer</p>
            <div className="trip-kv"><span>Pickup</span><span>{startKm ? `${startKm.toLocaleString('en-CA')} km` : '—'}</span></div>
            <div className="trip-kv"><span>Return</span><span>{endKm ? `${endKm.toLocaleString('en-CA')} km` : '—'}</span></div>
            {driven != null ? <p className="trip-muted">{`${driven.toLocaleString('en-CA')} km driven`}</p> : null}
          </div>
          <div>
            <p className="trip-label">Fuel</p>
            <div className="trip-kv"><span>Pickup</span><span>{FUEL_LABEL[String(start.fuel)] || '—'}</span></div>
            <div className="trip-kv"><span>Return</span><span>{FUEL_LABEL[String(end.fuel)] || '—'}</span></div>
          </div>
        </div>
      </div>
      {compare ? <CompareDialog checkIn={checkIn} returned={returned} onClose={() => setCompare(false)} /> : null}

      {loadError ? <p className="trip-error">{loadError}</p> : null}
      {sentRecord ? (
        <p className="trip-note">
          {sentRecord.status === 'none'
            ? 'Closed with no charges'
            : `Charges sent ${atLabel(sentRecord.chargedAt || sentRecord.closedAt, zone)} · You get ${moneyLabel((Number(sentRecord.hostCents) || 0) / 100)}`}
        </p>
      ) : preview && !preview.windowOpen ? (
        <>
          <p className="trip-note">The 24-hour window has closed. Nothing was charged.</p>
          <div className="trip-fillcard">
            <p className="trip-body trip-body--strong">Something damaged?</p>
            <p className="trip-muted">{`Report new damage with photos. We’ll help you sort it out with ${guest} and insurance.`}</p>
            <Button variant="secondary" size="sm" href={`${base(booking)}/report`}>
              Report an issue
            </Button>
          </div>
        </>
      ) : preview ? (
        <>
          <p className="trip-body trip-body--strong">After-trip charges</p>
          <div className="trip-list">
            {preview.items.map((item) => (
              <ChargeSwitchRow
                key={item.type}
                icon={CHARGE_ICON[item.type]}
                title={item.label}
                detail={
                  item.type === 'late' ? (
                    <>
                      {item.detail}
                      <br />
                      {POLICY_COPY.lateChargeHostNote}
                    </>
                  ) : (
                    item.detail
                  )
                }
                amount={moneyLabel(item.hostCents / 100)}
                value={!!on[item.type]}
                onChange={(v) => setOn((c) => ({ ...c, [item.type]: v }))}
              >
                {on[item.type] && item.needsAmount ? (
                  <TextField label="Receipt amount ($1–$200)" inputMode="decimal" value={fuelDollars} onChange={(e) => setFuelDollars(e.target.value.replace(/[^\d.]/g, ''))} />
                ) : null}
                {on[item.type] && item.needsNote ? (
                  <TextField label="What happened" value={notes[item.type] || ''} onChange={(e) => setNotes((c) => ({ ...c, [item.type]: e.target.value }))} />
                ) : null}
                {on[item.type] && (item.needsPhoto || item.needsAmount || item.type === 'improper_return') ? (
                  <div className="trip-charge__photo">
                    {photos[item.type] ? <img src={mediaSrc(photos[item.type])} alt={`${item.label} photo`} /> : null}
                    <PhotoPicker label={photos[item.type] ? 'Retake' : item.needsAmount ? 'Add the receipt' : 'Take a photo'} onPick={(f) => pickFile(item.type, f)} busy={uploading === item.type} />
                    {returned.length && !item.needsAmount ? (
                      <Button variant="secondary" size="sm" onClick={() => setPickFor(item.type)}>
                        Pick from return photos
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </ChargeSwitchRow>
            ))}
          </div>

          <div className="trip-summary">
            <div className="trip-kv trip-kv--big">
              <span>You get</span>
              <span>{quote ? moneyLabel(quote.hostCents / 100) : '…'}</span>
            </div>
            <div className="trip-kv">
              <span>{`${guest} pays`} <span className="trip-muted">Incl. trip and processing fees</span></span>
              <span>{quote ? moneyLabel(quote.guestCents / 100) : '…'}</span>
            </div>
            <p className="trip-fine">{`You keep these charges and every inconvenience fee in full, including the ${POLICY_COPY.inconvenienceLabel} fee for a late return. The day charge for a late return is paid like a trip day: your rate after the 25% service fee.`}</p>
            <p className="trip-muted">
              {`${hoursLeft(Number(preview.windowClosesAt), now)}. Nothing is charged if you don’t send within 24 hours.`}
            </p>
          </div>
          {missing.length ? (
            <ul className="trip-missing">
              {missing.map((m) => (
                <li key={m.type + m.need}>{needLabel(m)}</li>
              ))}
            </ul>
          ) : null}
          {error ? <p className="trip-error" role="alert">{error}</p> : null}
          <div className="trip-dialog__actions">
            <Button full onClick={send} loading={busy} disabled={!quote || (any && missing.length > 0) || uploading != null}>
              {any ? `Send ${quote ? moneyLabel(quote.guestCents / 100) : ''} in charges` : 'No charges, close trip'}
            </Button>
            <p className="trip-muted trip-center">{`${guest} can ask for help within 48 hours. We’ll let you know if they do.`}</p>
          </div>
          <div className="trip-fillcard">
            <p className="trip-body trip-body--strong">Something damaged?</p>
            <p className="trip-muted">{`Report new damage with photos. We’ll help you sort it out with ${guest} and insurance.`}</p>
            <Button variant="secondary" size="sm" href={`${base(booking)}/report`}>
              Report an issue
            </Button>
          </div>
        </>
      ) : (
        <p className="trip-muted">Loading charges…</p>
      )}

      {pickFor ? (
        <Dialog open onClose={() => setPickFor(null)} title="Pick a return photo" variant="wide">
          <div className="trip-grid">
            {returned.map((u, i) => (
              <button
                key={u + i}
                type="button"
                className="trip-grid__cell"
                onClick={() => {
                  setPhotos((p) => ({ ...p, [pickFor]: u }));
                  setPickFor(null);
                }}
                aria-label={`${photoCaptions(returned.length, false)[i]}, return photo ${i + 1}`}
              >
                <img src={mediaSrc(u)} alt="" loading="lazy" />
                <span>{photoCaptions(returned.length, false)[i]}</span>
              </button>
            ))}
          </div>
        </Dialog>
      ) : null}
    </Shell>
  );
}

function CompareDialog({ checkIn, returned, onClose }: { checkIn: string[]; returned: string[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const caps = photoCaptions(Math.max(checkIn.length, returned.length), false);
  const n = Math.min(8, Math.max(checkIn.length, returned.length));
  return (
    <Dialog open onClose={onClose} title={`Compare · ${caps[i] || ''}`} variant="wide">
      <div className="trip-compare trip-compare--big">
        <figure className="trip-compare__tile">
          {checkIn[i] ? <img src={mediaSrc(checkIn[i])} alt={`Pickup · ${caps[i]}`} /> : <span>No photo</span>}
          <figcaption className="trip-compare__cap">Pickup</figcaption>
        </figure>
        <figure className="trip-compare__tile">
          {returned[i] ? <img src={mediaSrc(returned[i])} alt={`Return · ${caps[i]}`} /> : <span>No photo</span>}
          <figcaption className="trip-compare__cap">Return</figcaption>
        </figure>
      </div>
      <div className="trip-lightbox__nav">
        <Button variant="secondary" size="sm" disabled={i === 0} onClick={() => setI(i - 1)}>
          Previous
        </Button>
        <span className="trip-muted">{`${i + 1} of ${n}`}</span>
        <Button variant="secondary" size="sm" disabled={i >= n - 1} onClick={() => setI(i + 1)}>
          Next
        </Button>
      </div>
    </Dialog>
  );
}

/** "Mark as a no-show?" confirm for the host. */
export function NoShowDialog({ booking, onClose, onConfirm, busy }: { booking: Trip; onClose: () => void; onConfirm: () => void; busy: boolean }) {
  const guest = guestFirstName(booking);
  const { payout } = hostNoShowEarnings(booking);
  return (
    <Shell title="Mark as a no-show?" onClose={onClose}>
      <h2 className="trip-dialog__title">Mark as a no-show?</h2>
      <p className="trip-muted">{payout > 0 ? `${guest} pays one day and you're paid ${moneyLabel(payout)}.` : `${guest} pays one day and you're paid for it.`}</p>
      <IconLine icon={<CalendarIcon size={18} />} title={`Pickup was ${monthDay(Number(booking.bookingDates?.start), booking.bookingDates?.timeZone as string | undefined)}`} detail={`${guest} has not checked in.`} />
      <div className="trip-dialog__actions trip-dialog__actions--row">
        <Button variant="secondary" onClick={onClose}>
          Not now
        </Button>
        <Button variant="danger" onClick={onConfirm} loading={busy}>
          Guest didn't show up
        </Button>
      </div>
    </Shell>
  );
}