import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import GuestCard from '../../components/ui/GuestCard';
import ReceiptLines from '../../components/ui/ReceiptLines';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { POLICY_COPY } from '../../constants/rentalPolicy.generated';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import { getBooking, listBookings, respondExtension } from '../../services/bookingsApi';
import { hostEarnLines } from '../../utils/hostEarnLines';
import { extensionCalendarLine } from '../../utils/hostTripCopy';
import { formatZoneWhen } from '../../utils/guestPickupTimes';

function firstName(booking) {
  return String(booking?.guestName || 'Guest').trim().split(' ')[0] || 'Guest';
}

export default function HostExtensionScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const { bookingId } = route.params || {};
  const { refreshBookingsFromApi } = useGuestBookings();
  const [booking, setBooking] = useState(null);
  const [others, setOthers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) return;
    getBooking(bookingId).then(setBooking).catch(() => {});
    listBookings('host').then((rows) => setOthers(Array.isArray(rows) ? rows : [])).catch(() => {});
  }, [bookingId]);

  const reply = async (approved) => {
    setBusy(true);
    setError('');
    try {
      await respondExtension(bookingId, approved);
      await refreshBookingsFromApi();
      if (approved) {
        const net = Number(booking?.extension?.pricing?.hostReceiveTotal || 0);
        navigation.replace('ExtensionApprovedScreen', {
          bookingId,
          extra: net,
          fromMs: booking?.extension?.previousEndMs,
          toMs: booking?.extension?.newEndMs,
        });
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
  const tz = booking?.bookingDates?.timeZone;
  const nowWhen = ext?.previousEndMs ? formatZoneWhen(Number(ext.previousEndMs), tz) : null;
  const nextWhen = ext?.newEndMs ? formatZoneWhen(Number(ext.newEndMs), tz) : null;
  const earned = ext?.pricing ? hostEarnLines({ pricing: ext.pricing, extras: [] }) : null;
  const held = Number(ext?.pricing?.grandTotal || 0);
  const lateExtension = ext?.pricing?.lateExtensionApplies === true;
  const calendar = booking ? extensionCalendarLine(booking, others) : '';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Extension" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <GuestCard name={booking?.guestName || 'Guest'} message={ext?.guestMessage || ''} />
        <Text style={[styles.title, { color: colors.text }]}>New return time</Text>
        {ext?.autoExtended ? (
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Booked while still on their trip, so we added it as an extension.
          </Text>
        ) : null}
        <View style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: colors.fill }]}>
            <Text style={[styles.kicker, { color: colors.textSecondary }]}>Now</Text>
            <Text style={[styles.when, { color: colors.text }]}>{nowWhen ? nowWhen.weekday : 'Now'}</Text>
            <Text style={[styles.when, { color: colors.text }]}>{nowWhen ? `${nowWhen.monthShort} ${nowWhen.day}` : ''}</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{nowWhen?.time || ''}</Text>
          </View>
          <View style={[styles.tile, { backgroundColor: colors.tinted }]}>
            <Text style={[styles.kicker, { color: colors.textSecondary }]}>If you approve</Text>
            <Text style={[styles.when, { color: colors.text }]}>{nextWhen ? nextWhen.weekday : 'New return'}</Text>
            <Text style={[styles.when, { color: colors.text }]}>{nextWhen ? `${nextWhen.monthShort} ${nextWhen.day}` : ''}</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>{nextWhen?.time || ''}</Text>
          </View>
        </View>
        {calendar ? <Text style={[styles.body, { color: colors.text }]}>{calendar}</Text> : null}
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[styles.when, { color: colors.text }]}>You earn for the extra time</Text>
          {earned ? <ReceiptLines lines={earned.lines} total={{ label: 'You earn', amount: `$${earned.net.toFixed(2)}` }} /> : null}
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {held > 0 ? `${guest}'s card is held for $${held.toFixed(2)}. It's only charged if you approve.` : 'The card is only charged if you approve.'}
          </Text>
          {lateExtension ? (
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {`This extension was requested after the return time, so it includes a ${POLICY_COPY.lateExtensionFeeLabel} late extension fee that goes to you.`}
            </Text>
          ) : (
            <Text style={[styles.body, { color: colors.textSecondary }]}>Reply before the current return time. After that the request closes.</Text>
          )}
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
