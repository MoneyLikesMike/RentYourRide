import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import GuestCard from '../../components/ui/GuestCard';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import { getBooking, respondExtension } from '../../services/bookingsApi';
import { formatZoneDate } from '../../utils/guestPickupTimes';

function firstName(booking) {
  return String(booking?.guestName || 'Guest').trim().split(' ')[0] || 'Guest';
}

export default function HostExtensionScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const { bookingId } = route.params || {};
  const { refreshBookingsFromApi } = useGuestBookings();
  const [booking, setBooking] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) return;
    getBooking(bookingId).then(setBooking).catch(() => {});
  }, [bookingId]);

  const reply = async (approved) => {
    setBusy(true);
    setError('');
    try {
      await respondExtension(bookingId, approved);
      await refreshBookingsFromApi();
      if (approved) {
        const net = Number(booking?.extension?.pricing?.hostReceiveTotal || 0);
        navigation.replace('ExtensionApprovedScreen', { bookingId, extra: net });
      } else {
        navigation.popToTop();
      }
    } catch (err) {
      setError(err?.message || 'Could not update this extension.');
    } finally {
      setBusy(false);
    }
  };

  const ext = booking?.extension;
  const guest = firstName(booking);
  const nowLabel = ext?.previousEndMs ? formatZoneDate(Number(ext.previousEndMs), booking?.bookingDates?.timeZone) : 'Now';
  const nextLabel = ext?.newEndMs ? formatZoneDate(Number(ext.newEndMs), booking?.bookingDates?.timeZone) : 'The new return';
  const earn = Number(ext?.pricing?.hostReceiveTotal || 0);
  const held = Number(ext?.pricing?.grandTotal || 0);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Extension" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <GuestCard name={booking?.guestName || 'Guest'} message={ext?.guestMessage || ''} />
        <Text style={[styles.title, { color: colors.text }]}>New return time</Text>
        <View style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: colors.fill }]}>
            <Text style={[styles.kicker, { color: colors.textSecondary }]}>Now</Text>
            <Text style={[styles.when, { color: colors.text }]}>{nowLabel}</Text>
          </View>
          <View style={[styles.tile, { backgroundColor: colors.tinted }]}>
            <Text style={[styles.kicker, { color: colors.textSecondary }]}>If you approve</Text>
            <Text style={[styles.when, { color: colors.text }]}>{nextLabel}</Text>
          </View>
        </View>
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[styles.when, { color: colors.text }]}>{`You earn $${earn.toFixed(2)} for the extra time`}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {held > 0 ? `${guest}'s card is held for $${held.toFixed(2)}. It's only charged if you approve.` : 'The card is only charged if you approve.'}
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>Reply before the current return time. After that the request closes.</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Decline" variant="outline" onPress={() => reply(false)} loading={busy} />
        <Button label="Approve" onPress={() => reply(true)} loading={busy} />
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, borderRadius: radius.card, padding: 12, gap: 4 },
  kicker: { fontFamily: fonts.heavy, fontSize: 12 },
  when: { fontFamily: fonts.heavy, fontSize: 16 },
  card: { borderRadius: radius.card, padding: 14, gap: 8 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  error: { fontFamily: fonts.heavy, color: palette.error },
});
