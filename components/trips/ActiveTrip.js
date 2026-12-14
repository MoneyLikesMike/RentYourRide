import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RoadScene from '../RoadScene';
import BottomActions from '../ui/BottomActions';
import Button from '../ui/Button';
import { POLICY_COPY } from '../../constants/rentalPolicy.generated';
import { fonts, palette, shadow, useThemeColors } from '../../constants/theme';
import { GuestReturnView } from './ReturnStateView';
import { returnState } from '../../utils/returnState';
import { openCrispChat } from '../../services/crispChat';
import { openBookingChat } from '../../utils/openBookingChat';
import { extraName } from '../../utils/extraName';
import { displayTitle, formatMoney, personName, tripEndMs, tripPhoto } from '../../utils/tripsList';
import { guestTripLines } from '../../utils/tripQuote';
import { backFromTrip } from '../../utils/tripNavigation';
import { formatAddressLine } from '../../utils/formatAddress';
import { formatReturnClock, rideTimeZone, tripWallDate } from '../../utils/tripLocalDate';
import { formatZoneWhen } from '../../utils/guestPickupTimes';
const ACTIVE = new Set(['active', 'extended', 'extension_pending', 'extension_declined', 'checkout_pending']);
const HEADER = 400;

export function isTripInProgress(status) {
  return ACTIVE.has(status);
}

