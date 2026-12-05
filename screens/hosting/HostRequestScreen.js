import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import GuestCard from '../../components/ui/GuestCard';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ReceiptLines from '../../components/ui/ReceiptLines';
import ScreenHeader from '../../components/ui/ScreenHeader';
import Sheet from '../../components/ui/Sheet';
import TextField from '../../components/ui/TextField';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import { acceptBooking, declineBooking, getBooking, listBookings } from '../../services/bookingsApi';
import { hostEarnLines } from '../../utils/hostEarnLines';
import { calendarFit, extraRows, guestStats, hostQuote, verifiedChips } from '../../utils/hostTripCopy';
import { formatAddressLine } from '../../utils/formatAddress';
import { tripWallMoment } from '../../utils/tripLocalDate';
import { formatReplyLeft, replyRemainingMs } from '../../utils/tripsList';
const REASONS = [
  "The dates don't work any more",
  'The ride needs repairs',
  "I'm not comfortable with this trip",
  'Something else',
];

function firstName(booking) {
  return String(booking?.guestName || 'Guest').trim().split(' ')[0] || 'Guest';
}

export default function HostRequestScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const { bookingId } = route.params || {};
  const { getBookingById, refreshBookingsFromApi } = useGuestBookings();
  const [fresh, setFresh] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [sheet, setSheet] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hostBookings, setHostBookings] = useState([]);
  const booking = fresh || getBookingById(bookingId);

  useEffect(() => {
    if (!bookingId) return undefined;
    getBooking(bookingId).then(setFresh).catch(() => {});
    listBookings('host').then((rows) => setHostBookings(Array.isArray(rows) ? rows : [])).catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [bookingId]);

  const left = booking ? replyRemainingMs(booking, now) : null;
  const urgent = left != null && left < 60 * 60 * 1000;
  const earned = useMemo(() => (booking ? hostEarnLines(booking) : null), [booking]);
  const guest = firstName(booking);
  const fit = booking ? calendarFit(booking, hostBookings) : { kind: 'free', text: 'Your calendar is free' };
  const stats = booking ? guestStats(booking, hostBookings) : { rating: null, trips: null };
  const quote = booking ? hostQuote(booking, hostBookings) : '';
  const pickup = tripWallMoment(booking?.bookingDates, 'start', booking?.listingSnapshot);
  const dropoff = tripWallMoment(booking?.bookingDates, 'end', booking?.listingSnapshot);
  const pickupClock = String(booking?.bookingDates?.startTime || '').trim() || pickup?.time || '';
  const returnClock = String(booking?.bookingDates?.endTime || '').trim() || dropoff?.time || '';
  const deliveryFee = Number(booking?.pricing?.selectedDeliveryFee || booking?.pricing?.deliveryFee || 0);
  const rows = booking ? extraRows(booking) : [];
  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      await acceptBooking(booking.id);
      await refreshBookingsFromApi();
      navigation.replace('RequestAcceptedScreen', { bookingId: booking.id });
    } catch (err) {
      setError(err?.message || 'Could not accept this request.');
    } finally {
      setBusy(false);
    }
  };

  const decline = async () => {
    setBusy(true);
    setError('');
    try {
      const stored = reason === 'Something else' ? (note.trim() || reason) : reason;
      await declineBooking(booking.id, stored);
      await refreshBookingsFromApi();
      setSheet(false);
      navigation.replace('RequestDeclinedScreen', { bookingId: booking.id });
    } catch (err) {
      setError(err?.message || 'Could not decline this request.');
    } finally {
      setBusy(false);
    }
  };

  if (!booking) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Request" onBack={() => navigation.goBack()} />
        <Text style={[styles.body, { color: colors.textSecondary }]}>Loading this request…</Text>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Request" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <View style={[styles.ring, { borderColor: urgent ? palette.yellow : palette.teal }]}>
          <Text style={[styles.ringText, { color: colors.text }]}>{`Reply in ${formatReplyLeft(left)}`}</Text>
        </View>
        <Text style={[styles.body, { color: colors.textSecondary }]}>
          {`If you don't reply, the request is cancelled and ${guest} isn't charged.`}
        </Text>
        <GuestCard
          name={booking.guestName || 'Guest'}
          message={booking.introMessage || ''}
          rating={stats.rating}
          trips={stats.trips}
          metaLine={stats.rating == null && !stats.trips ? 'New guest' : ''}
          verified={verifiedChips(booking)}
          quote={quote}
        />
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[styles.section, { color: colors.text }]}>The trip</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{`${earned?.days || 1} day${earned?.days === 1 ? '' : 's'}`}</Text>
          <Text style={[styles.rowLabel, { color: colors.text }]}>Pickup</Text>
          <Text style={[styles.body, { color: colors.text }]}>
            {pickup ? `${pickup.weekdayLong}, ${pickup.monthShort} ${pickup.day}${pickupClock ? ` · ${pickupClock}` : ''}` : 'Pickup time'}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {booking.deliveryEnabled
              ? `Delivered to ${formatAddressLine(booking.dropoffAddress) || 'the guest'}`
              : (formatAddressLine(booking.pickupAddress || booking.listingSnapshot?.pickupAddress) || 'Pickup at your ride')}
          </Text>
          <Text style={[styles.rowLabel, { color: colors.text }]}>Return</Text>
          <Text style={[styles.body, { color: colors.text }]}>
            {dropoff ? `${dropoff.weekdayLong}, ${dropoff.monthShort} ${dropoff.day}${returnClock ? ` · ${returnClock}` : ''}` : 'Return time'}
          </Text>
          {booking.deliveryEnabled ? (
            <Text style={[styles.body, { color: colors.textSecondary }]}>{`You pick it up from ${guest} at the same address`}</Text>
          ) : null}
          {booking.deliveryEnabled ? (
            <Text style={[styles.body, { color: colors.text }]}>
              {deliveryFee > 0
                ? `Delivery both ways. You drop it off and pick it up. ${guest} pays the $${deliveryFee.toFixed(2)} delivery fee.`
                : 'Delivery both ways. You drop it off and pick it up.'}
            </Text>
          ) : null}
          <Text style={[styles.body, { color: fit.kind === 'conflict' ? palette.error : palette.deepTeal }]}>{fit.text}</Text>
        </View>
        {rows.length ? (
          <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
            <Text style={[styles.section, { color: colors.text }]}>Extras she added</Text>
            {rows.map((row) => (
              <View key={row.label}>
                <Text style={[styles.body, { color: colors.text }]}>{row.amount ? `${row.label} · ${row.amount}` : row.label}</Text>
                <Text style={[styles.body, { color: colors.textSecondary }]}>{row.note}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {earned ? (
          <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
            <Text style={[styles.section, { color: colors.text }]}>You earn</Text>
            <ReceiptLines lines={earned.lines} total={{ label: 'You earn', amount: `$${earned.net.toFixed(2)}` }} />
            <Text style={[styles.body, { color: colors.textSecondary }]}>Paid out when the trip ends. Trips longer than a week are paid weekly.</Text>
          </View>
        ) : null}
        {error ? <Text style={styles.conflict}>{error}</Text> : null}
        <Text style={[styles.body, { color: colors.textSecondary }]}>Accepting means you agree to the rental agreement for this trip.</Text>
        <Button label="Decline" variant="outline" onPress={() => setSheet(true)} />
        <Button label="Accept" onPress={accept} loading={busy} disabled={fit.kind === 'conflict'} />
      </HostingScroll>
      <Sheet visible={sheet} onClose={() => setSheet(false)} title={`Decline ${guest}'s request?`}>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{`${guest} isn't charged. Only Rent Your Ride sees the reason.`}</Text>
        {REASONS.map((item) => (
          <Pressable key={item} accessibilityRole="button" onPress={() => setReason(item)} style={styles.reason}>
            <View style={[styles.radio, { borderColor: reason === item ? palette.teal : colors.separator }]}>
              {reason === item ? <View style={styles.dot} /> : null}
            </View>
            <Text style={[styles.body, { color: colors.text }]}>{item}</Text>
          </Pressable>
        ))}
        {reason === 'Something else' ? <TextField label="Reason" value={note} onChangeText={setNote} /> : null}
        <Button label="Decline request" variant="danger" onPress={decline} loading={busy} />
        <Button label="Keep the request" variant="outline" onPress={() => setSheet(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 14 },
  ring: { alignSelf: 'flex-start', borderWidth: 6, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 12 },
  ringText: { fontFamily: fonts.heavy, fontSize: 16 },
  card: { borderRadius: radius.card, padding: 14, gap: 8 },
  section: { fontFamily: fonts.heavy, fontSize: 18 },
  rowLabel: { fontFamily: fonts.heavy, fontSize: 14, marginTop: 4 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  conflict: { fontFamily: fonts.heavy, fontSize: 14, color: palette.error },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.teal },
});
