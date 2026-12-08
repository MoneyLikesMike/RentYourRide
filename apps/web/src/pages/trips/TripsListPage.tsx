import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { acceptBooking, listBookings } from '../../api/bookings';
import { listHostListings } from '../../api/hostListings';
import type { ListingDetail } from '../../api/listings';
import { useAuth } from '../../auth/AuthContext';
import { HOSTING_NAV } from '../../components/hosting/nav';
import { TripCardBig, TripRow } from '../../components/trips/TripCard';
import PageMeta from '../../components/PageMeta';
import { Button, ChipGroup, Illustration, PageShell, Segmented, SideNav, Skeleton, StateScreen, useToast } from '../../components/ui';
import { cx } from '../../components/ui/cx';
import { SearchIcon } from '../../components/ui/icons';
import { rideName } from '../../utils/rideName';
import { trackEvent } from '../../utils/analytics';
import { formatTripRangeShort } from '../../utils/tripLocalDate';
import { getHostNetEarnings } from '../../utils/hostBookingEarnings';
import {
  checkInOpensAt,
  comingDetail,
  countedHostDollars,
  countsTowardHostEarnings,
  daysUntilLabel,
  displayTitle,
  earlierTitle,
  filterBookingsForGuest,
  filterBookingsForHost,
  formatMoney,
  formatReplyLeft,
  groupPast,
  guestMonthCount,
  guestPastStats,
  guestReviewRating,
  hostEarnedDollars,
  hostMonthCount,
  earningsCount,
  isCheckInOpen,
  isClosedNoShow,
  isPickupToday,
  modelName,
  monthTitle,
  openTripNote,
  pastReason,
  personName,
  replyRemainingMs,
  returnLine,
  reviewCandidate,
  splitGuestUpcoming,
  splitHostUpcoming,
  hostCheckInChip,
  hostTodayKind,
  guestReturned,
  tripEndYear,
  tripPhoto,
  withLifecycle,
  type Trip,
} from '../../utils/tripsList';

const ROLE_KEY = 'ryr_trips_role_v1';
const HOUR = 60 * 60 * 1000;

type Role = 'guest' | 'host';
type Tab = 'upcoming' | 'past';

const tripHref = (b: Trip) => `/profile/trips/${encodeURIComponent(b.id)}`;

function readRole(userId?: string): Role | null {
  try {
    const saved = localStorage.getItem(`${ROLE_KEY}:${userId || ''}`);
    return saved === 'host' || saved === 'guest' ? saved : null;
  } catch {
    return null;
  }
}

function Section({ title, count, children }: { title: string; count?: string | number | null; children: React.ReactNode }) {
  return (
    <section className="tlist-section">
      <h2 className="tlist-section__head">
        {title}
        {count != null && count !== '' ? <span className="tlist-section__count">{count}</span> : null}
      </h2>
      <div className="tlist-section__list">{children}</div>
    </section>
  );
}

function Fold({ title, detail, open, onToggle, children }: { title: string; detail: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className="tlist-section">
      <button type="button" className="tlist-fold" aria-expanded={open} onClick={onToggle}>
        <span>
          <b>{title}</b>
          <span>{detail}</span>
        </span>
        <span className={cx('tlist-fold__chev', open && 'is-open')} aria-hidden>
          ›
        </span>
      </button>
      {open ? <div className="tlist-section__list">{children}</div> : null}
    </section>
  );
}

function EmptyTrips({ hasPast }: { hasPast: boolean }) {
  return (
    <div className="tlist-empty">
      <Illustration name="noRides" size={168} label={hasPast ? 'Nothing coming up' : 'No trips yet'} />
      <h2 className="tlist-empty__title">{hasPast ? 'Nothing coming up' : 'No trips yet'}</h2>
      <p className="tlist-empty__text">When you book a ride, your trip and check-in live here.</p>
      <Button href="/find-your-car" icon={<SearchIcon size={18} />}>
        Find a ride
      </Button>
    </div>
  );
}