/** Active trip. Layout follows screens/06-trip-in-progress.html. */
export default function ActiveTrip({ booking, navigation, part }) {
  const colors = useThemeColors();
  const night = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [now, setNow] = useState(Date.now());
  const [pulse] = useState(() => new Animated.Value(1));
  const scroller = useRef(null);

  useEffect(() => {
    const y = part === 'middle' ? 420 : part === 'bottom' ? 980 : 0;
    const timer = setTimeout(() => scroller.current?.scrollTo({ y, animated: false }), 350);
    return () => clearTimeout(timer);
  }, [part]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let loop;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!live || reduce) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.35, duration: 900, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      live = false;
      loop?.stop();
    };
  }, [pulse]);

  const title = displayTitle(booking);
  const host = personName(booking, 'host');
  const pickup = formatAddressLine(booking.pickupAddress || booking.listingSnapshot?.pickupAddress);
  const dropoff = formatAddressLine(booking.dropoffAddress) || pickup;
  const sameSpot = !booking.dropoffAddress || booking.dropoffAddress === pickup;
  const readings = booking.guestCheckInReadings || booking.hostCheckInReadings || {};
  const photos = booking.guestCheckInPhotos || booking.conditionPhotosPre || [];
  const photoCount = Array.isArray(photos) && photos.length
    ? photos.length
    : Number(readings.photoCount) || 0;
  const card = booking.selectedPaymentMethod || {};
  const last4 = card.last4 || card.card?.last4;
  const brand = capitalize(card.brand || card.card?.brand || 'card');
  const paid = Number(booking.pricing?.grandTotal);
  const dailyKm = kmCount(booking.listingSnapshot?.dailyKm || booking.pricing?.dailyKm);
  const days = Math.max(1, Math.round(Number(booking.pricing?.tripDays) || 1));
  const checkingOut = booking.status === 'checkout_pending';
  const extension = booking.status === 'extension_pending' ? booking.extension : null;
  const extensionHold = Number(extension?.pricing?.grandTotal);
  const included = includedLine(booking, dailyKm, days);
  const rate = Number(booking.listingSnapshot?.kmOverageFee ?? booking.pricing?.kmOverageFee ?? 0.25);
  const tripNo = `RYR-${String(booking.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`;
  const endMs = tripEndMs(booking);
  const overdue = endMs && now > endMs;
  const cover = tripPhoto(booking);
  const zone = rideTimeZone(booking.bookingDates, booking.listingSnapshot);
  const extensionWhen = extension?.newEndMs ? formatZoneWhen(Number(extension.newEndMs), zone) : null;
  const picked = momentLabel(readings.at || booking.tripStartedAt || booking.checkInCompletedAt, zone, 'at')
    || scheduledAt(booking.bookingDates, booking.listingSnapshot, 'start');
  const returned = scheduledAt(booking.bookingDates, booking.listingSnapshot, 'end')
    || momentLabel(endMs, zone, 'at');
  const photoWhen = momentLabel(readings.at || booking.tripStartedAt || booking.checkInCompletedAt, zone, 'comma');
  const odo = Number(readings.odometerKm);
  const extras = Array.isArray(booking.extras) ? booking.extras : [];

  const endTrip = () => {
    const photos = Array.isArray(booking.guestReturnPhotos) ? booking.guestReturnPhotos.length : 0;
    const end = booking.guestReturnReadings || {};
    if (photos >= 8 && Number.isFinite(Number(end.odometerKm)) && end.fuel) {
      navigation.navigate('GuestCheckoutScreen', { bookingId: booking.id });
      return;
    }
    navigation.navigate('PhotoShootScreen', { bookingId: booking.id, flow: 'guestCheckout' });
  };

  const directions = () => {
    if (!dropoff) return;
    Linking.openURL(`http://maps.apple.com/?daddr=${encodeURIComponent(dropoff)}`).catch(() => {});
  };

  // From the first reminder on, new-terms trips show the return card / late options (design/redesign/09-return-states).
  const retState = checkingOut ? null : returnState(booking, now);
  if (retState) {
    return (
      <GuestReturnView
        state={retState}
        photo={cover}
        title={title}
        meta={`Hosted by ${host} · ${tripNo}`}
        host={host}
        returnSpot={sameSpot ? 'Same spot as pickup · Directions' : dropoff || 'Directions'}
        onBack={() => backFromTrip(navigation)}
        onDirections={directions}
        onMessage={() => openBookingChat(navigation, booking.id)}
        onExtend={() => navigation.navigate('ExtendTripScreen', { bookingId: booking.id })}
        onEnd={endTrip}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scroller}
        contentContainerStyle={{ paddingBottom: insets.bottom + 150 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.scene} pointerEvents="none">
            <RoadScene
              width={width}
              height={HEADER}
              top={0.575}
              carSize={56}
              sunX={0.88}
              sunY={0.7}
              night={night}
              speed={0.6}
            />
          </View>
          <Pressable
            accessibilityLabel="Back"
            onPress={() => backFromTrip(navigation)}
            style={[styles.back, { top: insets.top + 8 }]}
          >
            <Ionicons name="chevron-back" size={22} color={palette.white} />
          </Pressable>
          <View style={[styles.headerCopy, { top: insets.top + 54 }]}>
            <View style={styles.kickerRow}>
              <View style={styles.pulseWrap}>
                <Animated.View style={[styles.pulse, { opacity: pulse, transform: [{ scale: pulse }] }]} />
                <View style={styles.pulseDot} />
              </View>
              <Text style={styles.kicker}>{checkingOut ? 'FINISH CHECKOUT' : 'TRIP IN PROGRESS'}</Text>
            </View>
            <Text style={styles.left}>{checkingOut ? 'Finish checkout' : overdue ? 'Return was due' : timeLeft(booking, now)}</Text>
            <Text style={styles.leftDetail}>
              {checkingOut
                ? (overdue ? `Late fees apply after the ${POLICY_COPY.graceMinutes}-minute grace period. Finish checkout with your host.` : 'Pick up where you left off')
                : overdue
                  ? `Return the ride or tap Extend. Late fees apply after the ${POLICY_COPY.graceMinutes}-minute grace period.`
                  : `left · return ${formatReturnClock(booking.bookingDates, booking.listingSnapshot)}`}
            </Text>
          </View>
        </View>

        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={styles.rideRow}>
            {cover ? (
              <Image source={{ uri: cover }} style={styles.photo} />
            ) : (
              <View style={[styles.photo, styles.photoEmpty, { backgroundColor: colors.fill }]}>
                <Ionicons name="car-sport-outline" size={26} color={palette.teal} />
              </View>
            )}
            <View style={styles.rideCopy}>
              <Text style={[styles.ride, { color: colors.text }]}>{title}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{host} · Trip #{tripNo}</Text>
            </View>
          </View>

          <View style={styles.actions}>
            <Quick icon="chatbubble-outline" label="Message" onPress={() => openBookingChat(navigation, booking.id)} />
            <Quick icon="map-outline" label="Directions" onPress={directions} />
            {checkingOut ? null : (
              <Quick icon="time-outline" label="Extend" onPress={() => navigation.navigate('ExtendTripScreen', { bookingId: booking.id })} />
            )}
            <Quick icon="help-circle-outline" label="Get help" onPress={() => openCrispChat({ topic: 'trip', note: `Trip ${tripNo} · Get help` })} />
          </View>

          {extension ? (
            <Card title="Extension requested">
              <Text style={[styles.meta, { color: colors.text }]}>
                {extensionWhen
                  ? `Extension to ${extensionWhen.weekday} ${extensionWhen.monthShort} ${extensionWhen.day} requested · waiting for ${host}`
                  : `Extension requested · waiting for ${host}`}
                {Number.isFinite(extensionHold) && extensionHold > 0 ? ` · $${extensionHold.toFixed(2)} held` : ''}
              </Text>
            </Card>
          ) : null}

          <Card title="Your trip">
            <IconRow icon="key-outline" label="Picked up" value={picked || 'At pickup'} detail={pickup} />
            <IconRow
              icon="location-outline"
              label="Return by"
              value={returned || formatReturnClock(booking.bookingDates, booking.listingSnapshot)}
              detail={[dropoff ? `${dropoff}${sameSpot ? ' · same spot' : ''}` : '', POLICY_COPY.graceNote].filter(Boolean).join('\n')}
            />
            <Pressable onPress={directions} style={[styles.directions, { backgroundColor: colors.fill }]}>
              <Ionicons name="paper-plane" size={18} color={palette.deepTeal} />
              <Text style={[styles.directionsLabel, { color: colors.text }]}>Directions to the return spot</Text>
            </Pressable>
          </Card>

          <Card title="Kilometres">
            <View style={styles.kmRow}>
              <Ionicons name="speedometer-outline" size={22} color={palette.teal} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.kmValue, { color: colors.text }]}>{included}</Text>
                {dailyKm > 0 ? (
                  <Text style={[styles.kmRate, { color: colors.textSecondary }]}>
                    {dailyKm} km a day · then {formatMoney(rate)} for each extra km
                  </Text>
                ) : null}
              </View>
            </View>
            {Number.isFinite(odo) && odo > 0 ? (
              <View style={styles.odo}>
                <Text style={[styles.odoLabel, { color: colors.textSecondary }]}>Odometer at check-in</Text>
                <Text style={[styles.odoValue, { color: colors.text }]}>{odo.toLocaleString('en-US')} km</Text>
              </View>
            ) : null}
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Your return photos record the final reading. Extra kilometres are charged after the trip.
            </Text>
          </Card>

          {extras.length ? (
            <Card title="Extras">
              {extras.map((extra) => (
                <View key={extra.key || extra.name} style={styles.extra}>
                  <Ionicons
                    name={String(extra.key || extra.name || '').toLowerCase().includes('fuel') ? 'flash-outline' : 'sparkles-outline'}
                    size={22}
                    color={palette.teal}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.docTitle, { color: colors.text }]}>{extraLabel(extra)}</Text>
                    <Text style={[styles.docDetail, { color: colors.textSecondary }]}>{extraHint(extra)}</Text>
                  </View>
                </View>
              ))}
            </Card>
          ) : null}

          <Card title="Receipt">
            {guestTripLines(booking).lines.map((line) => (
              <View key={line.label} style={styles.money}>
                <Text style={[styles.docTitle, { color: colors.text, flex: 1 }]}>{line.label}</Text>
                <Text style={[styles.docTitle, { color: colors.text }]}>{line.amount}</Text>
              </View>
            ))}
          </Card>

          <Card title="Documents">
            <Doc
              icon="camera-outline"
              label="Check-in photos"
              detail={photoCount
                ? `${photoCount} photo${photoCount === 1 ? '' : 's'}${photoWhen ? ` · ${photoWhen}` : ''}`
                : 'Saved at pickup'}
              onPress={() => navigation.navigate('GuestConditionPhotoReviewScreen', { bookingId: booking.id, flow: 'guestCheckIn' })}
            />
            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
            <Doc
              icon="document-text-outline"
              label="Rental agreement"
              detail={`Signed by you and ${host}`}
              onPress={() => navigation.navigate('CompletedRentalAgreementScreen', { bookingId: booking.id })}
            />
            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
            <Doc
              icon="receipt-outline"
              label="Receipt"
              detail={`${Number.isFinite(paid) ? formatMoney(paid) : 'Paid'} paid · ${brand}${last4 ? ` ending ${last4}` : ''}`}
              onPress={() => navigation.navigate('GuestBookingDetailsScreen', { bookingId: booking.id, receipt: true })}
            />
          </Card>

          <Text style={[styles.ended, { color: colors.textSecondary }]}>
            Bringing it back early?{' '}
            <Text onPress={() => openBookingChat(navigation, booking.id)}>
              Message your host.
            </Text>
            {' '}Early returns aren&apos;t refunded.
          </Text>
        </View>
      </ScrollView>

      <BottomActions>
        <Button label={checkingOut ? 'Finish checkout' : 'End trip'} variant="dark" onPress={endTrip} />
        <Text style={[styles.ended, { color: colors.textSecondary }]}>
          You'll take return photos, just like check-in.
        </Text>
      </BottomActions>
    </View>
  );
}

