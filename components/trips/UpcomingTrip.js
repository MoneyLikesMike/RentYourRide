import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../ui/Button';
import { fonts, palette, radius, shadow, spacing, useThemeColors } from '../../constants/theme';
import { openBookingChat } from '../../utils/openBookingChat';
import { tripPhoto } from '../../utils/tripsList';
import { rideLabel } from '../../utils/rideLabel';
import { backFromTrip } from '../../utils/tripNavigation';
import { formatAddressLine } from '../../utils/formatAddress';
import { tripWallDate, tripWallMoment } from '../../utils/tripLocalDate';
import { formatZoneWhen } from '../../utils/guestPickupTimes';
import { checkInOpensAt, isCheckInOpen, isPickupToday, personName } from '../../utils/tripsList';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function startHeadline(booking, now = Date.now()) {
  const wall = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  if (!wall) return 'Your trip is confirmed';
  const clock = String(booking.bookingDates?.startTime || '').trim()
    || tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot)?.time
    || '';
  if (isPickupToday(booking, now) && clock) {
    return `Your trip starts today at ${clock}`;
  }
  return `Your trip starts ${MONTHS[wall.m - 1]} ${wall.d}`;
}

export default function UpcomingTrip({ booking, navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const title = rideLabel(booking.listingSnapshot);
  const photo = tripPhoto(booking);
  const address = formatAddressLine(booking.deliveryEnabled && booking.dropoffAddress ? booking.dropoffAddress : (booking.pickupAddress || booking.listingSnapshot?.pickupAddress));
  const pickupAddress = formatAddressLine(booking.pickupAddress || booking.listingSnapshot?.pickupAddress) || address;
  const host = personName(booking, 'host');
  const startMs = Number(booking.bookingDates?.start);
  const now = Date.now();
  const waiting = booking.status === 'pending_host' || booking.status === 'awaiting_verification';
  const pickupPassed = !waiting && Number.isFinite(startMs) && now > startMs;
  const checkInOpen = isCheckInOpen(booking, now);
  const opensAt = checkInOpensAt(booking);
  const pickupClock = booking.bookingDates?.startTime || (Number.isFinite(startMs) ? formatZoneWhen(startMs, booking.bookingDates?.timeZone).time : '');
  const replyBy = Number(booking.replyDeadline);
  const reply = Number.isFinite(replyBy) && replyBy > 0 ? formatZoneWhen(replyBy, booking.bookingDates?.timeZone) : null;
  const zone = booking.bookingDates?.timeZone;
  const endMs = Number(booking.bookingDates?.end);
  const startWhen = tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot)
    || (Number.isFinite(startMs) ? formatZoneWhen(startMs, zone) : null);
  const endWhen = tripWallMoment(booking.bookingDates, 'end', booking.listingSnapshot)
    || (Number.isFinite(endMs) ? formatZoneWhen(endMs, zone) : null);
  const freeUntilMs = Number.isFinite(startMs) ? startMs - 24 * 60 * 60 * 1000 : null;
  const freeUntil = freeUntilMs != null ? formatZoneWhen(freeUntilMs, zone) : null;
  const daily = Number(booking.pricing?.pricePerDay);
  const dayPrice = Number.isFinite(daily) ? (Math.abs(daily - Math.round(daily)) < 0.001 ? `$${Math.round(daily)}` : `$${daily.toFixed(2)}`) : '';
  const held = Number(booking.pricing?.grandTotal);

  const directions = () => {
    if (!address) return;
    Linking.openURL(`http://maps.apple.com/?q=${encodeURIComponent(address)}`);
  };

  const headline = waiting
    ? `Waiting for ${host}`
    : pickupPassed
      ? `Pickup was ${pickupClock}`
      : startHeadline(booking, now);
  const subline = waiting
    ? (reply ? `Reply by ${reply.time}` : 'Your host still has time to reply')
    : `${pickupClock ? `${pickupClock} · ` : ''}${address || title}`;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>
        <View style={styles.hero}>
          {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.fill }]} />}
          <Pressable onPress={() => backFromTrip(navigation)} style={[styles.back, { top: insets.top + 8 }]}>
            <Text style={{ color: colors.text, fontSize: 22 }}>‹</Text>
          </Pressable>
          <View style={styles.confirmed}><View style={styles.dot} /><Text style={styles.confirmedLabel}>{waiting ? 'Request' : pickupPassed ? 'Pickup passed' : 'Confirmed'}</Text></View>
        </View>
        <View style={{ padding: spacing.screen, gap: 16 }}>
          <Text style={[styles.headline, { color: colors.text }]}>{headline}</Text>
          <Text style={[styles.sub, { color: colors.textSecondary }]}>{subline}</Text>
          {waiting && startWhen && endWhen ? (
            <Text style={[styles.sub, { color: colors.text }]}>
              {`${startWhen.weekday}, ${startWhen.monthShort} ${startWhen.day}, ${startWhen.time} – ${endWhen.weekday}, ${endWhen.monthShort} ${endWhen.day}, ${endWhen.time}`}
            </Text>
          ) : null}
          {waiting && pickupAddress ? (
            <Text style={[styles.sub, { color: colors.textSecondary }]}>{pickupAddress}</Text>
          ) : null}
          {waiting && Number.isFinite(held) && held > 0 ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {`$${held.toFixed(2)} held · you're only charged if ${host} accepts`}
            </Text>
          ) : null}
          {!waiting && !pickupPassed && freeUntil && now < freeUntilMs ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {`Free cancellation until ${freeUntil.weekday}, ${freeUntil.monthShort} ${freeUntil.day}, ${freeUntil.time}`}
            </Text>
          ) : null}
          {!waiting && !pickupPassed && freeUntil && now >= freeUntilMs ? (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {`Free cancellation ended ${freeUntil.monthShort} ${freeUntil.day}, ${freeUntil.time}${dayPrice ? ` · cancelling now keeps 1 day (${dayPrice})` : ''}`}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {(waiting
              ? [['chatbubble-outline', 'Message', () => openBookingChat(navigation, booking.id)]]
              : [
                ['chatbubble-outline', 'Message', () => openBookingChat(navigation, booking.id)],
                ['navigate-outline', 'Directions', directions],
                ['document-text-outline', 'Agreement', () => navigation.navigate('CompletedRentalAgreementScreen', { bookingId: booking.id })],
              ]
            ).map(([icon, label, onPress]) => (
              <Pressable key={label} onPress={onPress} style={[styles.action, { backgroundColor: colors.fill }]}>
                <Ionicons name={icon} size={18} color={palette.deepTeal} />
                <Text style={[styles.actionLabel, { color: colors.text }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {waiting ? null : (
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>Check-in takes about 5 minutes</Text>
            {[
              ['camera-outline', 'Walk around the car'],
              ['create-outline', 'Type your name to sign'],
              ['key-outline', 'Get the keys'],
            ].map(([icon, line]) => (
              <View key={line} style={styles.stepRow}>
                <Ionicons name={icon} size={18} color={palette.teal} />
                <Text style={[styles.step, { color: colors.textSecondary }]}>{line}</Text>
              </View>
            ))}
          </View>
          )}
          {waiting ? (
            <Button label="Cancel request" variant="secondary" onPress={() => navigation.navigate('CancelTripScreen', { bookingId: booking.id })} />
          ) : checkInOpen || pickupPassed ? (
            <>
              <Button label="Start check-in" onPress={() => navigation.navigate('PhotoShootScreen', { bookingId: booking.id, flow: 'guestCheckIn' })} />
              <Text style={[styles.note, { color: colors.textSecondary }]}>
                {pickupPassed ? 'You are past the pickup time. Check in with your host when you meet.' : 'Do it with your host at pickup.'}
              </Text>
            </>
          ) : (
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {opensAt ? `Check-in opens ${opensAt}` : 'Check-in opens one hour before pickup.'}
            </Text>
          )}
          {waiting || pickupPassed ? null : (
            <Pressable onPress={() => navigation.navigate('CancelTripScreen', { bookingId: booking.id })}>
              <Text style={styles.cancel}>Cancel trip</Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { height: 240 },
  back: { position: 'absolute', left: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  confirmed: { position: 'absolute', left: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#fff', borderRadius: radius.button, paddingHorizontal: 12, paddingVertical: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.teal },
  confirmedLabel: { fontFamily: fonts.heavy, color: '#5C6B73' },
  headline: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  sub: { fontFamily: fonts.semibold, fontSize: 16 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, borderRadius: 16, paddingVertical: 12, alignItems: 'center', gap: 6 },
  actionLabel: { fontFamily: fonts.heavy, fontSize: 12 },
  card: { borderRadius: 20, padding: 16, gap: 10 },
  cardTitle: { fontFamily: fonts.heavy, fontSize: 16, marginBottom: 4 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  step: { fontFamily: fonts.semibold, fontSize: 15 },
  note: { fontFamily: fonts.semibold, fontSize: 14, textAlign: 'center' },
  cancel: { fontFamily: fonts.heavy, fontSize: 15, color: palette.deepTeal, textAlign: 'center', paddingVertical: 6 },
});