function GuestUpcoming({ trips, now }: { trips: Trip[]; now: number }) {
  const groups = splitGuestUpcoming(trips);
  return (
    <>
      {groups.happening.length ? (
        <Section title="Happening now">
          {groups.happening.map((b) => {
            const line = returnLine(b, now);
            const host = personName(b, 'host');
            const returned = guestReturned(b);
            const checkout = b.status === 'checkout_pending';
            if (returned) {
              return (
                <TripCardBig
                  key={b.id}
                  href={tripHref(b)}
                  photo={tripPhoto(b)}
                  title={displayTitle(b)}
                  detail={`Returned · ${host || 'Your host'} is checking the ride`}
                  status="Returned"
                  progress={3}
                  actions={
                    <Button variant="secondary" href={tripHref(b)}>
                      Trip details
                    </Button>
                  }
                />
              );
            }
            return (
              <TripCardBig
                key={b.id}
                href={tripHref(b)}
                photo={tripPhoto(b)}
                title={displayTitle(b)}
                detail={`${line.text}${host ? ` · ${host}` : ''}`}
                detailTone={line.overdue ? 'warn' : undefined}
                status={b.status === 'extension_pending' ? 'Extension requested' : checkout ? 'Finish checkout' : 'On the road'}
                progress={2}
                actions={
                  <>
                    <Button variant="secondary" href={tripHref(b)}>
                      Trip details
                    </Button>
                    <Button href={`${tripHref(b)}/check-out`}>{checkout ? 'Finish checkout' : 'End trip'}</Button>
                  </>
                }
              />
            );
          })}
        </Section>
      ) : null}
      {groups.waiting.length ? (
        <Section title="Waiting on" count={groups.waiting.length}>
          {groups.waiting.map((b) => {
            const left = replyRemainingMs(b, now);
            const saved = b.status === 'awaiting_verification';
            return (
              <TripRow
                key={b.id}
                href={tripHref(b)}
                photo={tripPhoto(b)}
                title={displayTitle(b)}
                detail={`${formatTripRangeShort(b.bookingDates, b.listingSnapshot)} · ${personName(b, 'host')}`}
                chip={{
                  label: saved ? 'Request saved · licence check' : `Host replying · ${formatReplyLeft(left)} left`,
                  tone: saved || (left != null && left >= HOUR) ? 'mint' : 'warn',
                }}
              />
            );
          })}
        </Section>
      ) : null}
      {groups.coming.length ? (
        <Section title="Coming up" count={groups.coming.length}>
          {groups.coming.map((b) => {
            if (!isPickupToday(b, now) && !(Number(b.bookingDates?.start) < now)) {
              const label = daysUntilLabel(b, now);
              return (
                <TripRow
                  key={b.id}
                  href={tripHref(b)}
                  photo={tripPhoto(b)}
                  title={displayTitle(b)}
                  detail={comingDetail(b)}
                  chip={label ? { label, tone: 'mint' } : null}
                />
              );
            }
            const passed = Number(b.bookingDates?.start) < now;
            const open = isCheckInOpen(b, now) || passed;
            const opensAt = checkInOpensAt(b);
            return (
              <TripCardBig
                key={b.id}
                href={tripHref(b)}
                photo={tripPhoto(b)}
                title={displayTitle(b)}
                detail={comingDetail(b)}
                status={passed ? 'Pickup passed' : 'Today'}
                statusTone="yellow"
                progress={b.status === 'checkin_pending' ? 1 : 0}
                actions={
                  <>
                    <Button variant="secondary" href={tripHref(b)}>
                      Trip details
                    </Button>
                    {open ? <Button href={`${tripHref(b)}/check-in`}>Start check-in</Button> : null}
                  </>
                }
                note={open ? null : opensAt ? `Check-in opens ${opensAt}` : 'Check-in opens one hour before pickup.'}
              />
            );
          })}
        </Section>
      ) : null}
    </>
  );
}

