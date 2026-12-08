import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  PixelRatio,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RoadScene from '../components/RoadScene';
import StateArt from '../components/states/StateArt';
import Button from '../components/ui/Button';
import Segmented from '../components/ui/Segmented';
import TripCard from '../components/ui/TripCard';
import { fonts, palette, radius, shadow, spacing, useThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { useListings } from '../context/ListingsContext';
import { useNetwork } from '../context/NetworkContext';
import { loadFailureKind, OfflineScreen, WentWrongScreen } from '../components/states/ProblemScreens';
import { useUserProfile } from '../context/UserProfileContext';
import { listBookings } from '../services/bookingsApi';
import { listingStatus } from '../utils/listingStatus';
import { navigateRootStack } from '../utils/navigateRootStack';
import { startListRideFlow } from '../utils/verificationGates';
import { rideLabel } from '../utils/rideLabel';
import { filterBookingsForGuest, filterBookingsForHost } from '../utils/hostBookingFilter';
import { listingCoverUri } from '../utils/listingPhotos';
import { formatTripRangeShort, tripWallDate } from '../utils/tripLocalDate';
import { getHostNetEarnings } from '../utils/hostBookingEarnings';
import {
  checkInOpensAt,
  comingDetail,
  daysUntilLabel,
  displayTitle,
  earlierTitle,
  formatMoney,
  formatReplyLeft,
  guestPastStats,
  groupPast,
  countedHostDollars,
  countsTowardHostEarnings,
  hostEarnedDollars,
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
  tripEndYear,
  tripPhoto,
  guestReviewRating,
} from '../utils/tripsList';

const ROLE_KEY = '@ryr_trips_role_v1';

function withLifecycle(rows) {
  return (rows || []).map((booking) => {
    const life = booking.lifecycle && typeof booking.lifecycle === 'object' ? booking.lifecycle : {};
    const created = typeof booking.createdAt === 'number'
      ? booking.createdAt
      : new Date(booking.createdAt || Date.now()).getTime();
    const status = booking.status;
    return { ...booking, ...life, status, createdAt: created };
  });
}

export default function RentalManagerScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const { user } = useAuth();
  const { firstName, lastName } = useUserProfile();
  const { listings, getMyListings, canUseListingsHub } = useListings();
  const { acceptGuestBooking, declineGuestBooking, refreshBookingsFromApi, rememberBookings } = useGuestBookings();
  const [role, setRole] = useState(route.params?.role === 'host' ? 'host' : 'guest');
  const [when, setWhen] = useState(route.params?.when === 'past' ? 'past' : 'upcoming');
  const [roleReady, setRoleReady] = useState(!!route.params?.role);
  const [guestRows, setGuestRows] = useState([]);
  const [hostRows, setHostRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(Date.now());
  const [rideId, setRideId] = useState('all');
  const [openGroups, setOpenGroups] = useState({});
  const [shownMonths, setShownMonths] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [loadProblem, setLoadProblem] = useState(null);
  const { online, epoch, refresh } = useNetwork();

  const [roleChosen, setRoleChosen] = useState(!!route.params?.role);
  useEffect(() => {
    if (!user?.id) {
      setRoleReady(true);
      return undefined;
    }
    let live = true;
    AsyncStorage.getItem(`${ROLE_KEY}:${user.id}`).then((saved) => {
      if (!live || route.params?.role) return;
      if (saved === 'host' || saved === 'guest') {
        setRole(saved);
        setRoleChosen(true);
      }
      setRoleReady(true);
    }).catch(() => setRoleReady(true));
    return () => {
      live = false;
    };
  }, [route.params?.role, user?.id]);

  useEffect(() => {
    if (route.params?.role === 'guest' || route.params?.role === 'host') setRole(route.params.role);
    if (route.params?.when === 'upcoming' || route.params?.when === 'past') setWhen(route.params.when);
  }, [route.params?.role, route.params?.when]);

  useEffect(() => {
    if (roleReady && user?.id) AsyncStorage.setItem(`${ROLE_KEY}:${user.id}`, role).catch(() => {});
  }, [role, roleReady, user?.id]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const load = useCallback(async () => {
    try {
      const [guest, host] = await Promise.all([
        listBookings('guest'),
        listBookings('host'),
      ]);
      setGuestRows(withLifecycle(guest));
      setHostRows(withLifecycle(host));
      setLoadProblem(null);
      rememberBookings?.([...(guest || []), ...(host || [])]);
      refreshBookingsFromApi?.();
    } catch (error) {
      console.warn('[Trips] load failed', error?.message || error);
      setLoadProblem(error);
    } finally {
      setLoading(false);
    }
  }, [epoch, refreshBookingsFromApi, rememberBookings]);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const guestBookings = useMemo(
    () => filterBookingsForGuest(guestRows, user?.id),
    [guestRows, user?.id],
  );
  const hostBookings = useMemo(
    () => filterBookingsForHost(hostRows, listings, firstName, lastName, user?.id),
    [hostRows, listings, firstName, lastName, user?.id],
  );
  // Same live rides as Your rides — soft-removed listings stay out of the count and chips.
  const ownedRides = useMemo(() => getMyListings(), [getMyListings]);
  useEffect(() => {
    if (!roleReady || roleChosen || loading || route.params?.role) return;
    if (ownedRides.length > 0 && guestRows.length === 0) setRole('host');
    setRoleChosen(true);
  }, [roleReady, roleChosen, loading, ownedRides.length, guestRows.length, route.params?.role]);
  useEffect(() => {
    if (rideId === 'all') return;
    if (!ownedRides.some((listing) => String(listing.id) === String(rideId))) {
      setRideId('all');
    }
  }, [ownedRides, rideId]);
  const visibleHost = useMemo(() => {
    if (rideId === 'all') return hostBookings;
    return hostBookings.filter((booking) => String(booking.listingSnapshot?.id) === String(rideId));
  }, [hostBookings, rideId]);

  const guestUpcoming = useMemo(() => splitGuestUpcoming(guestBookings, now), [guestBookings, now]);
  const hostUpcoming = useMemo(() => splitHostUpcoming(visibleHost, now), [visibleHost, now]);
  const guestPast = useMemo(() => groupPast(guestBookings, now), [guestBookings, now]);
  const hostPast = useMemo(() => groupPast(hostBookings, now), [hostBookings, now]);
  const upcomingCount = role === 'guest' ? guestUpcoming.count : hostUpcoming.count;
  const pastCount = role === 'guest' ? guestPast.count : hostPast.count;

  const openGuest = (booking) => navigation.push('GuestBookingDetailsScreen', { bookingId: booking.id });
  const openHost = (booking) => {
    if (booking.status === 'pending_host') {
      navigation.push('HostRequestScreen', { bookingId: booking.id });
      return;
    }
    if (booking.status === 'extension_pending') {
      navigation.push('HostExtensionScreen', { bookingId: booking.id });
      return;
    }
    navigation.push('HostBookingDetailsScreen', { bookingId: booking.id });
  };
  const startCheckIn = (booking) => navigation.push('GuestBookingDetailsScreen', { bookingId: booking.id });

  const decide = async (booking, accepted) => {
    setBusyId(booking.id);
    try {
      if (accepted) await acceptGuestBooking(booking.id);
      else await declineGuestBooking(booking.id);
      await load();
    } finally {
      setBusyId(null);
    }
  };

  const openPayouts = () => {
    navigation.navigate(canUseListingsHub ? 'PayoutsDashboardScreen' : 'PayoutEmptyStateScreen');
  };

  const earnedYear = new Date(now).getFullYear();
  const yearDone = hostBookings.filter((booking) => booking.status === 'completed' && tripEndYear(booking) === earnedYear);
  const yearNoShows = hostBookings.filter((booking) => isClosedNoShow(booking) && tripEndYear(booking) === earnedYear);
  const yearEarned = hostBookings.filter((booking) => tripEndYear(booking) === earnedYear && countsTowardHostEarnings(booking));
  const yearRatings = yearDone.map(guestReviewRating).filter(Boolean);
  const yearTrips = yearEarned.length;
  const hostRating = yearRatings.length
    ? (yearRatings.reduce((sum, rating) => sum + rating, 0) / yearRatings.length).toFixed(1)
    : null;
  const earned = yearEarned.reduce((sum, booking) => sum + countedHostDollars(booking), 0);
  const problem = !loading && guestRows.length === 0 && hostRows.length === 0
    ? loadFailureKind(loadProblem, online)
    : null;
  if (problem === 'offline') {
    return <OfflineScreen onRetry={() => { setLoading(true); refresh(); load(); }} />;
  }
  if (problem === 'wrong') {
    return <WentWrongScreen onRetry={() => { setLoading(true); load(); }} />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 16,
          paddingHorizontal: spacing.screen,
          paddingBottom: insets.bottom + 120,
          gap: 14,
        }}
      >
        <Text style={[styles.title, { color: colors.text }]}>Trips</Text>
        <Segmented
          options={[{ key: 'guest', label: 'Guest' }, { key: 'host', label: 'Host' }]}
          value={role}
          onChange={setRole}
        />
        {role === 'host' && ownedRides.length === 0 && hostUpcoming.count === 0 && hostPast.count === 0 ? null : (
          <View style={[styles.tabs, { borderBottomColor: colors.separator }]}>
            <Tab label="Upcoming" count={upcomingCount} selected={when === 'upcoming'} onPress={() => setWhen('upcoming')} />
            <Tab label="Past" count={pastCount} selected={when === 'past'} onPress={() => setWhen('past')} />
          </View>
        )}

        {loading ? <ActivityIndicator color={palette.teal} style={{ marginTop: 24 }} /> : null}

        {!loading && role === 'guest' && when === 'upcoming' ? (
          guestUpcoming.count === 0 ? (
            <EmptyTrips
              hasPast={guestPast.count > 0}
              onFind={() => navigation.navigate('HomeTab')}
            />
          ) : (
            <GuestUpcoming
              groups={guestUpcoming}
              now={now}
              onOpen={openGuest}
              onCheckIn={startCheckIn}
            />
          )
        ) : null}

        {!loading && role === 'guest' && when === 'past' ? (
          guestPast.count === 0 ? (
            <PastEmpty onFind={() => navigation.navigate('HomeTab')} />
          ) : (
          <GuestPast
            bookings={guestBookings}
            grouped={guestPast}
            now={now}
            openGroups={openGroups}
            setOpenGroups={setOpenGroups}
            onOpen={openGuest}
            onReview={(booking) => navigation.navigate('GuestHostReviewScreen', { bookingId: booking.id })}
          />
          )
        ) : null}

        {!loading && role === 'host' && when === 'upcoming' ? (
          <>
            {ownedRides.length > 1 ? (
              <RideChips rides={ownedRides} rideId={rideId} onRide={setRideId} />
            ) : null}
            {hostUpcoming.count === 0 ? (
              <EmptyHostTrips
                listed={ownedRides.some((listing) => listingStatus(listing) === 'listed' || listingStatus(listing) === 'snoozed')}
                onAvailability={() => {
                  const ride = ownedRides.find((listing) => listingStatus(listing) === 'listed') || ownedRides[0];
                  if (!ride?.id) {
                    startListRideFlow(navigation);
                    return;
                  }
                  navigateRootStack(navigation, 'ListRideStack', {
                    screen: 'HostCalendarScreen',
                    params: { listingId: ride.id },
                  });
                }}
                onList={() => startListRideFlow(navigation)}
              />
            ) : (
              <HostUpcoming
                groups={hostUpcoming}
                now={now}
                onOpen={openHost}
              />
            )}
            {ownedRides.length ? (
              <YourRides rides={ownedRides} onPress={() => navigation.navigate('ProfileScreen', { screen: 'YourRidesScreen', initial: false })} />
            ) : null}
          </>
        ) : null}

        {!loading && role === 'host' && when === 'past' ? (
          hostPast.count === 0 ? (
            <PastEmpty onFind={() => navigation.navigate('HomeTab')} />
          ) : (
          <HostPast
            grouped={hostPast}
            earnedLabel={`Earned in ${earnedYear}`}
            earned={formatMoney(earned)}
            tripCount={yearTrips}
            noShowCount={yearNoShows.length}
            rating={hostRating}
            rides={ownedRides}
            rideId={rideId}
            onRide={setRideId}
            shownMonths={shownMonths}
            setShownMonths={setShownMonths}
            openGroups={openGroups}
            setOpenGroups={setOpenGroups}
            onOpen={openHost}
            onPayouts={openPayouts}
          />
          )
        ) : null}
      </ScrollView>
    </View>
  );
}

