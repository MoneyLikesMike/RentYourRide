import { useEffect, useState } from 'react';
import { listBookings, type BookingQuote } from '../../api/bookings';
import { useAuth } from '../../auth/AuthContext';
import type { ListingDetail } from '../../api/listings';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import {
  formatStop,
  formatTripDays,
  freeCancelUntil,
  listingBlocked,
  listingRules,
  money,
  type TripWindow,
} from '../../book/tripWindow';
import { carTimeNote } from '../../utils/carTime';
import DatesPicker from '../search/DatesPicker';
import { Button, Dialog, Note, ShieldCheckIcon } from '../ui';

type Props = {
  listing: ListingDetail;
  window: TripWindow | null;
  onWindowChange: (w: TripWindow | null) => void;
  quote: BookingQuote | null;
  quoteLoading: boolean;
  quoteError: string | null;
  error: string | null;
  onContinue: () => void;
  /** Opens the dates pop-up from outside (e.g. the "Check dates" link). */
  datesOpen: boolean;
  setDatesOpen: (open: boolean) => void;
};

function discountLabel(q: BookingQuote, listing: ListingDetail): string {
  if (q.appliesMonthlyDiscount) return `Monthly discount (${listing.monthlyDiscount || `${q.monthlyDiscountPct}%`})`;
  return `Weekly discount (${listing.weeklyDiscount || `${q.weeklyDiscountPct}%`})`;
}

/** Sticky price card on desktop, a fixed bar on phones. Dates open the same pop-up as the search. */
export default function PriceCard({
  listing,
  window: w,
  onWindowChange,
  quote,
  quoteLoading,
  quoteError,
  error,
  onContinue,
  datesOpen,
  setDatesOpen,
}: Props) {
  const phone = useMediaQuery(PHONE_QUERY);
  const tz = listing.timeZone;
  const { isAuthenticated } = useAuth();
  const [ownTrips, setOwnTrips] = useState<{ start: number; end: number }[]>([]);
  useEffect(() => {
    if (!datesOpen || !isAuthenticated) return undefined;
    let live = true;
    listBookings('guest')
      .then((rows) => {
        if (!live) return;
        setOwnTrips(
          rows
            .filter((b) => String(b.listingSnapshot?.id) === String(listing.id))
            .filter((b) => ['confirmed', 'checkin_pending', 'active', 'extended'].includes(String(b.status)))
            .map((b) => ({ start: Number(b.bookingDates?.start), end: Number(b.bookingDates?.end) }))
            .filter((t) => Number.isFinite(t.start) && Number.isFinite(t.end)),
        );
      })
      .catch(() => live && setOwnTrips([]));
    return () => {
      live = false;
    };
  }, [datesOpen, isAuthenticated, listing.id]);
  const cancel = w ? freeCancelUntil(w.start, tz) : null;

  const dialog = (
    <Dialog open={datesOpen} onClose={() => setDatesOpen(false)} title="Choose your dates" variant="wide">
      <DatesPicker
        start={w?.start ?? null}
        end={w?.end ?? null}
        rules={listingRules(listing)}
        blocked={listingBlocked(listing)}
        ownTrips={ownTrips}
        applyLabel="Save dates"
        note={carTimeNote(tz)}
        onClear={() => {
          onWindowChange(null);
          setDatesOpen(false);
        }}
        onApply={(range) => {
          onWindowChange(range);
          setDatesOpen(false);
        }}
      />
    </Dialog>
  );

  if (phone) {
    return (
      <>
        <div className="ld-bar" role="region" aria-label="Book this ride">
          <button type="button" className="ld-bar__info" onClick={() => setDatesOpen(true)}>
            <span className="ld-bar__price">
              {money(listing.pricePerDay)}
              <small> /day</small>
            </span>
            <span className="ld-bar__sub">
              {w ? `${formatTripDays(w, tz)}${quote ? ` · ${money(quote.grandTotal)} total` : ''}` : 'Add dates'}
            </span>
          </button>
          <Button onClick={onContinue} loading={quoteLoading && !!w}>
            {w ? 'Continue' : 'Choose dates'}
          </Button>
        </div>
        {error ? (
          <div className="ld-bar__error">
            <Note tone="error">{error}</Note>
          </div>
        ) : null}
        {dialog}
      </>
    );
  }

  return (
    <aside className="ld-card" aria-label="Book this ride">
      <p className="ld-card__price">
        <span className="ld-card__amount">{money(listing.pricePerDay)}</span>
        <span className="ld-card__per"> /day</span>
      </p>
      <button type="button" className="ld-card__dates" onClick={() => setDatesOpen(true)} aria-label="Choose your dates">
        <span className="ld-card__stop">
          <span className="ld-card__label">Pick up</span>
          <span className="ld-card__value">{w ? formatStop(w.start, tz) : 'Add date'}</span>
        </span>
        <span className="ld-card__stop">
          <span className="ld-card__label">Return</span>
          <span className="ld-card__value">{w ? formatStop(w.end, tz) : 'Add date'}</span>
        </span>
      </button>
      {error ? <Note tone="error">{error}</Note> : null}
      <Button full onClick={onContinue}>
        {w ? 'Continue' : 'Choose dates'}
      </Button>

      {w && quote ? (
        <dl className="ld-card__lines">
          <div>
            <dt>
              {money(quote.pricePerDay)} × {quote.tripDays} {quote.tripDays === 1 ? 'day' : 'days'}
            </dt>
            <dd>{money(quote.baseTripSubtotal)}</dd>
          </div>
          {quote.tripDiscountSavings > 0 ? (
            <div className="ld-card__discount">
              <dt>{discountLabel(quote, listing)}</dt>
              <dd>− {money(quote.tripDiscountSavings)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Trip fee</dt>
            <dd>{money(quote.tripFee)}</dd>
          </div>
          <div className="ld-card__total">
            <dt>Total (CAD)</dt>
            <dd>{money(quote.grandTotal)}</dd>
          </div>
        </dl>
      ) : null}
      {w && quoteLoading && !quote ? <p className="ld-card__hint">Pricing your trip…</p> : null}
      {w && quoteError ? <Note tone="warning">{quoteError}</Note> : null}
      {!w ? <p className="ld-card__hint">Add dates to see the total. Prices include all fees.</p> : null}
      {cancel && !cancel.ended ? (
        <p className="ld-card__cancel">
          <ShieldCheckIcon size={18} /> Free cancellation until {cancel.label}
        </p>
      ) : null}
      {dialog}
    </aside>
  );
}
