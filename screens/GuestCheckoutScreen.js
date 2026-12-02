import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import HoldToEnd from '../components/trips/HoldToEnd';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { fonts, palette, shadow, useThemeColors } from '../constants/theme';
import * as bookingsApi from '../services/bookingsApi';
import { personName } from '../utils/tripsList';

const FUEL = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'Full' };

function kmText(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return Math.round(n).toLocaleString('en-CA');
}

function checklist(booking, preview) {
  if (preview) {
    return {
      photos: '8 of 8 taken, odometer and fuel included',
      photosDone: true,
      readings: '48,648 km · 438 km driven · Fuel ½',
      readingsDone: true,
      ready: true,
    };
  }
  const start = booking?.guestCheckInReadings || {};
  const end = booking?.guestReturnReadings || {};
  const photos = Array.isArray(booking?.guestReturnPhotos) ? booking.guestReturnPhotos.length : Number(end.photoCount) || 0;
  const endKm = Number(end.odometerKm);
  const startKm = Number(start.odometerKm);
  const driven = Number.isFinite(endKm) && Number.isFinite(startKm) ? Math.max(0, Math.round(endKm - startKm)) : null;
  const fuel = FUEL[end.fuel] || '';
  const readings = [
    Number.isFinite(endKm) ? `${kmText(endKm)} km` : '',
    driven != null ? `${driven.toLocaleString('en-CA')} km driven` : '',
    fuel ? `Fuel ${fuel}` : '',
  ].filter(Boolean).join(' · ');
  return {
    photos: `${photos} of 8 taken, odometer and fuel included`,
    photosDone: photos >= 8,
    readings: readings || 'Fuel and odometer are required',
    readingsDone: Number.isFinite(endKm) && Boolean(end.fuel),
    ready: photos >= 8 && Number.isFinite(endKm) && Boolean(end.fuel),
  };
}

export default function GuestCheckoutScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const [busy, setBusy] = useState(false);
  const host = personName(booking, 'host');
  const items = checklist(booking, preview);

  const end = async () => {
    if (busy) return;
    if (preview) {
      navigation.replace('GuestCheckoutTripCompleteScreen', { bookingId, preview: true });
      return;
    }
    setBusy(true);
    try {
      try {
        await bookingsApi.checkoutStart(bookingId);
      } catch (error) {
        if (booking?.status !== 'checkout_pending') throw error;
      }
      await bookingsApi.patchBookingLifecycle(bookingId, { guestCheckedOutAt: Date.now() });
      navigation.replace('GuestCheckoutTripCompleteScreen', { bookingId });
    } catch (error) {
      Alert.alert('Could not end the trip', error?.message || 'Try again.');
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingBottom: insets.bottom + 24 }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <Text style={[styles.headerTitle, { color: colors.text, top: insets.top }]}>End trip</Text>
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.text }]}>Almost done</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Everything’s checked. Hold the button to end your trip.
        </Text>
        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Row icon="camera-outline" title="Return photos" detail={items.photos} done={items.photosDone} />
          <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
          <Row icon="speedometer-outline" title="Odometer and fuel" detail={items.readings} done={items.readingsDone} />
          <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
          <Row icon="key-outline" title="Keys returned" detail={`Hand them to ${host}`} done />
        </View>
        <View style={styles.hold}>
          <HoldToEnd onEnd={end} disabled={busy || (!preview && !items.ready)} />
        </View>
      </View>
    </View>
  );
}

function Row({ icon, title, detail, done }) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={22} color={palette.teal} />
      <View style={styles.copy}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      {done ? <Ionicons name="checkmark" size={18} color={palette.deepTeal} /> : <View style={{ width: 18 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerTitle: {
    position: 'absolute',
    left: 64,
    right: 64,
    height: 44,
    textAlign: 'center',
    textAlignVertical: 'center',
    lineHeight: 44,
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
  body: { paddingHorizontal: 20, gap: 22, marginTop: 12 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  subtitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, marginTop: -14 },
  card: { borderRadius: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  copy: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 16 },
  rowDetail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  hairline: { height: 1, marginLeft: 50 },
  hold: { alignItems: 'center', paddingTop: 8 },
});