function Tab({ label, count, selected, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected }} onPress={onPress} style={styles.tab}>
      <Text style={[styles.tabLabel, { color: selected ? colors.text : colors.textSecondary }]}>
        {label} <Text style={{ color: colors.textSecondary }}>{count}</Text>
      </Text>
      {selected ? <View style={[styles.tabLine, { backgroundColor: palette.teal }]} /> : null}
    </Pressable>
  );
}

function Section({ title, count, children }) {
  const colors = useThemeColors();
  if (!children) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        {count != null ? <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>{count}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function GuestUpcoming({ groups, now, onOpen, onCheckIn }) {
  const colors = useThemeColors();
  return (
    <>
      {groups.happening.length ? (
        <Section title="Happening now">
          {groups.happening.map((booking) => {
            const line = returnLine(booking, now);
            return (
              <TripCard
                key={booking.id}
                size="big"
                insetPhoto
                photo={tripPhoto(booking)}
                title={displayTitle(booking)}
                titleFont={fonts.heavy}
                detail={`${line.text}${personName(booking, 'host') ? ` · ${personName(booking, 'host')}` : ''}`}
                detailColor={line.overdue ? palette.yellow : colors.textSecondary}
                status={booking.status === 'extension_pending' ? 'Extension requested' : booking.status === 'checkout_pending' ? 'Finish checkout' : 'On the road'}
                statusTone="light"
                progress={2}
                secondary={{ label: 'Trip details', variant: 'secondary', onPress: () => onOpen(booking) }}
                primary={{ label: booking.status === 'checkout_pending' ? 'Finish checkout' : 'End trip', variant: 'primary', onPress: () => onOpen(booking) }}
              />
            );
          })}
        </Section>
      ) : null}
      {groups.waiting.length ? (
        <Section title="Waiting on" count={groups.waiting.length}>
          {groups.waiting.map((booking) => {
            const left = replyRemainingMs(booking, now);
            const note = booking.status === 'awaiting_verification'
              ? 'Checking your licence'
              : `Host replying · ${formatReplyLeft(left)} left`;
            return (
              <TripLine
                key={booking.id}
                booking={booking}
                title={displayTitle(booking)}
                detail={`${formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)} · ${personName(booking, 'host')}`}
                chip={{
                  label: note,
                  tone: booking.status === 'awaiting_verification' || (left != null && left >= 60 * 60 * 1000) ? 'mint' : 'warn',
                }}
                onPress={() => onOpen(booking)}
              />
            );
          })}
        </Section>
      ) : null}
      {groups.coming.length ? (
        <Section title="Coming up" count={groups.coming.length}>
          {groups.coming.map((booking) => {
            if (!isPickupToday(booking, now)) {
              return (
                <TripLine
                  key={booking.id}
                  booking={booking}
                  title={displayTitle(booking)}
                  detail={comingDetail(booking, now)}
                  chip={daysUntilLabel(booking, now) ? { label: daysUntilLabel(booking, now), tone: 'mint' } : null}
                  onPress={() => onOpen(booking)}
                />
              );
            }
            const pickupPassed = Number(booking.bookingDates?.start) < now;
            const open = isCheckInOpen(booking, now) || pickupPassed;
            const opensAt = checkInOpensAt(booking);
            return (
              <TripCard
                key={booking.id}
                size="big"
                photo={tripPhoto(booking)}
                title={displayTitle(booking)}
                titleFont={fonts.heavy}
                detail={comingDetail(booking, now)}
                status={pickupPassed ? 'Pickup passed' : 'Today'}
                statusTone="light"
                progress={booking.status === 'checkin_pending' ? 1 : 0}
                secondary={{ label: 'Trip details', variant: 'secondary', onPress: () => onOpen(booking) }}
                primary={open ? { label: 'Start check-in', variant: 'primary', onPress: () => onCheckIn(booking) } : null}
                note={!open && opensAt ? `Check-in opens ${opensAt}` : (!open ? 'Check-in opens one hour before pickup.' : null)}
              />
            );
          })}
        </Section>
      ) : null}
    </>
  );
}

function GuestPast({ bookings, grouped, openGroups, setOpenGroups, onOpen, onReview }) {
  const colors = useThemeColors();
  const stats = guestPastStats(bookings);
  const review = reviewCandidate(bookings);
  if (!grouped.count) {
    return <Text style={[styles.emptyLine, { color: colors.textSecondary }]}>Past trips show up here.</Text>;
  }
  return (
    <>
      <View style={styles.stats}>
        <Stat value={stats.trips} label={stats.trips === 1 ? 'trip' : 'trips'} />
        <Stat value={stats.days} label={stats.days === 1 ? 'day on the road' : 'days on the road'} />
        <Stat value={stats.rides} label={stats.rides === 1 ? 'ride tried' : 'rides tried'} />
      </View>
      {review ? (
        <View style={[styles.review, PixelRatio.getFontScale() >= 1.25 && styles.reviewStacked, { backgroundColor: colors.fill }]}>
          <View style={styles.reviewCopy}>
            <PhotoThumb booking={review} size="review" />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.reviewTitle, { color: colors.text }]}>How was the {modelName(review)}?</Text>
              <Text style={[styles.detail, { color: colors.textSecondary }]}>
                {formatTripRangeShort(review.bookingDates, review.listingSnapshot)} · {personName(review, 'host')}
              </Text>
            </View>
          </View>
          <Pressable onPress={() => onReview(review)} style={[styles.reviewBtn, PixelRatio.getFontScale() >= 1.25 && styles.reviewBtnWide]}>
            <Text style={styles.reviewBtnLabel}>Leave a review</Text>
          </Pressable>
        </View>
      ) : null}
      {grouped.months.map((group) => (
        <Section key={group.key} title={monthTitle(group)} count={guestMonthCount(group.trips)}>
          {group.trips.map((booking) => (
            <PastRow key={booking.id} booking={booking} onOpen={onOpen} />
          ))}
        </Section>
      ))}
      {grouped.earlierThisYear.length ? (
        <Fold
          title={earlierTitle(grouped.earlierThisYear, grouped.earlierYear)}
          detail={`${guestMonthCount(grouped.earlierThisYear)} · tap to show`}
          open={!!openGroups.earlier}
          onPress={() => setOpenGroups((prev) => ({ ...prev, earlier: !prev.earlier }))}
        >
          {openGroups.earlier ? grouped.earlierThisYear.map((booking) => (
            <PastRow key={booking.id} booking={booking} onOpen={onOpen} />
          )) : null}
        </Fold>
      ) : null}
      {grouped.years.map((group) => (
        <Fold
          key={group.year}
          title={String(group.year)}
          detail={guestMonthCount(group.trips)}
          open={!!openGroups[group.year]}
          onPress={() => setOpenGroups((prev) => ({ ...prev, [group.year]: !prev[group.year] }))}
        >
          {openGroups[group.year] ? group.trips.map((booking) => (
            <PastRow key={booking.id} booking={booking} onOpen={onOpen} />
          )) : null}
        </Fold>
      ))}
    </>
  );
}

