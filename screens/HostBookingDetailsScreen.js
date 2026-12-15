import { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import useTripBooking from '../components/trips/useTripBooking';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';
import { fonts, palette, shadow, useThemeColors } from '../constants/theme';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { openCrispChat } from '../services/crispChat';
import { getHostEarningsBreakdown, hostAfterTripDollars, hostAfterTripRows, hostNoShowEarnings } from '../utils/hostBookingEarnings';
import { earningPartRows, earningPartsServiceFee } from '../utils/hostEarningParts';
import { bookingServiceFeeRate, serviceFeeOfDailyRateDetail } from '../utils/serviceFeeRateLabel';
import { tripCharge } from '../utils/tripQuote';
import * as bookingsApi from '../services/bookingsApi';
import { payoutsAccountStatus } from '../services/payoutsApi';
import { openBookingChat } from '../utils/openBookingChat';
import { navigateToUserProfile } from '../utils/navigateRootStack';
import { rideTimeZone, tripWallDate } from '../utils/tripLocalDate';
import { HostLateCard } from '../components/trips/ReturnStateView';
import { returnState } from '../utils/returnState';
import { displayTitle, formatReplyLeft, isClosedNoShow, isPastTrip, modelName, openTripNote, personName, replyRemainingMs, returnWasDue, tripPhoto } from '../utils/tripsList';
import { backFromTrip } from '../utils/tripNavigation';
import ClosedTrip from '../components/trips/ClosedTrip';
import { formatAddressLine, samePlace } from '../utils/formatAddress';
import {
  canFinishHostCheckIn,
  hostCheckInDone,
  hostPhotosBlockedReason,
  hostReturnLocked,
  hostReturnPhotosSaved,
  hostSkippedCheckIn,
} from '../utils/hostTripPhotos';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const EXTRA = {
  fuel: { label: 'Prepaid fuel', detail: 'They can return it at any level', icon: 'flash-outline' },
  kms: { label: 'Unlimited kilometres', detail: 'No kilometre limit on this trip', icon: 'speedometer-outline' },
  clean: { label: 'Prepaid cleaning', detail: 'Returned ready for the next guest', icon: 'sparkles-outline' },
  delivery: { label: 'Delivery', detail: 'Brought to the guest', icon: 'car-outline' },
};

function cents(value) {
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n)) return '';
  return `$${Math.abs(n).toFixed(2)}`;
}

function when(booking, which) {
  const wall = tripWallDate(booking?.bookingDates, which, booking?.listingSnapshot);
  if (!wall) return '';
  const time = (which === 'end' ? booking.bookingDates?.endTime : booking.bookingDates?.startTime) || '';
  const date = new Date(Date.UTC(wall.y, wall.m - 1, wall.d));
  const day = DAYS[date.getUTCDay()];
  return `${day}, ${MONTHS[wall.m - 1]} ${wall.d}${time ? ` at ${time}` : ''}`;
}

function clockTitle(ms, booking) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '';
  const zone = rideTimeZone(booking?.bookingDates, booking?.listingSnapshot);
  const date = new Date(value);
  const day = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: zone,
  }).format(date);
  const time = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: zone,
  }).format(date);
  return `${day} at ${time}`;
}

function handoverMoment(booking, which) {
  const bookedTime = (which === 'end' ? booking?.bookingDates?.endTime : booking?.bookingDates?.startTime) || '';
  const ms = which === 'end'
    ? booking?.guestReturnReadings?.at || booking?.hostReturnReadings?.at || booking?.guestCheckedOutAt
    : booking?.guestCheckInReadings?.at || booking?.hostCheckInReadings?.at || booking?.tripStartedAt || booking?.checkInCompletedAt;
  const actual = clockTitle(ms, booking);
  if (!actual) return { title: when(booking, which), note: '' };
  return { title: actual, note: bookedTime ? `Booked for ${bookedTime}` : '' };
}