function kmCount(value) {
  const n = Number(String(value ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function includedLine(booking, dailyKm, days) {
  // The ride's allowance times today's trip days; the saved label is the booking-time figure and goes stale.
  const label = booking.pricing?.kmIncludedLabel;
  if (/unlimited/i.test(String(label || ''))) return 'Unlimited kilometres';
  if (dailyKm > 0) return `${(dailyKm * days).toLocaleString('en-CA')} km included`;
  if (label) return /included/i.test(label) ? label : `${label} included`;
  return 'Unlimited kilometres';
}

function timeLeft(booking, now) {
  const ms = Math.max(0, tripEndMs(booking) - now);
  const hours = Math.floor(ms / 3600000);
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (days > 0) return `${days} day${days === 1 ? '' : 's'} ${rest} hr`;
  const mins = Math.floor((ms % 3600000) / 60000);
  if (hours > 0) return `${hours} hr ${mins} min`;
  return `${Math.max(1, mins)} min`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function scheduledAt(bookingDates, listing, which) {
  const wall = tripWallDate(bookingDates, which, listing);
  if (!wall) return '';
  const time = (which === 'end' ? bookingDates?.endTime : bookingDates?.startTime) || '';
  const day = `${MONTHS[wall.m - 1]} ${wall.d}`;
  return time ? `${day} at ${time}` : day;
}

function momentLabel(value, timeZone, style) {
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }).format(date);
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).format(date);
  return style === 'comma' ? `${day}, ${time}` : `${day} at ${time}`;
}

function capitalize(value) {
  const text = String(value || 'card');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function extraLabel(extra) {
  return extraName(extra);
}

function extraHint(extra) {
  const key = String(extra.key || '').toLowerCase();
  if (key.includes('fuel')) return 'Return it at any level';
  if (key.includes('clean')) return 'No need to clean it';
  return extra.description || '';
}

function Card({ title, children }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
      <Text style={[styles.cardTitle, { color: colors.text }]}>{title}</Text>
      {children}
    </View>
  );
}

function IconRow({ icon, label, value, detail }) {
  const colors = useThemeColors();
  return (
    <View style={styles.iconRow}>
      <View style={[styles.iconBox, { backgroundColor: colors.fill }]}>
        <Ionicons name={icon} size={18} color={palette.deepTeal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{label}</Text>
        <Text style={[styles.rowValue, { color: colors.text }]}>{value}</Text>
        {detail ? <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>{detail}</Text> : null}
      </View>
    </View>
  );
}

function Quick({ icon, label, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} style={[styles.quick, { backgroundColor: colors.fill }]}>
      <Ionicons name={icon} size={22} color={palette.teal} />
      <Text style={[styles.quickLabel, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Doc({ icon, label, detail, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} style={styles.doc}>
      <View style={[styles.iconBox, { backgroundColor: colors.fill }]}>
        <Ionicons name={icon} size={18} color={palette.deepTeal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.docTitle, { color: colors.text }]}>{label}</Text>
        <Text style={[styles.docDetail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { height: HEADER, backgroundColor: palette.teal, overflow: 'hidden' },
  scene: { ...StyleSheet.absoluteFillObject },
  back: {
    position: 'absolute',
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(254,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  headerCopy: { position: 'absolute', left: 20, right: 20, gap: 6, zIndex: 2 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pulseWrap: { width: 10, height: 10 },
  pulse: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: palette.yellow },
  pulseDot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: palette.yellow },
  kicker: { fontFamily: fonts.heavy, fontSize: 13, letterSpacing: 0.8, color: palette.white },
  left: { fontFamily: fonts.display, fontSize: 44, lineHeight: 48, color: palette.white },
  leftDetail: { fontFamily: fonts.bold, fontSize: 16, color: palette.white, opacity: 0.9, maxWidth: '68%' },
  sheet: {
    marginTop: -20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 16,
  },
  rideRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photo: { width: 80, height: 60, borderRadius: 12 },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  rideCopy: { flex: 1, gap: 2 },
  ride: { fontFamily: fonts.heavy, fontSize: 18 },
  meta: { fontFamily: fonts.semibold, fontSize: 14 },
  actions: { flexDirection: 'row', gap: 8 },
  quick: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 4, borderRadius: 16 },
  quickLabel: { fontFamily: fonts.heavy, fontSize: 12, textAlign: 'center' },
  card: { borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18, gap: 12 },
  money: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontFamily: fonts.heavy, fontSize: 17 },
  iconRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  iconBox: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { fontFamily: fonts.bold, fontSize: 12 },
  rowValue: { fontFamily: fonts.heavy, fontSize: 16 },
  rowDetail: { fontFamily: fonts.semibold, fontSize: 13 },
  directions: {
    height: 44,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  directionsLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  kmRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kmValue: { fontFamily: fonts.heavy, fontSize: 16 },
  kmRate: { fontFamily: fonts.semibold, fontSize: 13 },
  odo: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  odoLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  odoValue: { fontFamily: fonts.heavy, fontSize: 13 },
  note: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  extra: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  doc: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  docTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  docDetail: { fontFamily: fonts.semibold, fontSize: 13 },
  hairline: { height: 1 },
  ended: { fontFamily: fonts.semibold, fontSize: 13, textAlign: 'center' },
});
