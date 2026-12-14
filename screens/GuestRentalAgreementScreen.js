import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import IconButton from '../components/ui/IconButton';
import useTripBooking from '../components/trips/useTripBooking';
import { POLICY_COPY, RENTAL_POLICY } from '../constants/rentalPolicy.generated';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import * as bookingsApi from '../services/bookingsApi';
import { formatReturnClock, formatTripRangeShort } from '../utils/tripLocalDate';

export default function GuestRentalAgreementScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const [name, setName] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const words = name.trim().split(/\s+/).filter(Boolean).length;
  const ready = words >= 2 && agreed && !preview;
  const extras = booking?.extras || [];
  const unlimited = extras.some((item) => item.key === 'kms' || /unlimited/i.test(item.label || item.name || ''));
  const kmRaw = booking?.listingSnapshot?.dailyKm || booking?.pricing?.dailyKm;
  const kmParsed = Number(String(kmRaw ?? '').replace(/[^\d.]/g, ''));
  const km = Number.isFinite(kmParsed) && kmParsed > 0 ? kmParsed : 200;
  const days = Number(booking?.pricing?.tripDays || booking?.tripDays || 1);
  const rate = Number(booking?.listingSnapshot?.kmOverageFee || booking?.pricing?.kmOverageFee || 0.25);
  const returnWhen = booking ? formatReturnClock(booking.bookingDates, booking.listingSnapshot) : '';

  // Late fees only apply to bookings made on the current Terms version (or the checkout preview).
  const bookingTermsVersion = booking?.termsVersion || booking?.lifecycle?.termsVersion || '';
  const showLateFees = Boolean(preview) || !bookingId || (Boolean(bookingTermsVersion) && String(bookingTermsVersion) >= RENTAL_POLICY.terms.version);

  const rows = [
    ['calendar-outline', `Return by ${returnWhen || 'the return time'}`, POLICY_COPY.graceShort],
    showLateFees ? ['time-outline', 'Late fees', `${POLICY_COPY.lateExtensionLine}. The host may add a late return fee after the trip.`] : null,
    ['location-outline', 'Same spot you picked it up', 'Or a $50 improper return fee'],
    ['flash-outline', 'Fuel', 'Same level, or the refuel cost + $10'],
    ['car-outline', 'Kilometres', unlimited ? 'Unlimited kilometres' : `${km * days} km included, then $${rate.toFixed(2)} a km`],
    ['information-circle-outline', 'Return it clean', 'Or a $150 cleaning fee + $10 inconvenience fee'],
    ['information-circle-outline', 'No smoking or pets', '$150 fee + $10 inconvenience fee'],
    ['document-text-outline', 'Tickets and damage', 'Fines and the insurance deductible are yours'],
  ].filter(Boolean);

  const sign = async () => {
    if (!ready || !bookingId) return;
    setBusy(true);
    setError('');
    try {
      let current = await bookingsApi.getBooking(bookingId);
      if (current?.status === 'confirmed') {
        await bookingsApi.checkinStart(bookingId);
        current = await bookingsApi.getBooking(bookingId);
      }
      const photos = current?.guestCheckInPhotos;
      const readings = current?.guestCheckInReadings;
      const photoCount = Array.isArray(photos) ? photos.length : Number(route.params?.photoCount) || 0;
      const fuel = readings?.fuel || route.params?.fuel;
      if (!photoCount || !fuel) {
        throw new Error('Check-in photos and the fuel reading need to save before the trip can start.');
      }
      if (current?.status !== 'checkin_pending' && current?.status !== 'active') {
        throw new Error(current?.status ? `This trip is ${current.status.replace(/_/g, ' ')} and cannot start yet.` : 'This trip cannot start yet.');
      }
      await bookingsApi.signAgreement(bookingId, { name: name.trim() });
      const started = current?.status === 'active' ? current : await bookingsApi.tripStart(bookingId);
      if (started?.status !== 'active' && started?.status !== 'extended') {
        throw new Error('The trip did not start. Try again.');
      }
      navigation.navigate('TripStartedScreen', { bookingId, photoCount, fuel });
    } catch (err) {
      setError(err?.message || 'Could not start the trip. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.nav, { paddingTop: insets.top }]}>
        <IconButton icon="back" onPress={() => navigation.goBack()} accessibilityLabel="Back" />
        <Text style={[styles.navTitle, { color: colors.text }]}>Rental agreement</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 120, gap: 14 }}>
        <Text style={[styles.title, { color: colors.text }]}>The short version</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>What you're agreeing to for this trip.</Text>
        {booking ? <Text style={[styles.when, { color: colors.textSecondary }]}>{formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}</Text> : null}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          {rows.map(([icon, title, line], index) => (
            <View key={title} style={[styles.row, index > 0 && { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }]}>
              <Ionicons name={icon} size={20} color={palette.teal} style={styles.icon} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
                <Text style={[styles.rowLine, { color: colors.textSecondary }]}>{line}</Text>
              </View>
            </View>
          ))}
        </View>
        <Pressable onPress={() => navigation.navigate('CompletedRentalAgreementScreen', { bookingId })}>
          <Text style={[styles.link, { color: colors.link }]}>Read the full agreement</Text>
        </Pressable>
        {preview ? null : (
          <>
            <Text style={[styles.signLabel, { color: colors.text }]}>Sign with your full name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Full name, as on your licence"
              placeholderTextColor={colors.textTertiary}
              style={[styles.name, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.separator }]}
            />
            <Pressable onPress={() => setAgreed((value) => !value)} style={styles.checkRow}>
              <View style={[styles.box, { borderColor: colors.separator, backgroundColor: agreed ? palette.teal : 'transparent' }]}>
                {agreed ? <Ionicons name="checkmark" size={16} color={palette.white} /> : null}
              </View>
              <Text style={[styles.checkLabel, { color: colors.text }]}>I've read the full rental agreement and I agree to it.</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
      {preview ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: colors.background }]}>
          {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
          <Button label={error ? 'Try again' : 'Sign and start my trip'} disabled={!ready} loading={busy} onPress={sign} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  navTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34, marginTop: 8 },
  sub: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, marginTop: -6 },
  when: { fontFamily: fonts.semibold, fontSize: 14 },
  card: { borderRadius: radius.card || 16, paddingHorizontal: 14 },
  row: { flexDirection: 'row', gap: 12, paddingVertical: 12 },
  icon: { marginTop: 2 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  rowLine: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, marginTop: 2 },
  link: { fontFamily: fonts.heavy, fontSize: 15, paddingVertical: 4 },
  signLabel: { fontFamily: fonts.heavy, fontSize: 16, marginTop: 4 },
  name: { height: 64, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 14, fontFamily: fonts.display, fontSize: 24 },
  error: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  checkRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, marginTop: 2, alignItems: 'center', justifyContent: 'center' },
  checkLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 8 },
});