function weekSlice(booking, part) {
  const priced = tripCharge(booking);
  const bookedDays = Math.max(1, priced.days);
  const span = Number(part?.blockEnd) - Number(part?.blockStart);
  const days = span > 0 ? Math.max(1, Math.round(span / 86400000)) : Math.min(7, bookedDays);
  const daily = priced.sub / bookedDays;
  const earned = Number(part?.amountCents) / 100;
  const fee = Math.round((daily * days - earned) * 100) / 100;
  return { days, daily, fee, earned };
}

function weekProgress(booking, paidWeeks) {
  const schedule = booking?.hostPayoutSchedule;
  const bits = paidWeeks.map((part) => `Week ${part.week} paid ${cents(part.amountCents / 100)}`);
  if (schedule?.mode === 'long' && schedule.week && schedule.nextAmountCents != null) {
    const due = partDate(schedule.nextDueAt, booking);
    bits.push(`Week ${schedule.week} ${partMoney(schedule.nextAmountCents)}${due ? ` on ${due}` : ''}`);
  }
  return bits.join(' · ');
}

function range(booking) {
  const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  if (!start || !end) return '';
  if (start.y === end.y && start.m === end.m) return `${MONTHS[start.m - 1]} ${start.d} – ${end.d}`;
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

function wallNow(tz) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  const [y, m, d] = parts.split('-').map(Number);
  return { y, m, d };
}

function chipFor(booking) {
  if (booking?.status === 'pending_host') {
    const left = formatReplyLeft(replyRemainingMs(booking, Date.now()));
    return left ? `Request · reply in ${left}` : 'Request';
  }
  if (booking?.status === 'checkout_pending') return 'Returned';
  if (booking?.status === 'completed') return 'Completed';
  if (['confirmed', 'checkin_pending'].includes(booking?.status)) {
    const startMs = Number(booking?.bookingDates?.start);
    if (startMs && startMs < Date.now()) return 'Pickup passed';
  }
  if (canFinishHostCheckIn(booking)) return 'Check-in not finished';
  if (booking?.status === 'checkin_pending') return 'Check-in';
  if (['active', 'extended', 'extension_pending', 'extension_declined'].includes(booking?.status)) return 'In progress';
  const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  const today = wallNow(rideTimeZone(booking?.bookingDates, booking?.listingSnapshot));
  if (start && today.y === start.y && today.m === start.m && today.d === start.d) return 'Confirmed · today';
  const tomorrow = new Date(Date.UTC(today.y, today.m - 1, today.d + 1));
  if (
    start &&
    start.y === tomorrow.getUTCFullYear() &&
    start.m === tomorrow.getUTCMonth() + 1 &&
    start.d === tomorrow.getUTCDate()
  ) {
    return 'Confirmed · tomorrow';
  }
  return 'Confirmed';
}

const STARTED = ['active', 'extended', 'extension_pending', 'extension_declined', 'checkout_pending', 'completed'];

function tripStarted(status) {
  return STARTED.includes(status);
}

function paidOutLine(atMs, zone, payoutLabel) {
  const date = Number.isFinite(atMs) && atMs > 0
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: zone }).format(new Date(atMs))
    : '';
  const paid = date ? `Paid out ${date}` : 'Paid out';
  return payoutLabel ? `${paid} · ${payoutLabel}` : paid;
}

function partMoney(centsAmount) {
  const dollars = Number(centsAmount) / 100;
  if (!Number.isFinite(dollars)) return '';
  return Number.isInteger(dollars) ? `$${dollars}` : `$${dollars.toFixed(2)}`;
}

function partDate(ms, booking) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '';
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: rideTimeZone(booking?.bookingDates, booking?.listingSnapshot),
  }).format(new Date(value));
}

function sentDate(ms, booking) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return 'Sent';
  const zone = rideTimeZone(booking?.bookingDates, booking?.listingSnapshot);
  const formatted = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: zone,
  }).format(new Date(value));
  return `Sent ${formatted}`;
}

/** A trip closed early: the payout is sent once the guest returns the ride or the booked end passes. */
function heldUntilEndLine(releaseBy, booking) {
  const when = partDate(releaseBy, booking);
  return when
    ? `Scheduled for ${when}. Sent sooner if the guest returns the ride first.`
    : 'Scheduled for the return time. Sent sooner if the guest returns the ride first.';
}

