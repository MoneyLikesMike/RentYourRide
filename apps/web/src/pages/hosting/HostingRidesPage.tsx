import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listBookings, type BookingDto } from '../../api/bookings';
import { ApiError } from '../../api/http';
import { listHostListings, publishHostListing } from '../../api/hostListings';
import { listingPhotoUrl, type ListingDetail } from '../../api/listings';
import {
  isPayoutAccountReady,
  payoutRequirements,
  payoutsAccountStatus,
  payoutsSummary,
  type PayoutRequirements,
  type PayoutsSummary,
} from '../../api/payouts';
import { suggestSmartPrice } from '../../api/smartPrice';
import HostingShell from '../../components/hosting/HostingShell';
import { HOSTING_NAV } from '../../components/hosting/nav';
import {
  Button,
  ListGroup,
  ListRow,
  Note,
  Pill,
  PlusIcon,
  Skeleton,
  WarningIcon,
} from '../../components/ui';
import { formatCadMoney } from '../../utils/formatMoney';
import {
  draftStepsDone,
  listingPriceSummary,
  listingStatus,
  listingStatusLabel,
  rideLabel,
  type HostListingStatus,
} from '../../utils/listingStatus';
import { splitHostUpcoming } from '../../utils/tripsList';

const STATUS_ORDER: Record<HostListingStatus, number> = {
  listed: 0,
  snoozed: 1,
  unpublished: 2,
  draft: 3,
};

