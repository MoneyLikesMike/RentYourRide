import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { listBookings, type BookingDto } from '../../api/bookings';
import {
  deleteHostListing,
  getHostListing,
  publishHostListing,
  snoozeHostListing,
  unpublishHostListing,
} from '../../api/hostListings';
import {
  isListingVideo,
  listingPhotoUrl,
  type ListingDetail,
} from '../../api/listings';
import { suggestSmartPrice } from '../../api/smartPrice';
import HostingShell from '../../components/hosting/HostingShell';
import {
  Button,
  Dialog,
  ListGroup,
  ListRow,
  Note,
  Skeleton,
  Toggle,
} from '../../components/ui';
import {
  listingPriceSummary,
  listingStatus,
  rideLabel,
} from '../../utils/listingStatus';

type ManageListing = ListingDetail & { suggestLow?: number; suggestHigh?: number };

function plusDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function untilLabel(value: string | null | undefined): string {
  if (!value) return '';
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

function daysBookedThisMonth(rows: BookingDto[], listingId: string): number {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const count = new Set(['confirmed', 'active', 'completed']);
  const seen = new Set<string>();
  for (const booking of rows) {
    if (String(booking.listingId) !== String(listingId)) continue;
    if (!count.has(String(booking.status || ''))) continue;
    const start = Number(booking.bookingDates?.start);
    const end = Number(booking.bookingDates?.end);
    if (!start || !end) continue;
    const cursor = new Date(start);
    const stop = new Date(end);
    let guard = 0;
    while (cursor <= stop && guard < 40) {
      if (cursor.getMonth() === month && cursor.getFullYear() === year) {
        seen.add(cursor.toDateString());
      }
      cursor.setDate(cursor.getDate() + 1);
      guard += 1;
    }
  }
  return seen.size;
}

function mediaSummary(listing: ListingDetail): string {
  const photos = Array.isArray(listing.photos) ? listing.photos : [];
  const imageCount = photos.filter((p) => !isListingVideo(p)).length;
  const videoCount = photos.filter((p) => isListingVideo(p)).length;
  const bits = [
    imageCount ? `${imageCount} photo${imageCount === 1 ? '' : 's'}` : 'No photos',
    videoCount ? `${videoCount} video` : '',
  ].filter(Boolean);
  return bits.join(' · ');
}

function rideDetailsSummary(listing: ListingDetail): string {
  const vd = listing.vehicleData || {};
  const bits = [
    listing.vehicleType || vd.bodyStyle,
    vd.transmission,
    vd.fuelType,
    vd.color,
  ]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  return bits.join(' · ') || 'Year, make and model';
}

function extrasSummary(listing: ListingDetail): string {
  const bits: string[] = [];
  if (listing.deliveryEnabled || Number(listing.deliveryPrice) > 0) bits.push('Delivery');
  if (listing.extras?.fuel?.enabled) bits.push('Prepaid fuel');
  if (listing.extras?.unlimitedKm?.enabled) bits.push('Unlimited km');
  if (listing.extras?.cleaning?.enabled) bits.push('Prepaid cleaning');
  return bits.length ? bits.join(', ') : 'None yet';
}

function hoursSummary(listing: ListingDetail): string {
  const hours = listing.hours;
  const mode = hours && typeof hours === 'object' ? String(hours.mode || '') : '';
  const open24 =
    !hours ||
    mode === 'always' ||
    mode === '24h' ||
    hours.open24 === true ||
    (typeof hours === 'object' && Object.keys(hours).length === 0);
  const notice = Number(listing.noticeMinutes);
  const noticeBit =
    !Number.isFinite(notice) || notice <= 0
      ? 'Right away'
      : notice < 60
        ? `${notice} minutes’ notice`
        : notice === 60
          ? '1 hour’s notice'
          : `${Math.round(notice / 60)} hours’ notice`;
  return `${open24 ? 'Open 24 hours' : 'Set hours'} · ${noticeBit}`;
}

function ratingLabel(listing: ListingDetail): { value: string; sub?: string } {
  const reviews = Array.isArray(listing.guestReviews) ? listing.guestReviews : [];
  const rating = Number(listing.hostRating);
  const trips = Math.max(0, Math.floor(Number(listing.listingTrips) || 0));
  if (reviews.length && Number.isFinite(rating) && rating > 0) {
    return {
      value: `★ ${rating.toFixed(1)}`,
      sub: `${reviews.length} review${reviews.length === 1 ? '' : 's'}`,
    };
  }
  if (trips > 0) return { value: `${trips} trip${trips === 1 ? '' : 's'}` };
  return { value: 'New' };
}

function Body() {
  const { listingId = '' } = useParams<{ listingId: string }>();
  const navigate = useNavigate();
  const [listing, setListing] = useState<ManageListing | null>(null);
  const [bookedDays, setBookedDays] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [snoozeOpen, setSnoozeOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);

  const load = useCallback(async () => {
    if (!listingId) return;
    setLoading(true);
    setError(null);
    try {
      const [row, bookings] = await Promise.all([
        getHostListing(listingId),
        listBookings('host').catch(() => [] as BookingDto[]),
      ]);
      let next: ManageListing = row;
      const smart = row.smartPricing;
      const smartOn = smart === true || (typeof smart === 'object' && smart?.enabled === true);
      if (smartOn) {
        try {
          const suggest = await suggestSmartPrice({
            city: row.city,
            vehicleType: row.vehicleType,
            year: row.vehicleData?.year,
            price: row.pricePerDay || 59,
          });
          if (suggest.rangeLow != null && suggest.rangeHigh != null) {
            next = {
              ...row,
              suggestLow: Number(suggest.rangeLow),
              suggestHigh: Number(suggest.rangeHigh),
            };
          }
        } catch {
          /* keep week range fallback */
        }
      }
      setListing(next);
      setBookedDays(daysBookedThisMonth(bookings, listingId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this ride');
      setListing(null);
    } finally {
      setLoading(false);
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  const status = listingStatus(listing);
  const snoozed = status === 'snoozed';
  const listedOn = status === 'listed';
  const monthShort = new Date().toLocaleString('en-CA', { month: 'short' });
  const rating = useMemo(() => (listing ? ratingLabel(listing) : { value: '—' }), [listing]);
  const editHref = (step: number) => `/list-your-ride/${listingId}/${step}`;

  const setListed = async (on: boolean) => {
    if (!listingId || busy) return;
    if (!on) {
      setSnoozeOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (status === 'unpublished') {
        await publishHostListing(listingId);
      } else {
        await snoozeHostListing(listingId, null);
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update listing');
    } finally {
      setBusy(false);
    }
  };

  const snoozeUntil = async (until: string) => {
    if (!listingId) return;
    setBusy(true);
    setError(null);
    try {
      await snoozeHostListing(listingId, until);
      setSnoozeOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not snooze');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!listingId) return;
    setBusy(true);
    setError(null);
    try {
      await deleteHostListing(listingId);
      navigate('/hosting', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'This ride has upcoming trips.');
      setRemoveOpen(false);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="acct-page host-manage" aria-busy="true">
        <Skeleton height={28} width="30%" />
        <Skeleton height={120} />
        <Skeleton height={100} />
        <Skeleton height={220} />
      </div>
    );
  }

  if (!listing) {
    return (
      <div className="acct-page">
        <Note tone="error" title="Ride not found">
          <p>{error || 'This listing isn’t in your hosting account.'}</p>
          <Button href="/hosting">Back to your rides</Button>
        </Note>
      </div>
    );
  }

  const photo = listingPhotoUrl(listing);
  const statusLine =
    status === 'draft'
      ? 'Finish listing this ride before guests can find it.'
      : snoozed
        ? `Hidden from search until ${untilLabel(listing.snoozedUntil)}. Existing trips stay booked.`
        : status === 'unpublished'
          ? 'Hidden from search. Existing trips stay booked.'
          : listing.city
            ? `Listed · showing to guests in ${listing.city}`
            : 'Guests can find and book it.';

  return (
    <div className="acct-page host-manage">
      <Link to="/hosting" className="acct-back host-manage__back-desktop">
        Your rides
      </Link>

      <div className="host-manage__hero">
        {photo ? (
          <img src={photo} alt="" className="host-manage__photo" />
        ) : (
          <div className="host-manage__photo host-manage__photo--empty" aria-hidden />
        )}
        <div className="host-manage__hero-copy">
          <h1 className="acct-title host-manage__title">{rideLabel(listing)}</h1>
          <p className="acct-muted">{statusLine}</p>
        </div>
        {status === 'listed' || status === 'snoozed' ? (
          <div className="host-manage__switch">
            <div>
              <div className="host-manage__switch-label">Listing on</div>
              <div className="acct-muted">Turn off to snooze</div>
            </div>
            <Toggle
              checked={listedOn}
              disabled={busy}
              label={listedOn ? 'Listed' : 'Snoozed'}
              onChange={(checked) => void setListed(checked)}
            />
          </div>
        ) : null}
      </div>

      {status === 'unpublished' ? (
        <div className="host-manage__publish">
          <p className="acct-muted">This ride is unpublished.</p>
          <Button loading={busy} onClick={() => void setListed(true)}>
            Publish
          </Button>
        </div>
      ) : null}

      {status === 'draft' ? (
        <div className="host-manage__publish">
          <Button href={editHref(Math.max(1, Number(listing.draftStep) || 0) + 1)}>
            Continue listing
          </Button>
        </div>
      ) : null}

      <div className="host-manage__stats">
        <div className="host-manage__stat">
          <span className="host-manage__stat-label">Views this week</span>
          <b className="host-manage__stat-value">{Number(listing.viewsThisWeek) || 0}</b>
        </div>
        <div className="host-manage__stat">
          <span className="host-manage__stat-label">Days booked in {monthShort}</span>
          <b className="host-manage__stat-value">{bookedDays}</b>
        </div>
        <div className="host-manage__stat">
          <span className="host-manage__stat-label">Rating</span>
          <b className="host-manage__stat-value">{rating.value}</b>
          {rating.sub ? <span className="acct-muted">{rating.sub}</span> : null}
        </div>
        <div className="host-manage__stat host-manage__stat--preview">
          <b>Preview your listing</b>
          <Button variant="secondary" href={`/hosting/rides/${listingId}/preview`}>
            Open preview
          </Button>
        </div>
      </div>

      <div className="host-manage__groups">
        <section>
          <h2 className="host-manage__group-title">Listing</h2>
          <ListGroup>
            <ListRow title="Photos and video" sub={mediaSummary(listing)} href={editHref(2)} chevron />
            <ListRow title="Ride details" sub={rideDetailsSummary(listing)} href={editHref(1)} chevron />
            <ListRow
              title="Description and features"
              sub={
                Array.isArray(listing.carFeatures) && listing.carFeatures.length
                  ? `${listing.carFeatures.length} feature${listing.carFeatures.length === 1 ? '' : 's'}`
                  : listing.description
                    ? 'About this ride'
                    : 'Add a description'
              }
              href={editHref(3)}
              chevron
            />
            <ListRow
              title="Check-in and check-out instructions"
              sub="Guests see these after you accept"
              href={editHref(3)}
              chevron
            />
          </ListGroup>
        </section>
        <section>
          <h2 className="host-manage__group-title">Booking</h2>
          <ListGroup>
            <ListRow title="Price" sub={listingPriceSummary(listing)} href={editHref(4)} chevron />
            <ListRow title="Extras and delivery" sub={extrasSummary(listing)} href={editHref(5)} chevron />
            <ListRow title="Hours and availability" sub={hoursSummary(listing)} href={editHref(6)} chevron />
            <ListRow
              title="How guests book"
              sub={listing.instantBooking ? 'Instant book' : 'Request to book'}
              href={editHref(6)}
              chevron
            />
            <ListRow
              title="Calendar"
              sub="Block dates · open the host calendar"
              href={`/hosting/calendar?ride=${encodeURIComponent(listingId)}`}
              chevron
            />
          </ListGroup>
        </section>
      </div>

      {error ? (
        <Note tone="error" title="Couldn’t update">
          <p>{error}</p>
        </Note>
      ) : null}

      {status === 'listed' ? (
        <button
          type="button"
          className="host-manage__unpublish"
          disabled={busy}
          onClick={() => {
            void (async () => {
              setBusy(true);
              try {
                await unpublishHostListing(listingId);
                await load();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not unpublish');
              } finally {
                setBusy(false);
              }
            })();
          }}
        >
          Unpublish
        </button>
      ) : null}

      <button
        type="button"
        className="host-manage__remove"
        disabled={busy}
        onClick={() => setRemoveOpen(true)}
      >
        Remove this listing
      </button>

      <Dialog open={snoozeOpen} onClose={() => setSnoozeOpen(false)} title="Snooze until">
        <div className="host-manage__sheet">
          <p className="acct-muted">Hidden from search. Existing trips stay booked.</p>
          <Button loading={busy} onClick={() => void snoozeUntil(plusDays(1))}>
            Tomorrow
          </Button>
          <Button variant="secondary" loading={busy} onClick={() => void snoozeUntil(plusDays(7))}>
            Next week
          </Button>
          <Button variant="link" onClick={() => setSnoozeOpen(false)}>
            Keep it listed
          </Button>
        </div>
      </Dialog>

      <Dialog open={removeOpen} onClose={() => setRemoveOpen(false)} title="Remove this listing">
        <div className="host-manage__sheet">
          <p className="acct-muted">Guests will no longer see it. You can’t remove a ride with upcoming trips.</p>
          <Button loading={busy} onClick={() => void remove()}>
            Remove
          </Button>
          <Button variant="secondary" onClick={() => setRemoveOpen(false)}>
            Keep it
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function HostingManageRidePage() {
  return (
    <HostingShell title="Manage ride">
      <Body />
    </HostingShell>
  );
}