function tripPayoutLine(booking) {
  const schedule = booking?.hostPayoutSchedule;
  if (schedule?.mode === 'sent') return sentDate(schedule.sentAt, booking);
  if (schedule?.mode === 'held') {
    const when = partDate(schedule.releaseBy, booking);
    return when
      ? `Held while we look at a breakdown report. Sent by ${when} at the latest.`
      : 'Held while we look at a breakdown report.';
  }
  if (schedule?.heldUntilEnd) return heldUntilEndLine(schedule.releaseBy, booking);
  if (schedule?.mode === 'pending') return 'Pending: finish payout setup';
  if (schedule?.mode === 'long' && schedule.nextDueAt) {
    return `Next part: ${partMoney(schedule.nextAmountCents)} on ${partDate(schedule.nextDueAt, booking)} · Week ${schedule.week} of ${schedule.weeks}`;
  }
  if (schedule?.mode === 'short' || schedule?.mode === 'long') return 'Sent when the trip ends';
  if (booking?.status !== 'completed') return 'Sent when the trip ends';
  const transferredAt = Number(booking?.hostTransferredAt);
  const transferred = Boolean(booking?.hostTransferId) || (Number.isFinite(transferredAt) && transferredAt > 0);
  if (!transferred) return 'Pending: finish payout setup';
  return sentDate(transferredAt, booking);
}

function chargePayoutLine(booking, payoutLabel) {
  const charges = booking?.afterTripCharges;
  if (!charges || charges.status === 'none' || charges.status === 'refunded') return '';
  const status = String(charges.payoutStatus || '');
  if (status === 'held') return heldUntilEndLine(booking?.bookingDates?.end, booking);
  const transferred = Boolean(charges.transferId) || status === 'paid';
  if (!transferred || status === 'pending' || status === 'support') return 'Pending: finish payout setup';
  return paidOutLine(
    Number(charges.chargedAt),
    rideTimeZone(booking?.bookingDates, booking?.listingSnapshot),
    payoutLabel,
  );
}