function snoozeLabel(value: string | null | undefined): string {
  if (!value) return '';
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

function payoutBanner(
  needs: PayoutRequirements | null,
  summary: PayoutsSummary | null,
): { text: string; href: string; amount: number; finishSetup: boolean } | null {
  if (summary?.failed) {
    const reason = summary.failed.message || 'Your bank sent a payout back';
    return {
      text: `${reason} · Update bank account`,
      href: '/hosting/payouts/bank',
      amount: Number(summary.failed.amount) || 0,
      finishSetup: false,
    };
  }
  const rows = needs?.rows || [];
  const unfinished = !needs?.express && !needs?.payoutsEnabled && !needs?.bankLast4;
  const requirementsDue =
    typeof summary?.requirementsDue === 'boolean'
      ? summary.requirementsDue
      : (Array.isArray(summary?.setupRows) && summary!.setupRows!.some((row) => row.done === false));
  if (!rows.length && !needs?.payoutsPaused && !unfinished && !requirementsDue) {
    return null;
  }
  // Match Payouts "Next payout" / waiting — not the on-the-way balance.
  const waiting = Number.isFinite(Number(summary?.waitingAmount))
    ? Number(summary?.waitingAmount)
    : 0;
  const label = rows[0]?.label || 'Stripe needs one more thing';
  if (unfinished && !rows.length) {
    return {
      text: waiting > 0
        ? `Finish payout setup before it can send ${formatCadMoney(waiting)}`
        : 'Finish payout setup',
      href: '/hosting/payouts/setup',
      amount: waiting,
      finishSetup: true,
    };
  }
  return {
    text: `Finish payout setup · ${label}${waiting > 0 ? ` before it can send ${formatCadMoney(waiting)}` : ''}.`,
    href: '/hosting/payouts/setup',
    amount: waiting,
    finishSetup: true,
  };
}

function Body() {
  const navigate = useNavigate();
  const [rides, setRides] = useState<ListingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [earned, setEarned] = useState(0);
  const [trips, setTrips] = useState(0);
  const [banner, setBanner] = useState<ReturnType<typeof payoutBanner>>(null);
  const [publishingId, setPublishingId] = useState('');
  const [requestCount, setRequestCount] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [payoutReady, setPayoutReady] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, summary, needs, hostBookings, status] = await Promise.all([
        listHostListings(),
        payoutsSummary().catch(() => null),
        payoutRequirements().catch(() => null),
        listBookings('host').catch(() => [] as BookingDto[]),
        payoutsAccountStatus().catch(() => null),
      ]);
      const ready =
        isPayoutAccountReady(status) &&
        !needs?.currentlyDue?.length &&
        !needs?.pastDue?.length &&
        !needs?.rows?.some((r) => r.status === 'needed') &&
        !needs?.payoutsPaused;
      setPayoutReady(ready);
      const withSuggest = await Promise.all(
        list.map(async (listing) => {
          const smart = listing.smartPricing;
          const smartOn =
            smart === true || (typeof smart === 'object' && smart?.enabled === true);
          if (!smartOn) return listing;
          try {
            const suggest = await suggestSmartPrice({
              city: listing.city,
              vehicleType: listing.vehicleType,
              year: listing.vehicleData?.year,
              price: listing.pricePerDay || 59,
            });
            if (suggest.rangeLow == null || suggest.rangeHigh == null) return listing;
            return {
              ...listing,
              suggestLow: Number(suggest.rangeLow),
              suggestHigh: Number(suggest.rangeHigh),
            } as ListingDetail & { suggestLow: number; suggestHigh: number };
          } catch {
            return listing;
          }
        }),
      );
      setRides(withSuggest);
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth() + 1;
      const months = summary?.months || [];
      const current =
        months.find((row) => (row as { year?: number }).year === year && (row as { month?: number }).month === month) ||
        months.find((row) => (row as { current?: boolean }).current) ||
        months[months.length - 1];
      setTrips(Number((current as { trips?: number } | undefined)?.trips) || 0);
      setEarned(Number(current?.amount) || 0);
      setBanner(payoutBanner(needs, summary));
      const buckets = splitHostUpcoming(hostBookings as never[], Date.now());
      setRequestCount(buckets.reply.length);
      // Upcoming = still to come or in progress — not missed/past/inspect leftovers.
      setUpcomingCount(
        buckets.today.length +
          buckets.road.length +
          buckets.week.length +
          buckets.later.length,
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not load your rides',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const sorted = useMemo(
    () =>
      [...rides].sort((a, b) => {
        const sa = STATUS_ORDER[listingStatus(a)];
        const sb = STATUS_ORDER[listingStatus(b)];
        if (sa !== sb) return sa - sb;
        return rideLabel(a).localeCompare(rideLabel(b));
      }),
    [rides],
  );

  const monthName = new Date().toLocaleString('en-CA', { month: 'long' });

  const openRide = (listing: ListingDetail) => {
    const status = listingStatus(listing);
    if (status === 'draft') {
      const step = draftStepsDone(listing, { payoutReady });
      navigate(`/list-your-ride/${listing.id}/${Math.max(1, step + 1)}`);
      return;
    }
    navigate(`/hosting/rides/${listing.id}`);
  };

  const publish = async (listing: ListingDetail, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPublishingId(listing.id);
    try {
      await publishHostListing(listing.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish');
    } finally {
      setPublishingId('');
    }
  };

  if (loading) {
    return (
      <div className="acct-page host-rides" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={100} />
        <Skeleton height={140} />
        <Skeleton height={140} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="acct-page">
        <Note tone="error" title="Couldn’t load your rides">
          <p>{error}</p>
          <Button onClick={() => void load()}>Try again</Button>
        </Note>
      </div>
    );
  }

  if (!rides.length) {
    return (
      <div className="acct-page host-rides host-rides--empty">
        <h1 className="acct-title">No rides listed</h1>
        <p className="acct-muted">List yours in minutes and earn when you’re not driving.</p>
        <Button href="/host">List your first ride</Button>
      </div>
    );
  }

  return (
    <div className="acct-page host-rides">
      <div className="acct-head">
        <div>
          <h1 className="acct-title">Your rides</h1>
          <p className="acct-muted">Earnings, payouts and the rides guests can book.</p>
        </div>
        <Button href="/list-your-ride" icon={<PlusIcon size={18} />}>
          List another ride
        </Button>
      </div>

      {banner ? (
        <div className="host-rides__banner host-rides__banner--warn">
          <span className="host-rides__banner-icon" aria-hidden="true">
            <WarningIcon size={20} />
          </span>
          <span className="host-rides__banner-copy">
            {banner.finishSetup ? <b>Finish payout setup. </b> : null}
            {banner.text.replace(/^Finish payout setup\.?\s*/i, '')}
            {banner.finishSetup ? (
              <>
                {' '}
                <Link to={banner.href}>Finish setup</Link>
              </>
            ) : (
              <>
                {' '}
                <Link to={banner.href}>Update bank account</Link>
              </>
            )}
          </span>
        </div>
      ) : null}

      <div className="host-rides__cards">
        <div className="host-rides__earn">
          <div>
            <div className="host-rides__earn-label">Earned in {monthName}</div>
            <div className="host-rides__earn-amount">{formatCadMoney(earned)}</div>
            <div className="host-rides__earn-meta">
              {trips} trip{trips === 1 ? '' : 's'}
            </div>
          </div>
          <Button variant="link" href="/hosting/payouts">
            Payouts
          </Button>
        </div>
        <Link to="/profile/trips?role=host" className="host-rides__stat-card">
          <div className="host-rides__earn-label">Requests to answer</div>
          <div className="host-rides__earn-amount">{requestCount}</div>
          <div className="host-rides__earn-meta">
            {requestCount === 1 ? 'Needs a reply' : 'Open requests'}
          </div>
        </Link>
        <Link to="/profile/trips?role=host&tab=upcoming" className="host-rides__stat-card">
          <div className="host-rides__earn-label">Upcoming trips</div>
          <div className="host-rides__earn-amount">{upcomingCount}</div>
          <div className="host-rides__earn-meta">On the calendar</div>
        </Link>
      </div>

      <div className="host-rides__phone-nav acct-phone-only">
        <ListGroup>
          {HOSTING_NAV.filter((item) => item.to !== '/hosting').map((item) => (
            <ListRow key={item.to} title={item.label} href={item.to} icon={item.icon} chevron />
          ))}
        </ListGroup>
      </div>

      <ul className="host-rides__grid">
        {sorted.map((listing) => {
          const status = listingStatus(listing);
          const photo = listingPhotoUrl(listing);
          const done = draftStepsDone(listing, { payoutReady });
          return (
            <li key={listing.id}>
              <button type="button" className="host-rides__tile" onClick={() => openRide(listing)}>
                {photo ? (
                  <img src={photo} alt="" className="host-rides__tile-photo" />
                ) : (
                  <div className="host-rides__tile-photo host-rides__tile-photo--empty" aria-hidden />
                )}
                <div className="host-rides__tile-body">
                  <div className="host-rides__tile-top">
                    <div className="host-rides__name">{rideLabel(listing)}</div>
                    <Pill tone={status === 'listed' ? 'mint' : status === 'draft' ? 'grey' : 'yellow'}>
                      {listingStatusLabel(listing)}
                    </Pill>
                  </div>
                  <div className="host-rides__meta">{listingPriceSummary(listing)}</div>
                  {status === 'snoozed' && listing.snoozedUntil ? (
                    <div className="host-rides__meta">
                      Hidden from search until {snoozeLabel(listing.snoozedUntil)} · trips stay booked
                    </div>
                  ) : null}
                  {status === 'draft' && done < 8 ? (
                    <Button
                      className="host-rides__continue"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openRide(listing);
                      }}
                    >
                      Continue
                    </Button>
                  ) : null}
                  {status === 'draft' && done >= 8 ? (
                    <Button
                      className="host-rides__continue"
                      loading={publishingId === listing.id}
                      onClick={(e) => void publish(listing, e)}
                    >
                      Publish
                    </Button>
                  ) : null}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function HostingRidesPage() {
  return (
    <HostingShell title="Your rides">
      <Body />
    </HostingShell>
  );
}