function GuestPast({ trips, now }: { trips: Trip[]; now: number }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const grouped = groupPast(trips, now);
  const stats = guestPastStats(trips);
  const review = reviewCandidate(trips);
  const row = (b: Trip) => {
    const rating = guestReviewRating(b);
    const noShow = isClosedNoShow(b);
    const faded = b.status === 'cancelled' || b.status === 'declined';
    const range = formatTripRangeShort(b.bookingDates, b.listingSnapshot);
    const chip = faded || noShow ? null : rating ? { label: `You rated ${rating}`, tone: 'star' as const } : { label: 'Review due', tone: 'yellow' as const };
    const detail = noShow ? `${range} · No-show` : faded ? `${range} · ${pastReason(b, 'guest')}` : `${range} · Completed`;
    return <TripRow key={b.id} href={tripHref(b)} photo={tripPhoto(b)} title={displayTitle(b)} detail={detail} chip={chip} faded={faded} />;
  };
  return (
    <>
      <div className="tlist-stats">
        <div>
          <b>{stats.trips}</b>
          <span>{stats.trips === 1 ? 'Trip' : 'Trips'}</span>
        </div>
        <div>
          <b>{stats.days}</b>
          <span>{stats.days === 1 ? 'Day on the road' : 'Days on the road'}</span>
        </div>
        <div>
          <b>{stats.rides}</b>
          <span>{stats.rides === 1 ? 'Ride tried' : 'Rides tried'}</span>
        </div>
      </div>
      {review ? (
        <div className="tlist-review">
          <img src={tripPhoto(review) || ''} alt="" className="tlist-review__photo" />
          <div className="tlist-review__copy">
            <b>How was the {modelName(review)}?</b>
            <span>
              {formatTripRangeShort(review.bookingDates, review.listingSnapshot)} · {personName(review, 'host')}
            </span>
          </div>
          <Button href={`${tripHref(review)}/review`}>Leave a review</Button>
        </div>
      ) : null}
      {grouped.months.map((g) => (
        <Section key={g.key} title={monthTitle(g)} count={guestMonthCount(g.trips)}>
          {g.trips.map(row)}
        </Section>
      ))}
      {grouped.earlierThisYear.length ? (
        <Fold
          title="Earlier this year"
          detail={`${earlierTitle(grouped.earlierThisYear, grouped.earlierYear)} · ${guestMonthCount(grouped.earlierThisYear)}`}
          open={!!open.earlier}
          onToggle={() => setOpen((p) => ({ ...p, earlier: !p.earlier }))}
        >
          {grouped.earlierThisYear.map(row)}
        </Fold>
      ) : null}
      {grouped.years.map((g) => (
        <Fold
          key={g.year}
          title={String(g.year)}
          detail={guestMonthCount(g.trips)}
          open={!!open[g.year]}
          onToggle={() => setOpen((p) => ({ ...p, [g.year]: !p[g.year] }))}
        >
          {g.trips.map(row)}
        </Fold>
      ))}
    </>
  );
}

function todayHeading(now: number) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/Winnipeg' }).format(new Date(now));
}