export default function HostBookingDetailsScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview, part } = route.params || {};
  const loaded = useTripBooking(bookingId);
  const [closedOverride, setClosedOverride] = useState(null);
  const [latest, setLatest] = useState(null);
  const [opening, setOpening] = useState('');
  const [markingNoShow, setMarkingNoShow] = useState(false);
  const booking = closedOverride || (preview ? previewBooking(loaded) : (latest?.id === loaded?.id ? latest : null) || loaded);

  // Coming back from the camera or the inspection reuses this screen, so reload the trip on focus.
  useEffect(() => {
    if (preview || !bookingId) return undefined;
    let live = true;
    const unsubscribe = navigation.addListener('focus', () => {
      bookingsApi.getBooking(bookingId).then((row) => {
        if (live && row?.id) setLatest(row);
      }).catch(() => {});
    });
    return () => {
      live = false;
      unsubscribe();
    };
  }, [navigation, bookingId, preview]);

  const { acceptGuestBooking, declineGuestBooking, respondExtension, refreshBookingsFromApi } = useGuestBookings();
  const guest = personName(booking, 'guest');
  const ride = modelName(booking) || displayTitle(booking);
  const tripNo = `RYR-${String(booking?.id || '4893').replace(/-/g, '').slice(0, 4).toUpperCase()}`;
  const extras = Array.isArray(booking?.extras) ? booking.extras : [];
  const earnings = useMemo(() => (booking ? getHostEarningsBreakdown(booking) : { serviceFee: 0, net: 0 }), [booking]);
  const chargeRows = booking ? hostAfterTripRows(booking) : [];
  const youEarn = earnings.net + (booking ? hostAfterTripDollars(booking) : 0);
  const overdue = booking ? returnWasDue(booking) : false;
  // The late count updates every minute (design/redesign/09-return-states).
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const lateState = booking && booking.status !== 'checkout_pending' ? returnState(booking, clock) : null;
  const retLate = lateState?.kind === 'late' ? lateState : null;
  const [payoutLabel, setPayoutLabel] = useState('');
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (preview || booking?.status !== 'completed') return undefined;
    let live = true;
    payoutsAccountStatus()
      .then((status) => { if (live && status?.payoutLabel) setPayoutLabel(status.payoutLabel); })
      .catch(() => {});
    return () => { live = false; };
  }, [preview, booking?.status, booking?.id]);
  const priced = tripCharge(booking);
  const days = priced.days;
  const rate = priced.rate;
  const tripAmount = priced.base;
  const partRows = earningPartRows(booking, priced.discountKind);
  const paidWeeks = (Array.isArray(booking?.hostPayoutParts) ? booking.hostPayoutParts : [])
    .filter((part) => part?.transferId && part.kind === 'week');
  const extensionClash = booking?.extension?.conflict === true;

  if (!booking) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={[styles.headerBar, { paddingTop: insets.top, backgroundColor: colors.surface, borderBottomColor: colors.separator }]}>
          <Pressable accessibilityLabel="Back" onPress={() => backFromTrip(navigation)} style={styles.headerBack}>
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </Pressable>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Trip</Text>
          <View style={styles.headerBack} />
        </View>
        <Text style={[styles.meta, { color: colors.textSecondary, padding: 20 }]}>Loading this booking</Text>
      </View>
    );
  }

  if (['cancelled', 'declined'].includes(String(booking.status || '').toLowerCase()) || isClosedNoShow(booking)) {
    return <ClosedTrip booking={booking} navigation={navigation} viewer="host" />;
  }

  const pending = booking.status === 'pending_host';
  const extension = booking.status === 'extension_pending';
  const startMs = Number(booking.bookingDates?.start);
  const waitingOnGuest = ['confirmed', 'checkin_pending'].includes(booking.status) && !tripStarted(booking.status);
  const pickupPassed = waitingOnGuest && Number.isFinite(startMs) && startMs < Date.now();
  const endMs = Number(booking.bookingDates?.end);
  const beforeEnd = Number.isFinite(endMs) ? Date.now() < endMs : !overdue;
  const noShowReady = pickupPassed && Date.now() >= startMs + 60 * 60 * 1000;
  const canStartCheckIn = waitingOnGuest && beforeEnd && !hostCheckInDone(booking);
  const pickupClock = booking.bookingDates?.startTime || 'the pickup time';
  const noShowPay = hostNoShowEarnings(booking).payout;
  const openCamera = async (flow) => {
    if (opening) return;
    if (preview) {
      navigation.navigate('PhotoShootScreen', { bookingId: booking.id, flow });
      return;
    }
    setOpening(flow);
    try {
      const fresh = await bookingsApi.getBooking(booking.id);
      if (fresh?.id) setLatest(fresh);
      const blocked = hostPhotosBlockedReason(fresh || booking, flow);
      if (blocked) {
        Alert.alert(flow === 'hostCheckout' ? 'Return photos' : 'Check-in', blocked);
        refreshBookingsFromApi().catch(() => {});
        return;
      }
      navigation.navigate('PhotoShootScreen', { bookingId: booking.id, flow });
    } catch (err) {
      Alert.alert('Could not open the camera', err?.message || 'Check your connection and try again.');
    } finally {
      setOpening('');
    }
  };
  const returnPhotosDone = hostReturnPhotosSaved(booking) || hostReturnLocked(booking);
  const skippedCheckIn = hostSkippedCheckIn(booking);
  const markNoShow = () => {
    Alert.alert(
      'Mark as a no-show?',
      `${guest} pays one day and you're paid ${cents(noShowPay)}.`,
      [
        { text: 'Not now', style: 'cancel' },
        {
          text: "Guest didn't show up",
          style: 'destructive',
          onPress: async () => {
            if (markingNoShow) return;
            setMarkingNoShow(true);
            try {
              const row = await bookingsApi.markGuestNoShow(booking.id);
              if (row?.id) setClosedOverride(row);
              refreshBookingsFromApi().catch(() => {});
            } catch (err) {
              setMarkingNoShow(false);
              Alert.alert('Could not mark a no-show', err?.message || 'Try again.');
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.headerBar, { paddingTop: insets.top, backgroundColor: colors.surface, borderBottomColor: colors.separator }]}>
        <Pressable accessibilityLabel="Back" onPress={() => backFromTrip(navigation)} style={styles.headerBack}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>{ride}</Text>
        <View style={styles.headerBack} />
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 28 }}
        contentOffset={{ x: 0, y: part === 'middle' ? 700 : 0 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          {tripPhoto(booking) ? (
            <Image source={{ uri: tripPhoto(booking) }} style={styles.heroImage} />
          ) : (
            <View style={[styles.heroImage, styles.placeholder, { backgroundColor: colors.fill }]}>
              <Ionicons name="car-sport" size={64} color={palette.teal} />
            </View>
          )}
        </View>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.chip, { backgroundColor: overdue ? palette.yellow : palette.mint }]}>
            <Text style={[styles.chipLabel, { color: overdue ? palette.nightRoad : palette.deepTeal }]}>{overdue ? openTripNote(booking) : chipFor(booking)}</Text>
          </View>
          <Text style={[styles.title, { color: colors.text }]}>{`${guest}’s trip`}</Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>{`${ride} · ${range(booking)} · Trip #${tripNo}`}</Text>

          {retLate ? (
            <HostLateCard
              guest={guest}
              ride={ride}
              state={retLate}
              onMessage={() => openBookingChat(navigation, booking.id)}
              onSupport={() => openCrispChat({ topic: 'trip', note: `Trip ${tripNo} · ${guest} has not returned the ride` })}
            />
          ) : null}

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <View style={styles.person}>
              <View style={[styles.avatar, { backgroundColor: palette.teal }]}>
                <Text style={styles.avatarLetter}>{guest.slice(0, 1)}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.name, { color: colors.text }]}>{guest}</Text>
                {booking.guestLicenseVerified || preview ? (
                  <Text style={[styles.verified, { color: palette.deepTeal }]}>Licence verified</Text>
                ) : null}
              </View>
            </View>
            {booking.introMessage ? (
              <View style={[styles.note, { backgroundColor: colors.fill }]}>
                <Text style={[styles.noteText, { color: colors.text }]}>{`“${booking.introMessage}”`}</Text>
              </View>
            ) : null}
            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <Button label="Message" variant="secondary" icon={<Ionicons name="chatbubble-outline" size={16} color={colors.text} />} onPress={() => openBookingChat(navigation, booking.id)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="View profile" variant="secondary" onPress={() => navigateToUserProfile(navigation, {
                  profileUser: { userId: booking.guestUserId, displayName: booking.guestName, photoUri: booking.guestPhotoUri },
                })} />
              </View>
            </View>
          </View>

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.section, { color: colors.text }]}>Handover</Text>
            <Row icon="key-outline" kicker="Pickup" title={handoverMoment(booking, 'start').title} note={handoverMoment(booking, 'start').note} detail={formatAddressLine(booking.pickupAddress) || 'At your pickup spot'} />
            <Row icon="location-outline" kicker="Return" title={handoverMoment(booking, 'end').title} note={handoverMoment(booking, 'end').note} detail={!booking.dropoffAddress || samePlace(booking.dropoffAddress, booking.pickupAddress) ? 'Same spot' : (formatAddressLine(booking.dropoffAddress) || 'Same spot')} />
            {skippedCheckIn ? (
              <View style={[styles.note, { backgroundColor: colors.fill }]}>
                <Text style={[styles.noteText, { color: colors.text }]}>{`You didn’t do check-in — ${guest}’s photos are the record.`}</Text>
              </View>
            ) : tripStarted(booking.status) || isPastTrip(booking) || overdue ? null : pickupPassed ? (
              <View style={[styles.note, { backgroundColor: colors.fill }]}>
                <Text style={[styles.noteText, { color: colors.text }]}>
                  {noShowReady
                    ? `${guest} has not checked in.`
                    : `Waiting for ${guest} · pickup was at ${pickupClock}`}
                </Text>
              </View>
            ) : (
              <View style={[styles.note, { backgroundColor: colors.fill }]}>
                <Text style={[styles.noteText, { color: colors.text }]}>{`On the day, you and ${guest} do check-in together: photos, agreement, keys. It takes about 5 minutes.`}</Text>
              </View>
            )}
          </View>

          {extras.length ? (
            <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
              <Text style={[styles.section, { color: colors.text }]}>{`Extras ${guest} added`}</Text>
              {extras.map((extra) => {
                const known = EXTRA[extra.key] || { label: extra.label || extra.name || 'Extra', detail: '', icon: 'checkmark-circle-outline' };
                return <Row key={extra.key || known.label} icon={known.icon} title={known.label} detail={known.detail} />;
              })}
            </View>
          ) : null}

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.section, { color: colors.text }]}>Your earnings</Text>
            {partRows ? (
              partRows.map((row, index) => <Money key={`part-${index}`} label={row.label} detail={row.detail} amount={row.amount} />)
            ) : (
              <>
                <Money label={`$${Number(rate).toFixed(0)} × ${days} day${days === 1 ? '' : 's'}`} amount={cents(tripAmount)} />
                {priced.savings > 0 ? <Money label={`${priced.discountKind} discount`} amount={`−${cents(priced.savings)}`} /> : null}
              </>
            )}
            <Money label="Service fee" detail={serviceFeeOfDailyRateDetail(bookingServiceFeeRate(booking))} amount={`−${cents(earningPartsServiceFee(booking) ?? earnings.serviceFee)}`} />
            {extras.map((extra) => (
              <Money key={`earn-${extra.key || extra.label}`} label={EXTRA[extra.key]?.label || extra.label || 'Extra'} detail="Extras are paid to you in full" amount={cents(extra.amount)} />
            ))}
            <Text style={[styles.kicker, { color: colors.textSecondary }]}>{tripPayoutLine(booking)}</Text>
            {chargeRows.length ? (
              <>
                <Text style={[styles.section, { color: colors.text }]}>After-trip charges</Text>
                {chargeRows.map((row) => (
                  <Money key={`${row.label}-${row.amount}`} label={row.label} amount={cents(row.amount)} />
                ))}
                {chargePayoutLine(booking, payoutLabel) ? (
                  <Text style={[styles.kicker, { color: colors.textSecondary }]}>{chargePayoutLine(booking, payoutLabel)}</Text>
                ) : null}
              </>
            ) : null}
            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
            <Money label="You earn" amount={cents(youEarn)} strong />
            {weekProgress(booking, paidWeeks) ? (
              <Text style={[styles.kicker, { color: colors.textSecondary }]}>{weekProgress(booking, paidWeeks)}</Text>
            ) : null}
            <Text style={styles.link} onPress={() => {
              const part = paidWeeks[0];
              const slice = part ? weekSlice(booking, part) : null;
              const label = part ? `Week ${part.week} of ${part.weeks || part.week}` : 'This trip';
              navigation.navigate('PayoutDetailScreen', {
                tripPayout: {
                  id: part ? `week-${booking.id}-${part.week}` : String(booking.id || ''),
                  amount: slice ? slice.earned : youEarn,
                  label,
                  status: 'balance',
                  guest,
                  endedAt: part?.blockEnd || booking.bookingDates?.end,
                  sentAt: part?.sentAt || booking.hostTransferredAt,
                  trip: {
                    id: part ? `week-${booking.id}-${part.week}` : String(booking.id || 'trip'),
                    title: ride,
                    guest,
                    partLabel: label,
                    start: part?.blockStart || booking.bookingDates?.start,
                    end: part?.blockEnd || booking.bookingDates?.end,
                    days: slice ? slice.days : priced.days,
                    daily: slice ? slice.daily : priced.sub / Math.max(1, priced.days),
                    fee: slice ? slice.fee : earnings.serviceFee,
                    earned: slice ? slice.earned : youEarn,
                    breakdown: true,
                  },
                },
              });
            }}>Payout details</Text>
          </View>

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Link icon="calendar-outline" title="Ride calendar" detail={`${range(booking)} blocked for this trip`} onPress={() => navigation.navigate('CalendarScreen', { listingId: booking.listingId })} />
            <Link icon="document-text-outline" title="Rental agreement" detail={tripStarted(booking.status) && ((booking.hostCheckInPhotos || []).length || booking.hostCheckedInAt) ? 'Signed at check-in' : 'Signed when the guest checks in'} onPress={() => navigation.navigate('CompletedRentalAgreementScreen', { bookingId: booking.id })} />
            <Link icon="help-circle-outline" title="Get help" detail="Questions about this booking" onPress={() => openCrispChat({ topic: 'trip', note: `Trip ${tripNo} · Get help` })} />
            <Link icon="alert-circle-outline" title="Report an issue" detail="Damage, fuel, cleaning or a late return" onPress={() => navigation.navigate('HostReportIssueScreen', { bookingId: booking.id })} />
          </View>

          {booking.status === 'checkout_pending' && returnPhotosDone ? (
            <Button label="Inspect the return" onPress={() => navigation.navigate('HostReturnInspectionScreen', { bookingId: booking.id })} />
          ) : null}
          {booking.status === 'checkout_pending' && !returnPhotosDone ? (
            <>
              <Button label="Take return photos" loading={opening === 'hostCheckout'} onPress={() => openCamera('hostCheckout')} />
              <Button label="Skip photos and inspect" variant="secondary" onPress={() => navigation.navigate('HostReturnInspectionScreen', { bookingId: booking.id })} />
            </>
          ) : null}
          {canStartCheckIn ? (
            <Button label="Start check-in" loading={opening === 'hostCheckIn'} onPress={() => openCamera('hostCheckIn')} />
          ) : null}
          {noShowReady ? (
            <Button
              label={markingNoShow ? 'Marking…' : "Guest didn't show up"}
              variant="secondary"
              onPress={markNoShow}
            />
          ) : null}
          {!overdue && canFinishHostCheckIn(booking) ? (
            <Button label="Finish check-in" loading={opening === 'hostCheckIn'} onPress={() => openCamera('hostCheckIn')} />
          ) : null}
          {pending ? <Button label="Accept" onPress={async () => { await acceptGuestBooking(booking.id); backFromTrip(navigation); }} /> : null}
          {pending ? <Button label="Decline" variant="danger" onPress={() => Alert.alert('Decline request', 'Turn down this booking request?', [
            { text: 'Keep', style: 'cancel' },
            { text: 'Decline', style: 'destructive', onPress: async () => { await declineGuestBooking(booking.id); backFromTrip(navigation); } },
          ])} /> : null}
          {extension && extensionClash ? (
            <Text style={[styles.meta, { color: palette.error }]}>You can't approve — this extension overlaps another trip.</Text>
          ) : null}
          {extension && booking.extension?.pricing?.lateExtensionApplies === true ? (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {`Requested after the return time. It includes a ${POLICY_COPY.lateExtensionFeeLabel} late extension fee that goes to you.`}
            </Text>
          ) : null}
          {extension ? <Button label="Approve extension" disabled={extensionClash} onPress={async () => { await respondExtension(booking.id, true); backFromTrip(navigation); }} /> : null}
          {extension ? <Button label="Decline extension" variant="danger" onPress={() => Alert.alert('Decline extension', 'Turn down this trip extension?', [
            { text: 'Keep', style: 'cancel' },
            { text: 'Decline', style: 'destructive', onPress: async () => { await respondExtension(booking.id, false); backFromTrip(navigation); } },
          ])} /> : null}
          {overdue ? (
            <>
            <Button label={closing ? 'Closing…' : retLate ? 'Close trip' : 'Close this trip'} onPress={async () => {
              if (closing) return;
              setClosing(true);
              try {
                await bookingsApi.submitAfterTripCharges(booking.id, []);
                navigation.replace('HostTripClosedScreen', { bookingId: booking.id, noCharges: true, hostCents: 0, items: [] });
              } catch (err) {
                setClosing(false);
                Alert.alert('Could not close this trip', err?.message || 'Try again.');
              }
            }} />
            {retLate ? null : <Text style={[styles.meta, { color: colors.textSecondary }]}>Closing with no charges means the guest isn’t charged for the late return.</Text>}
            </>
          ) : null}
          {(() => {
            const hostBlocked =
              tripStarted(booking.status) || Boolean(booking.hostTransferId);
            if (pending || overdue || pickupPassed) return null;
            if (hostBlocked) {
              return (
                <Pressable
                  onPress={() =>
                    navigation.navigate('MessageUsScreen', {
                      bookingId: booking.id,
                      booking,
                      prefilledTopic: 'A trip',
                      prefilledMessage: `Need to end this trip early (${displayTitle(booking)}).`,
                    })
                  }
                >
                  <Text style={[styles.cancel, { color: colors.textSecondary }]}>
                    Need to end this trip early? Message us
                  </Text>
                </Pressable>
              );
            }
            return (
              <Pressable onPress={() => navigation.navigate('CancelTripScreen', { bookingId: booking.id })}>
                <Text style={[styles.cancel, { color: colors.error }]}>Cancel this booking</Text>
              </Pressable>
            );
          })()}
        </View>
      </ScrollView>
    </View>
  );
}