function PastRow({ booking, onOpen }) {
  const rating = guestReviewRating(booking);
  const noShow = isClosedNoShow(booking);
  const faded = booking.status === 'cancelled' || booking.status === 'declined';
  const range = formatTripRangeShort(booking.bookingDates, booking.listingSnapshot);
  const chip = faded || noShow
    ? null
    : rating
      ? { label: `You rated ${rating}`, tone: 'star' }
      : { label: 'Review due', tone: 'yellow' };
  const detail = noShow
    ? `${range} · No-show`
    : faded
      ? `${range} · ${pastReason(booking, 'guest')}`
      : `${range} · Completed`;
  return (
    <TripLine
      booking={booking}
      title={displayTitle(booking)}
      detail={detail}
      chip={chip}
      faded={faded}
      onPress={() => onOpen(booking)}
    />
  );
}

function HostUpcoming({ groups, now, onOpen }) {
  const block = (title, rows, render) => (
    rows.length ? <Section title={title} count={title === 'Today' ? null : rows.length}>{rows.map(render)}</Section> : null
  );
  const earn = (booking) => {
    const dollars = getHostNetEarnings(booking);
    return Number.isFinite(dollars) ? `You earn ${formatMoney(dollars)}` : '';
  };
  return (
    <>
      {block('Ready to inspect', groups.inspect || [], (booking) => (
        <TripLine
          key={booking.id}
          leading="initial"
          booking={booking}
          title={`${personName(booking, 'guest')} · ${modelName(booking)}`}
          detail={formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}
          chip={{ label: 'Returned · inspect', tone: 'yellow' }}
          onPress={() => onOpen(booking)}
        />
      ))}
      {block('Pickup passed', groups.missed || [], (booking) => (
        <TripLine
          key={booking.id}
          leading="initial"
          booking={booking}
          title={`${personName(booking, 'guest')} · ${modelName(booking)}`}
          detail={formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}
          chip={{ label: 'Not checked in', tone: 'warn' }}
          onPress={() => onOpen(booking)}
        />
      ))}
      {block('Return overdue', groups.open || [], (booking) => (
        <TripLine
          key={booking.id}
          leading="initial"
          booking={booking}
          title={`${personName(booking, 'guest')} · ${modelName(booking)}`}
          detail={formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}
          chip={{ label: openTripNote(booking), tone: 'warn' }}
          onPress={() => onOpen(booking)}
        />
      ))}
      {block('Needs your reply', groups.reply, (booking) => {
        const left = replyRemainingMs(booking, now);
        const range = formatTripRangeShort(booking.bookingDates, booking.listingSnapshot);
        return (
          <TripLine
            key={booking.id}
            leading="initial"
            booking={booking}
            title={`${personName(booking, 'guest')} wants your ${modelName(booking)}`}
            detail={[range, earn(booking)].filter(Boolean).join(' · ')}
            chip={{ label: `Reply in ${formatReplyLeft(left)}`, tone: 'warn' }}
            onPress={() => onOpen(booking)}
          />
        );
      })}
      {groups.today.length ? (
        <Section title="Today" count={todayHeading(now)}>
          {groups.today.map((booking) => {
        const pickup = hostTodayKind(booking) === 'pickup';
        const time = pickup ? booking.bookingDates?.startTime : booking.bookingDates?.endTime;
        const checkIn = hostCheckInChip(booking, now);
        const label = checkIn || (pickup ? null : "Inspect when it's back");
        return (
          <TripLine
            key={booking.id}
            leading="icon"
            booking={booking}
            title={pickup ? `Pickup at ${time || '10:00 AM'}` : `Return at ${time || 'the return time'}`}
            detail={`${personName(booking, 'guest')} · ${displayTitle(booking)}`}
            chip={label ? { label, tone: 'mint' } : null}
            onPress={() => onOpen(booking)}
          />
        );
          })}
        </Section>
      ) : null}
      {block('On the road', groups.road, (booking) => {
        const schedule = booking.hostPayoutSchedule;
        const paidWeek = Array.isArray(booking.hostPayoutParts)
          ? booking.hostPayoutParts.find((part) => part?.transferId && part.kind === 'week')
          : null;
        const extension = booking.status === 'extension_pending';
        const checkIn = hostCheckInChip(booking, now);
        const note = extension
          ? 'Extension requested'
          : paidWeek
            ? `Week ${paidWeek.week} paid${schedule?.nextDueAt ? ` · next part ${new Date(schedule.nextDueAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}`
            : returnLine(booking, now).text;
        return (
          <TripLine
            key={booking.id}
            leading="initial"
            booking={booking}
            title={`${personName(booking, 'guest')} has your ${modelName(booking)}`}
            detail={note}
            chip={extension
              ? { label: 'Extension requested', tone: 'warn' }
              : checkIn
                ? { label: checkIn, tone: 'mint' }
                : paidWeek ? { label: `Week ${paidWeek.week} paid`, tone: 'mint' } : null}
            onPress={() => onOpen(booking)}
          />
        );
      })}
      {block('This week', groups.week, (booking) => (
        <DatedHostRow key={booking.id} booking={booking} earn={earn(booking)} onPress={() => onOpen(booking)} />
      ))}
      {block('Later', groups.later, (booking) => (
        <DatedHostRow key={booking.id} booking={booking} earn={earn(booking)} onPress={() => onOpen(booking)} />
      ))}
    </>
  );
}

function DatedHostRow({ booking, earn, onPress }) {
  const wall = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const range = formatTripRangeShort(booking.bookingDates, booking.listingSnapshot);
  return (
    <TripLine
      leading="date"
      date={wall ? { mon: months[wall.m - 1], day: wall.d } : null}
      booking={booking}
      title={`${modelName(booking)} · ${personName(booking, 'guest')}`}
      detail={[range, earn].filter(Boolean).join(' · ')}
      onPress={onPress}
    />
  );
}

function HostPast({
  grouped, earnedLabel, earned, tripCount, noShowCount, rating, rides, rideId, onRide,
  shownMonths, setShownMonths, openGroups, setOpenGroups, onOpen, onPayouts,
}) {
  return (
    <>
      <View style={styles.earned}>
        <Text style={styles.earnedLabel}>{earnedLabel}</Text>
        <View style={styles.earnedRow}>
          <Text style={styles.earnedAmount}>{earned || '$0'}</Text>
          <Text style={styles.earnedMeta}>
            {earningsCount(tripCount, noShowCount)}{rating ? ` · ${rating} ★` : ''}
          </Text>
        </View>
        <Pressable onPress={onPayouts}><Text style={styles.payouts}>Payouts ›</Text></Pressable>
      </View>
      {rides.length > 1 ? (
        <RideChips rides={rides} rideId={rideId} onRide={onRide} />
      ) : null}
      {grouped.months.map((group) => {
        const shown = shownMonths[group.key] ? group.trips : group.trips.slice(0, 3);
        const hidden = group.trips.length - shown.length;
        const total = monthCountLabel(group.trips);
        return (
          <Section key={group.key} title={monthTitle(group)} count={total}>
            {shown.map((booking) => (
              <HostPastRow key={booking.id} booking={booking} onOpen={onOpen} />
            ))}
            {hidden > 0 ? (
              <Pressable onPress={() => setShownMonths((prev) => ({ ...prev, [group.key]: true }))} style={styles.showAll}>
                <Text style={styles.payouts}>Show all {group.trips.length} in {monthTitle(group).split(' ')[0]}</Text>
              </Pressable>
            ) : null}
          </Section>
        );
      })}
      {grouped.earlierThisYear?.length ? (
        <Fold
          title={earlierTitle(grouped.earlierThisYear, grouped.earlierYear)}
          detail={monthCountLabel(grouped.earlierThisYear)}
          open={!!openGroups.hostEarlier}
          onPress={() => setOpenGroups((prev) => ({ ...prev, hostEarlier: !prev.hostEarlier }))}
        >
          {openGroups.hostEarlier ? grouped.earlierThisYear.map((booking) => (
            <HostPastRow key={booking.id} booking={booking} onOpen={onOpen} />
          )) : null}
        </Fold>
      ) : null}
      {grouped.years.map((group) => (
        <Fold
          key={group.year}
          title={String(group.year)}
          detail={monthCountLabel(group.trips)}
          open={!!openGroups[`h${group.year}`]}
          onPress={() => setOpenGroups((prev) => ({ ...prev, [`h${group.year}`]: !prev[`h${group.year}`] }))}
        >
          {openGroups[`h${group.year}`] ? group.trips.map((booking) => (
            <HostPastRow key={booking.id} booking={booking} onOpen={onOpen} />
          )) : null}
        </Fold>
      ))}
    </>
  );
}

function HostPastRow({ booking, onOpen }) {
  const rating = guestReviewRating(booking);
  const range = formatTripRangeShort(booking.bookingDates, booking.listingSnapshot);
  const noShow = isClosedNoShow(booking);
  const done = booking.status === 'completed';
  const chip = !done || noShow
    ? null
    : rating
      ? { label: `Rated you ${rating}`, tone: 'star' }
      : booking.hostReviewSubmittedAt
        ? null
        : { label: 'Review the guest', tone: 'yellow' };
  const amount = done || noShow ? `+${formatMoney(hostEarnedDollars(booking)) || '$0'}` : '';
  const detail = noShow ? `${range} · No-show` : done ? `${range} · Completed` : `${range} · ${pastReason(booking, 'host')}`;
  return (
    <TripLine
      leading="initial"
      booking={booking}
      title={`${modelName(booking)} · ${personName(booking, 'guest')}`}
      detail={detail}
      chip={chip}
      amount={amount}
      faded={!done && !noShow}
      onPress={() => onOpen(booking)}
    />
  );
}

function todayHeading(now) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'America/Winnipeg',
  }).format(new Date(now));
}

function RideChips({ rides, rideId, onRide }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
      <RideChip label="All rides" selected={rideId === 'all'} onPress={() => onRide('all')} />
      {rides.map((listing) => (
        <RideChip
          key={listing.id}
          label={rideLabel(listing)}
          selected={rideId === String(listing.id)}
          onPress={() => onRide(String(listing.id))}
        />
      ))}
    </ScrollView>
  );
}

function YourRides({ rides, onPress }) {
  const colors = useThemeColors();
  const thumbs = (rides || []).slice(0, 3);
  return (
    <Pressable onPress={onPress} style={[styles.yourRides, shadow.card, { backgroundColor: colors.surface }]}>
      <View style={styles.thumbs}>
        {thumbs.map((ride, index) => {
          const uri = listingCoverUri(ride.photos);
          return uri ? (
            <Image key={ride.id} source={{ uri }} style={[styles.thumb, index ? { marginLeft: -10 } : null]} />
          ) : (
            <View key={ride.id} style={[styles.thumb, styles.photoEmpty, index ? { marginLeft: -10 } : null]}>
              <Ionicons name="car-sport-outline" size={16} color={palette.teal} />
            </View>
          );
        })}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Your rides · {rides.length}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>Calendars, prices and listings</Text>
      </View>
      <Text style={[styles.chevron, { color: colors.textSecondary }]}>›</Text>
    </Pressable>
  );
}

function TripLine({ leading = 'photo', booking, title, detail, chip, amount, date, faded, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.line, shadow.card, { backgroundColor: colors.surface, opacity: faded ? 0.55 : 1 }]}
    >
      {leading === 'photo' ? <PhotoThumb booking={booking} /> : null}
      {leading === 'initial' ? <Initial name={personName(booking, 'guest')} /> : null}
      {leading === 'icon' ? (
        <View style={styles.iconBubble}>
          <Ionicons name="key-outline" size={18} color={palette.white} />
        </View>
      ) : null}
      {leading === 'date' ? (
        <View style={styles.dateBlock}>
          <Text style={[styles.dateMon, { color: colors.textSecondary }]}>{date?.mon}</Text>
          <Text style={[styles.dateDay, { color: colors.text }]}>{date?.day}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.lineTitle, { color: colors.text }]} numberOfLines={2}>{title}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text> : null}
        {chip ? <LineChip chip={chip} /> : null}
      </View>
      {amount ? <Text style={styles.amount}>{amount}</Text> : null}
      <Text style={[styles.chevron, { color: colors.textTertiary }]}>›</Text>
    </Pressable>
  );
}

function CarPlaceholder({ size }) {
  const box = size === 'review' ? styles.reviewPhoto : styles.photo;
  return (
    <View style={[box, styles.photoEmpty]}>
      <Ionicons name="car-sport" size={size === 'review' ? 28 : 22} color={palette.teal} />
    </View>
  );
}

function PhotoThumb({ booking, size }) {
  const uri = tripPhoto(booking);
  const box = size === 'review' ? styles.reviewPhoto : styles.photo;
  const [failed, setFailed] = useState(false);
  if (!uri || failed) return <CarPlaceholder size={size} />;
  return <Image source={{ uri }} style={box} onError={() => setFailed(true)} />;
}

const INITIAL_COLORS = [palette.teal, palette.deepTeal, palette.nightRoad, palette.yellow];

function Initial({ name }) {
  const letter = (name || '?').trim().charAt(0).toUpperCase() || '?';
  const color = INITIAL_COLORS[letter.charCodeAt(0) % INITIAL_COLORS.length];
  return (
    <View style={[styles.initial, { backgroundColor: color }]}>
      <Text style={[styles.initialText, { color: color === palette.yellow ? palette.nightRoad : palette.white }]}>{letter}</Text>
    </View>
  );
}

function LineChip({ chip }) {
  const colors = useThemeColors();
  if (chip.tone === 'star') {
    return <Text style={[styles.starLine, { color: colors.text }]}>★ {chip.label}</Text>;
  }
  const bg = chip.tone === 'yellow' ? palette.yellow : chip.tone === 'mint' ? palette.mint : '#FFE3D3';
  const fg = chip.tone === 'yellow' ? palette.nightRoad : chip.tone === 'mint' ? palette.deepTeal : '#B4471A';
  const clock = chip.tone === 'warn' && String(chip.label).startsWith('Reply');
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {clock ? <Ionicons name="time-outline" size={13} color={fg} /> : null}
      <Text style={[styles.chipLabel, { color: fg }]}>{chip.label}</Text>
    </View>
  );
}

function EmptyHostTrips({ listed, onAvailability, onList }) {
  const colors = useThemeColors();
  if (!listed) {
    return (
      <View style={styles.empty}>
        <StateArt name="car-sport-outline" />
        <Text style={[styles.emptyTitle, { color: colors.text }]}>List your ride</Text>
        <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
          Trips you host show up here once a ride is listed.
        </Text>
        <Button label="List your ride" onPress={onList} />
      </View>
    );
  }
  return (
    <View style={styles.empty}>
      <StateArt name="car-sport-outline" />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>No requests yet</Text>
      <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
        Keep your calendar up to date so guests can book.
      </Text>
      <Button label="Update availability" onPress={onAvailability} />
      <Button label={listed ? 'List another ride' : 'List your ride'} variant="secondary" onPress={onList} />
    </View>
  );
}

function PastEmpty({ onFind }) {
  const colors = useThemeColors();
  return (
    <View style={styles.empty}>
      <StateArt name="trail-sign-outline" />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>No past trips</Text>
      <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
        Finished trips, as a guest or host, are listed here.
      </Text>
      <Button label="Find a ride" onPress={onFind} />
    </View>
  );
}

function EmptyTrips({ hasPast, host, onFind }) {
  const colors = useThemeColors();
  const night = useColorScheme() === 'dark';
  const [roadWidth, setRoadWidth] = useState(0);
  return (
    <View style={styles.empty}>
      <View style={styles.road} onLayout={(event) => setRoadWidth(event.nativeEvent.layout.width)}>
        {roadWidth > 0 ? (
          <RoadScene width={roadWidth} height={210} top={0.35} carSize={48} speed={0.6} night={night} />
        ) : null}
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{hasPast ? 'Nothing coming up' : 'No trips yet'}</Text>
      <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
        {host
          ? 'When a guest books your ride, the trip shows up here.'
          : 'When you book a ride, your trip and check-in live here.'}
      </Text>
      {!host ? (
        <Pressable onPress={onFind} style={styles.find}>
          <Ionicons name="search" size={20} color={palette.white} />
          <Text style={styles.findLabel}>Find a ride</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Stat({ value, label }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.stat, { borderColor: colors.separator }]}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

function Fold({ title, detail, amount, open, onPress, children }) {
  const colors = useThemeColors();
  return (
    <View style={styles.section}>
      <Pressable onPress={onPress} style={[styles.fold, { backgroundColor: colors.fill }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.foldTitle, { color: colors.text }]}>{title}</Text>
          {detail && !String(detail).startsWith('$') ? (
            <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text>
          ) : null}
        </View>
        {String(detail || '').startsWith('$') ? (
          <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>{detail}</Text>
        ) : null}
        {amount ? <Text style={[styles.foldAmount, { color: colors.text }]}>{amount}</Text> : null}
        <Text style={[styles.chevron, { color: colors.textSecondary }]}>{open ? '⌄' : '›'}</Text>
      </Pressable>
      {children}
    </View>
  );
}

function earnedTotal(trips) {
  const total = (trips || []).reduce((sum, booking) => sum + countedHostDollars(booking), 0);
  return formatMoney(total) || '$0';
}

function countPhrase(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function earningsCount(trips, noShows) {
  const parts = [];
  if (trips) parts.push(countPhrase(trips, 'trip'));
  if (noShows) parts.push(countPhrase(noShows, 'no-show'));
  return parts.join(' · ') || '0 trips';
}

function guestMonthCount(trips) {
  const rows = trips || [];
  const closed = rows.filter((booking) => booking.status === 'cancelled' || booking.status === 'declined').length;
  const noShows = rows.filter(isClosedNoShow).length;
  const kept = rows.length - closed - noShows;
  const parts = [];
  if (kept) parts.push(countPhrase(kept, 'trip'));
  if (closed) parts.push(`${closed} cancelled`);
  if (noShows) parts.push(countPhrase(noShows, 'no-show'));
  return parts.join(' · ') || '0 trips';
}

function monthCountLabel(trips) {
  const rows = trips || [];
  const counted = rows.filter(countsTowardHostEarnings);
  if (!counted.length) {
    const closed = rows.filter((booking) => ['cancelled', 'declined'].includes(String(booking.status || '').toLowerCase())).length;
    return closed ? `${closed} cancelled` : '0 trips';
  }
  const noShows = counted.filter(isClosedNoShow).length;
  return `${earnedTotal(counted)} · ${earningsCount(counted.length - noShows, noShows)}`;
}

function RideChip({ label, selected, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.rideChip, { backgroundColor: selected ? colors.dark : colors.surface, borderColor: colors.separator }]}
    >
      <Text style={[styles.rideLabel, { color: selected ? colors.onDark : colors.text }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function CardWrap({ children }) {
  const colors = useThemeColors();
  return <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>{children}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  tabs: { flexDirection: 'row', gap: 24, borderBottomWidth: StyleSheet.hairlineWidth, marginHorizontal: -20, paddingHorizontal: 22 },
  tab: { paddingTop: 8, paddingBottom: 12 },
  tabLabel: { fontFamily: fonts.heavy, fontSize: 16 },
  tabLine: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, borderRadius: 2 },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  sectionTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  sectionCount: { fontFamily: fonts.bold, fontSize: 13 },
  card: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 8 },
  detail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderWidth: 1.5, borderRadius: 18, padding: 12, gap: 2 },
  statValue: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28 },
  statLabel: { fontFamily: fonts.semibold, fontSize: 12 },
  review: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14 },
  reviewStacked: { flexDirection: 'column', alignItems: 'stretch' },
  reviewCopy: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  reviewBtnWide: { alignSelf: 'stretch', alignItems: 'center' },
  reviewPhoto: { width: 56, height: 56, borderRadius: 14 },
  reviewTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  reviewBtn: { backgroundColor: palette.teal, borderRadius: radius.button, paddingVertical: 9, paddingHorizontal: 14 },
  reviewBtnLabel: { fontFamily: fonts.heavy, fontSize: 14, color: palette.white },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingLeft: 10, paddingRight: 14 },
  photo: { width: 64, height: 48, borderRadius: 14 },
  photoEmpty: { backgroundColor: palette.mint, alignItems: 'center', justifyContent: 'center' },
  lineTitle: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 20 },
  chip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.button, paddingVertical: 4, paddingHorizontal: 10, marginTop: 4 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 12 },
  starLine: { fontFamily: fonts.bold, fontSize: 13, marginTop: 4 },
  amount: { fontFamily: fonts.heavy, fontSize: 16, color: palette.deepTeal },
  initial: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  initialText: { fontFamily: fonts.heavy, fontSize: 17 },
  iconBubble: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' },
  dateBlock: { width: 44, alignItems: 'center' },
  dateMon: { fontFamily: fonts.heavy, fontSize: 11, letterSpacing: 0.6 },
  dateDay: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  earned: { backgroundColor: palette.nightRoad, borderRadius: 22, padding: 18, gap: 4 },
  earnedLabel: { fontFamily: fonts.bold, fontSize: 13, color: 'rgba(254,255,255,0.7)' },
  earnedRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 },
  earnedAmount: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, color: palette.white },
  earnedMeta: { fontFamily: fonts.bold, fontSize: 14, color: 'rgba(254,255,255,0.8)', marginBottom: 8 },
  payouts: { fontFamily: fonts.heavy, fontSize: 14, color: palette.teal, paddingVertical: 4 },
  showAll: { alignItems: 'center', paddingVertical: 4 },
  yourRides: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14 },
  thumbs: { flexDirection: 'row', alignItems: 'center' },
  thumb: { width: 34, height: 34, borderRadius: 14, backgroundColor: palette.mint },
  link: { fontFamily: fonts.heavy, fontSize: 15, paddingVertical: 6 },
  fold: { borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  foldTitle: { fontFamily: fonts.heavy, fontSize: 17 },
  foldAmount: { fontFamily: fonts.display, fontSize: 18, lineHeight: 22 },
  chevron: { fontSize: 22 },
  chips: { gap: 8, paddingVertical: 2 },
  rideChip: { height: 36, paddingHorizontal: 14, borderRadius: radius.button, borderWidth: 1, justifyContent: 'center', maxWidth: 180 },
  rideLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  empty: { gap: 18, marginTop: 8, alignItems: 'center' },
  road: { height: 210, borderRadius: 28, overflow: 'hidden', backgroundColor: palette.teal },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 29, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, textAlign: 'center', color: '#687175' },
  find: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 54, paddingHorizontal: 22, borderRadius: radius.button, backgroundColor: palette.teal },
  findLabel: { fontFamily: fonts.heavy, fontSize: 17, color: palette.white },
  emptyLine: { fontFamily: fonts.semibold, fontSize: 15, textAlign: 'center', marginTop: 12 },
});