function HostUpcoming({ trips, now, onAccept, busyId }: { trips: Trip[]; now: number; onAccept: (b: Trip) => void; busyId: string | null }) {
  const groups = splitHostUpcoming(trips, now);
  const earn = (b: Trip) => {
    const dollars = getHostNetEarnings(b);
    return Number.isFinite(dollars) ? `You earn ${formatMoney(dollars)}` : '';
  };
  const dated = (b: Trip) => (
    <TripRow
      key={b.id}
      href={tripHref(b)}
      leading="photo"
      photo={tripPhoto(b)}
      title={`${modelName(b)} · ${personName(b, 'guest')}`}
      detail={[formatTripRangeShort(b.bookingDates, b.listingSnapshot), earn(b)].filter(Boolean).join(' · ')}
    />
  );
  return (
    <>
      {groups.reply.length ? (
        <Section title="Needs your reply" count={groups.reply.length}>
          {groups.reply.map((b) => {
            const left = replyRemainingMs(b, now);
            return (
              <TripRow
                key={b.id}
                href={tripHref(b)}
                leading="photo"
                photo={tripPhoto(b)}
                title={`${personName(b, 'guest')} wants your ${modelName(b)}`}
                detail={[formatTripRangeShort(b.bookingDates, b.listingSnapshot), earn(b)].filter(Boolean).join(' · ')}
                chip={{ label: `Reply in ${formatReplyLeft(left)}`, tone: left != null && left < HOUR ? 'warn' : 'mint' }}
                actions={
                  <>
                    <Button size="sm" href={tripHref(b)}>
                      Review
                    </Button>
                    <Button size="sm" variant="secondary" href={`${tripHref(b)}/decline`}>
                      Decline
                    </Button>
                    <Button size="sm" loading={busyId === b.id} onClick={() => onAccept(b)}>
                      Accept
                    </Button>
                  </>
                }
              />
            );
          })}
        </Section>
      ) : null}
      {groups.today.length ? (
        <Section title={`Today · ${todayHeading(now)}`}>
          {groups.today.map((b) => {
            const pickup = hostTodayKind(b) === 'pickup';
            const time = pickup ? b.bookingDates?.startTime : b.bookingDates?.endTime;
            const checkIn = hostCheckInChip(b, now);
            return (
              <TripRow
                key={b.id}
                href={tripHref(b)}
                leading="photo"
                photo={tripPhoto(b)}
                title={pickup ? `Pickup at ${time || '10:00 AM'}` : `Return at ${time || 'the return time'}`}
                detail={`${personName(b, 'guest')} · ${displayTitle(b)}`}
                chip={checkIn ? { label: checkIn, tone: 'mint' } : null}
                actions={
                  pickup ? (
                    <Button size="sm" href={`${tripHref(b)}/check-in`}>
                      Check in with guest
                    </Button>
                  ) : (
                    <Button size="sm" href={tripHref(b)}>
                      Inspect when it’s back
                    </Button>
                  )
                }
              />
            );
          })}
        </Section>
      ) : null}
      {groups.road.length ? (
        <Section title="On the road" count={groups.road.length}>
          {groups.road.map((b) => {
            const extension = b.status === 'extension_pending';
            const checkIn = hostCheckInChip(b, now);
            return (
              <TripRow
                key={b.id}
                href={extension ? `${tripHref(b)}/extension` : tripHref(b)}
                leading="photo"
                photo={tripPhoto(b)}
                title={`${personName(b, 'guest')} has your ${modelName(b)}`}
                detail={extension ? 'Extension requested' : returnLine(b, now).text}
                chip={extension ? { label: 'Extension requested', tone: 'warn' } : checkIn ? { label: checkIn, tone: 'mint' } : null}
                actions={
                  extension ? (
                    <Button size="sm" href={`${tripHref(b)}/extension`}>
                      Review
                    </Button>
                  ) : checkIn ? (
                    <Button size="sm" href={`${tripHref(b)}/check-in`}>
                      Check in with guest
                    </Button>
                  ) : (
                    <Button size="sm" href={tripHref(b)}>
                      Inspect when it’s back
                    </Button>
                  )
                }
              />
            );
          })}
        </Section>
      ) : null}
      {groups.inspect.length ? (
        <Section title="Ready to inspect" count={groups.inspect.length}>
          {groups.inspect.map((b) => (
            <TripRow
              key={b.id}
              href={tripHref(b)}
              leading="photo"
              photo={tripPhoto(b)}
              title={`${personName(b, 'guest')} · ${modelName(b)}`}
              detail={formatTripRangeShort(b.bookingDates, b.listingSnapshot)}
              chip={{ label: 'Returned · inspect', tone: 'yellow' }}
              actions={
                <Button size="sm" href={`${tripHref(b)}/inspection`}>
                  Inspect when it’s back
                </Button>
              }
            />
          ))}
        </Section>
      ) : null}
      {groups.missed.length ? (
        <Section title="Pickup passed" count={groups.missed.length}>
          {groups.missed.map((b) => (
            <TripRow
              key={b.id}
              href={tripHref(b)}
              leading="photo"
              photo={tripPhoto(b)}
              title={`${personName(b, 'guest')} · ${modelName(b)}`}
              detail={formatTripRangeShort(b.bookingDates, b.listingSnapshot)}
              chip={{ label: 'Not checked in', tone: 'warn' }}
              actions={
                <Button size="sm" href={tripHref(b)}>
                  Review
                </Button>
              }
            />
          ))}
        </Section>
      ) : null}
      {groups.open.length ? (
        <Section title="Return overdue" count={groups.open.length}>
          {groups.open.map((b) => (
            <TripRow
              key={b.id}
              href={tripHref(b)}
              leading="photo"
              photo={tripPhoto(b)}
              title={`${personName(b, 'guest')} · ${modelName(b)}`}
              detail={formatTripRangeShort(b.bookingDates, b.listingSnapshot)}
              chip={{ label: openTripNote(b), tone: 'warn' }}
              actions={
                <Button size="sm" href={tripHref(b)}>
                  Review
                </Button>
              }
            />
          ))}
        </Section>
      ) : null}
      {groups.week.length ? (
        <Section title="This week" count={groups.week.length}>
          {groups.week.map(dated)}
        </Section>
      ) : null}
      {groups.later.length ? (
        <Section title="Later" count={groups.later.length}>
          {groups.later.map(dated)}
        </Section>
      ) : null}
    </>
  );
}