function previewBooking(loaded) {
  return {
    ...(loaded || {}),
    id: loaded?.id || '4893',
    guestName: 'Amara',
    guestLicenseVerified: true,
    introMessage: 'Hi! Driving to Gimli for the weekend with my sister. I’ll take good care of it.',
    status: 'confirmed',
    pickupAddress: 'At your pickup spot',
    dropoffAddress: 'At your pickup spot',
    extras: [
      { key: 'fuel', amount: 80 },
      { key: 'kms', amount: 150 },
    ],
    pricing: { tripDays: 2, pricePerDay: 58, discountedTripSubtotal: 116, serviceFee: 29, serviceFeeRate: 0.25, hostReceiveTotal: 317 },
    bookingDates: loaded?.bookingDates || { startTime: '10:00 AM', endTime: '10:00 AM' },
    listingSnapshot: { ...(loaded?.listingSnapshot || {}), title: '2017 Ford Escape' },
  };
}

function Row({ icon, kicker, title, detail, note }) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.fill }]}>
        <Ionicons name={icon} size={18} color={palette.deepTeal} />
      </View>
      <View style={{ flex: 1 }}>
        {kicker ? <Text style={[styles.kicker, { color: colors.textSecondary }]}>{kicker}</Text> : null}
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        {note ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{note}</Text> : null}
        {detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function Money({ label, detail, amount, strong }) {
  const colors = useThemeColors();
  const color = strong ? palette.deepTeal : colors.text;
  return (
    <View style={styles.money}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.detail, { color: strong ? palette.deepTeal : colors.textSecondary, fontFamily: strong ? fonts.heavy : fonts.semibold }]}>{label}</Text>
        {detail ? <Text style={[styles.kicker, { color: colors.textSecondary }]}>{detail}</Text> : null}
      </View>
      <Text style={[styles.rowTitle, { color }]}>{amount}</Text>
    </View>
  );
}

function Link({ icon, title, detail, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.fill }]}>
        <Ionicons name={icon} size={18} color={palette.deepTeal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerBack: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.heavy, fontSize: 16 },
  hero: { height: 250 },
  heroImage: { width: '100%', height: '100%' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  sheet: { marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 20, gap: 16 },
  chip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 12 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  meta: { fontFamily: fonts.semibold, fontSize: 15, marginTop: -8 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  person: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  avatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontFamily: fonts.heavy, fontSize: 20, color: palette.white },
  name: { fontFamily: fonts.heavy, fontSize: 18 },
  verified: { fontFamily: fonts.bold, fontSize: 13 },
  note: { borderRadius: 16, padding: 12 },
  noteText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: 8 },
  section: { fontFamily: fonts.heavy, fontSize: 17 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kicker: { fontFamily: fonts.bold, fontSize: 12 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  detail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  money: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  hairline: { height: 1 },
  link: { fontFamily: fonts.heavy, fontSize: 14, color: palette.teal },
  cancel: { fontFamily: fonts.heavy, fontSize: 15, textAlign: 'center', paddingVertical: 8 },
});