function HostPast({ trips, now }: { trips: Trip[]; now: number }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const grouped = groupPast(trips, now);
  const year = new Date(now).getFullYear();
  const inYear = trips.filter((b) => tripEndYear(b) === year);
  const earned = inYear.filter(countsTowardHostEarnings);
  const noShows = inYear.filter(isClosedNoShow).length;
  const ratings = inYear.filter((b) => b.status === 'completed').map(guestReviewRating).filter((r): r is number => !!r);
  const rating = ratings.length ? (ratings.reduce((s, r) => s + r, 0) / ratings.length).toFixed(1) : null;
  const total = earned.reduce((s, b) => s + countedHostDollars(b), 0);
  const row = (b: Trip) => {
    const r = guestReviewRating(b);
    const range = formatTripRangeShort(b.bookingDates, b.listingSnapshot);
    const noShow = isClosedNoShow(b);
    const done = b.status === 'completed';
    const chip = !done || noShow ? null : r ? { label: `Rated you ${r}`, tone: 'star' as const } : b.hostReviewSubmittedAt ? null : { label: 'Review the guest', tone: 'yellow' as const };
    const amount = done || noShow ? `+${formatMoney(hostEarnedDollars(b)) || '$0'}` : '';
    const detail = noShow ? `${range} · No-show` : done ? `${range} · Completed` : `${range} · ${pastReason(b, 'host')}`;
    return (
      <TripRow key={b.id} href={tripHref(b)} leading="initial" initial={personName(b, 'guest')} title={`${modelName(b)} · ${personName(b, 'guest')}`} detail={detail} chip={chip} amount={amount} faded={!done && !noShow} />
    );
  };
  return (
    <>
      <div className="tlist-earned">
        <span className="tlist-earned__label">Earned in {year}</span>
        <div className="tlist-earned__row">
          <b className="tlist-earned__amount">{formatMoney(total) || '$0'}</b>
          <span className="tlist-earned__meta">
            {earningsCount(earned.length - noShows, noShows)}
            {rating ? ` · ${rating} ★` : ''}
          </span>
        </div>
        <Button variant="link" href="/hosting/payouts">
          Payouts ›
        </Button>
      </div>
      {grouped.months.map((g) => {
        const list = shown[g.key] ? g.trips : g.trips.slice(0, 3);
        const hidden = g.trips.length - list.length;
        return (
          <Section key={g.key} title={monthTitle(g)} count={hostMonthCount(g.trips)}>
            {list.map(row)}
            {hidden > 0 ? (
              <Button variant="link" onClick={() => setShown((p) => ({ ...p, [g.key]: true }))}>
                Show all {g.trips.length} in {monthTitle(g).split(' ')[0]}
              </Button>
            ) : null}
          </Section>
        );
      })}
      {grouped.earlierThisYear.length ? (
        <Fold
          title="Earlier this year"
          detail={`${earlierTitle(grouped.earlierThisYear, grouped.earlierYear)} · ${hostMonthCount(grouped.earlierThisYear)}`}
          open={!!open.earlier}
          onToggle={() => setOpen((p) => ({ ...p, earlier: !p.earlier }))}
        >
          {grouped.earlierThisYear.map(row)}
        </Fold>
      ) : null}
      {grouped.years.map((g) => (
        <Fold key={g.year} title={String(g.year)} detail={hostMonthCount(g.trips)} open={!!open[g.year]} onToggle={() => setOpen((p) => ({ ...p, [g.year]: !p[g.year] }))}>
          {g.trips.map(row)}
        </Fold>
      ))}
    </>
  );
}

function PastEmpty() {
  return (
    <StateScreen
      title="No past trips"
      text="Finished trips, as a guest or host, are listed here."
      actions={<Button href="/find-your-car">Find a ride</Button>}
    />
  );
}

function HostEmpty({ rides }: { rides: ListingDetail[] }) {
  if (!rides.length) {
    return (
      <StateScreen
        illustration="noRides"
        title="List your ride"
        text="Trips you host show up here once a ride is listed."
        actions={<Button href="/list-your-ride">List your ride</Button>}
      />
    );
  }
  return (
    <StateScreen
      illustration="noRides"
      title="No requests yet"
      text="Keep your calendar up to date so guests can book."
      actions={
        <>
          <Button href={`/profile/edit-ride/${encodeURIComponent(String(rides[0].id))}`}>Update availability</Button>
          <Button variant="secondary" href="/list-your-ride">
            List another ride
          </Button>
        </>
      }
    />
  );
}

export default function TripsListPage() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [guestRows, setGuestRows] = useState<Trip[]>([]);
  const [hostRows, setHostRows] = useState<Trip[]>([]);
  const [rides, setRides] = useState<ListingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [rideId, setRideId] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const paramRole = params.get('role');
  const savedRole = readRole(user?.id);
  const [autoRole, setAutoRole] = useState<Role | null>(null);
  const role: Role = paramRole === 'host' || paramRole === 'guest' ? paramRole : savedRole || autoRole || 'guest';
  const tab: Tab = params.get('tab') === 'past' ? 'past' : 'upcoming';

  const load = useCallback(async () => {
    try {
      const [guest, host, owned] = await Promise.all([
        listBookings('guest'),
        listBookings('host'),
        listHostListings().catch(() => [] as ListingDetail[]),
      ]);
      setGuestRows(filterBookingsForGuest(withLifecycle(guest), user?.id));
      setHostRows(filterBookingsForHost(withLifecycle(host), user?.id));
      setRides(owned.filter((r) => !(r as { deletedAt?: unknown }).deletedAt));
      setFailed(false);
      if (!savedRole && !paramRole) setAutoRole(owned.length > 0 && guest.length === 0 ? 'host' : 'guest');
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [user?.id, savedRole, paramRole]);

  useEffect(() => {
    if (isAuthenticated) void load();
  }, [isAuthenticated, load]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const setView = (next: { role?: Role; tab?: Tab }) => {
    const r = next.role ?? role;
    const t = next.tab ?? tab;
    try {
      localStorage.setItem(`${ROLE_KEY}:${user?.id || ''}`, r);
    } catch {
      /* private mode */
    }
    setParams({ role: r, tab: t }, { replace: true });
  };

  const visibleHost = useMemo(
    () => (rideId === 'all' ? hostRows : hostRows.filter((b) => String(b.listingSnapshot?.id || b.listingId) === rideId)),
    [hostRows, rideId],
  );

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  const showHost = rides.length > 0 || hostRows.length > 0;
  const effectiveRole: Role = showHost ? role : 'guest';
  const guestUp = splitGuestUpcoming(guestRows);
  const hostUp = splitHostUpcoming(visibleHost, now);
  const guestPast = groupPast(guestRows, now);
  const hostPast = groupPast(visibleHost, now);
  const upCount = effectiveRole === 'guest' ? guestUp.count : hostUp.count;
  const pastCount = effectiveRole === 'guest' ? guestPast.count : hostPast.count;

  const accept = async (b: Trip) => {
    setBusyId(b.id);
    try {
      await acceptBooking(b.id);
      trackEvent('request_accepted');
      navigate(`${tripHref(b)}/accepted`);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Couldn’t accept the request. Try again.', 'error');
      void load();
    } finally {
      setBusyId(null);
    }
  };

  const rideChips =
    effectiveRole === 'host' && rides.length > 1 ? (
      <div className="trips-ride-chips">
        <ChipGroup
          label="Filter by ride"
          value={rideId}
          onChange={setRideId}
          options={[
            { value: 'all', label: `All rides · ${rides.length}` },
            ...rides.map((r) => ({ value: String(r.id), label: rideName(r) })),
          ]}
        />
      </div>
    ) : null;

  let body: React.ReactNode;
  if (loading) {
    body = (
      <div className="tlist-loading" aria-busy="true">
        <Skeleton height={300} radius={32} />
        <Skeleton height={84} radius={24} />
        <Skeleton height={84} radius={24} />
      </div>
    );
  } else if (failed && !guestRows.length && !hostRows.length) {
    body = (
      <StateScreen
        illustration="somethingWrong"
        title="Something went wrong"
        text="We couldn’t load your trips."
        actions={<Button onClick={() => { setLoading(true); void load(); }}>Try again</Button>}
      />
    );
  } else if (effectiveRole === 'guest') {
    body =
      tab === 'upcoming' ? (
        guestUp.count ? <GuestUpcoming trips={guestRows} now={now} /> : <EmptyTrips hasPast={guestPast.count > 0} />
      ) : guestPast.count ? (
        <GuestPast trips={guestRows} now={now} />
      ) : (
        <PastEmpty />
      );
  } else {
    body = (
      <>
        {rideChips}
        {tab === 'upcoming' ? (
          hostUp.count ? <HostUpcoming trips={visibleHost} now={now} onAccept={accept} busyId={busyId} /> : <HostEmpty rides={rides} />
        ) : hostPast.count ? (
          <HostPast trips={visibleHost} now={now} />
        ) : (
          <PastEmpty />
        )}
      </>
    );
  }

  const content = (
    <div className="tlist-page">
      <div className="tlist-page__head">
        <h1 className="tlist-page__title">Trips</h1>
        {showHost ? (
          <Segmented
            label="Trips as"
            value={effectiveRole}
            onChange={(v) => setView({ role: v as Role })}
            options={[
              { value: 'guest', label: 'Guest' },
              { value: 'host', label: 'Host' },
            ]}
          />
        ) : null}
      </div>
      <div className="tlist-when">
        <Segmented
          label="When"
          tone="solid"
          value={tab}
          onChange={(v) => setView({ tab: v as 'upcoming' | 'past' })}
          options={[
            {
              value: 'upcoming',
              label: loading ? 'Upcoming' : `Upcoming · ${upCount}`,
            },
            {
              value: 'past',
              label: loading ? 'Past' : `Past · ${pastCount}`,
            },
          ]}
        />
      </div>
      <div role="tabpanel">{body}</div>
    </div>
  );

  const hostingNav = HOSTING_NAV.map((item) =>
    item.to.startsWith('/profile/trips')
      ? { ...item, badge: hostUp.reply.length || undefined }
      : item,
  );

  return (
    <PageShell tabBar pageBg={effectiveRole === 'host' ? 'headerStrip' : 'white'}>
      <PageMeta title="Trips | Rent Your Ride" noindex />
      {effectiveRole === 'host' ? (
        <div className="tlist-hostlayout">
          <SideNav
            title="Hosting"
            label="Hosting"
            activePath="/profile/trips"
            items={hostingNav}
          />
          {content}
        </div>
      ) : (
        content
      )}
    </PageShell>
  );
}
