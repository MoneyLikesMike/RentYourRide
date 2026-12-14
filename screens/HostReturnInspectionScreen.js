import { useEffect, useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ChargeSwitchRow from '../components/ui/ChargeSwitchRow';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';
import { fonts, palette, shadow, useThemeColors } from '../constants/theme';
import * as bookingsApi from '../services/bookingsApi';
import { personName, modelName } from '../utils/tripsList';
import { openCardDeclined } from './CardDeclinedScreen';

const FUEL = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'Full' };
const ICONS = {
  extra_km: 'speedometer-outline',
  fuel: 'flash-outline',
  cleaning: 'sparkles-outline',
  smoking: 'ban-outline',
  late: 'time-outline',
  improper_return: 'location-outline',
};

const SAMPLE = [
  { type: 'extra_km', label: 'Extra kilometres', detail: '38 km over × $0.25 (your rate)', guestCents: 950, hostCents: 950, tripFeeCents: 0, defaultOn: true },
  { type: 'fuel', label: 'Fuel', detail: 'Half a tank × your $80 refuel price ($40) + $10 inconvenience fee', guestCents: 5000, hostCents: 5000, tripFeeCents: 0, defaultOn: true },
  { type: 'cleaning', label: 'Cleaning', detail: 'Only if it came back dirty. $150 + $10 inconvenience fee. Add a photo.', guestCents: 16000, hostCents: 16000, tripFeeCents: 0, needsPhoto: true },
  { type: 'smoking', label: 'Smoking or pets', detail: 'Smell, ash, burns or pet hair. $150 + $10 inconvenience fee. Add a photo.', guestCents: 16000, hostCents: 16000, tripFeeCents: 0, needsPhoto: true },
  { type: 'late', label: 'Late return', detail: `2 h 12 min late (2 h or more): a full day at the $58 average daily rate, less the 25% Rent Your Ride fee ($43.50), + ${POLICY_COPY.inconvenienceLabel} inconvenience fee (all yours). Pre-filled for you.`, guestCents: 7800, hostCents: 6350, tripFeeCents: 580, defaultOn: true },
  { type: 'improper_return', label: 'Improper return', detail: 'Not at the right spot, abandoned, or the guest stopped responding. $50.', guestCents: 5000, hostCents: 5000, tripFeeCents: 0, needsNote: true },
];

function money(cents) {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

function returnedSentence(minutes) {
  if (!Number.isFinite(minutes) || minutes < 30) return 'Returned on time.';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (!hours) return `Returned ${mins} min late.`;
  return mins ? `Returned ${hours} h ${mins} min late.` : `Returned ${hours} h late.`;
}

const CLOSED = ['none', 'charged', 'declined', 'support', 'refunded', 'partially_refunded'];

function closedRecord(record) {
  if (!record || !CLOSED.includes(record.status)) return null;
  return record;
}

function sentClock(ms) {
  if (!ms) return '';
  const label = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Winnipeg',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(Number(ms)));
  return label.replace(',', ' at');
}

function closedSummary(record) {
  if (record.status === 'none') return 'Closed with no charges';
  const when = sentClock(record.chargedAt || record.closedAt);
  const pending = record.payoutStatus === 'pending' || record.payoutStatus === 'support';
  return `Charges sent ${when} · You get ${money(record.hostCents || 0)}${pending ? ' · Payout pending' : ''}`;
}

function hoursLeft(closesAt) {
  const ms = Number(closesAt) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 'The 24-hour window has closed';
  const hours = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  return `${hours} h ${mins} min left in the 24-hour window`;
}

export default function HostReturnInspectionScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const guest = preview ? 'Amara' : personName(booking, 'guest');
  const ride = preview ? 'Escape' : (modelName(booking) || 'ride');
  const [catalog, setCatalog] = useState(preview ? SAMPLE : []);
  const [closesAt, setClosesAt] = useState(null);
  const [sent, setSent] = useState(null);
  const [autoCharge, setAutoCharge] = useState(preview ? { enabled: true, chargeAtMs: null } : null);
  const [error, setError] = useState('');
  const [on, setOn] = useState({});
  const [photos, setPhotos] = useState({});
  const [notes, setNotes] = useState({});
  const [fuelDollars, setFuelDollars] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (preview || !bookingId) {
      setOn(Object.fromEntries(SAMPLE.map((item) => [item.type, !!item.defaultOn])));
      return undefined;
    }
    let live = true;
    bookingsApi.previewAfterTripCharges(bookingId).then((quote) => {
      if (!live || !quote) return;
      setCatalog(quote.items || []);
      setClosesAt(quote.windowClosesAt);
      setSent(quote.sent || null);
      setAutoCharge(quote.autoCharge || null);
      setOn(Object.fromEntries((quote.items || []).map((item) => [item.type, !!item.defaultOn])));
    }).catch((err) => setError(err?.message || 'Could not load charges'));
    return () => { live = false; };
  }, [bookingId, preview]);

  const totals = useMemo(() => {
    const chosen = catalog.filter((item) => on[item.type]);
    const host = chosen.reduce((sum, item) => sum + Number(item.hostCents || 0), 0);
    const guestBase = chosen.reduce((sum, item) => sum + Number(item.guestCents || 0), 0);
    const tripFee = chosen.reduce((sum, item) => sum + Number(item.tripFeeCents || 0), 0);
    const processing = guestBase > 0 ? Math.max(100, Math.round(guestBase * 0.1)) : 0;
    return { host, guestPays: guestBase + processing + tripFee, any: chosen.length > 0 };
  }, [catalog, on]);

  const addPhoto = async (type) => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (result.canceled || !result.assets?.[0]?.uri) return;
    setPhotos((current) => ({ ...current, [type]: result.assets[0].uri }));
  };

  const send = async () => {
    const chosen = catalog.filter((item) => on[item.type]);
    if (preview) {
      navigation.replace('HostTripClosedScreen', { bookingId, preview, noCharges: !chosen.length, hostCents: totals.host, items: chosen });
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (!chosen.length) {
        const record = await bookingsApi.submitAfterTripCharges(bookingId, []);
        if (record?.alreadySent) {
          setSent(record);
          return;
        }
        navigation.replace('HostTripClosedScreen', { bookingId, noCharges: true, hostCents: 0, items: [] });
        return;
      }
      const items = [];
      for (const item of chosen) {
        let photoUris = photos[item.type] ? [photos[item.type]] : [];
        if (photoUris.length && bookingId) {
          const saved = await bookingsApi.uploadConditionPhoto(bookingId, { uri: photoUris[0] });
          photoUris = [saved?.uri || photoUris[0]];
        }
        const row = { type: item.type, photoUris, note: notes[item.type] };
        if (item.needsAmount) row.amountCents = Math.round(Number(fuelDollars) * 100);
        items.push(row);
      }
      const record = await bookingsApi.submitAfterTripCharges(bookingId, items);
      if (record?.alreadySent) {
        setSent(record);
        return;
      }
      navigation.replace('HostTripClosedScreen', {
        bookingId,
        hostCents: record.hostCents,
        items: record.items,
        noCharges: false,
        payoutPending: record.payoutStatus === 'pending' || record.payoutStatus === 'support',
      });
    } catch (err) {
      if (!openCardDeclined(navigation, err, { addCard: false })) setError(err?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const closed = closedRecord(sent) || closedRecord(booking?.afterTripCharges);

  const [footerHeight, setFooterHeight] = useState(0);
  const start = booking?.guestCheckInReadings || booking?.hostCheckInReadings || {};
  const end = booking?.guestReturnReadings || booking?.hostReturnReadings || {};
  const startKm = preview ? 48210 : Number(start.odometerKm);
  const endKm = preview ? 48648 : Number(end.odometerKm);
  const driven = Number.isFinite(startKm) && Number.isFinite(endKm) ? Math.max(0, Math.round(endKm - startKm)) : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} title="Return inspection" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: footerHeight + 24 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Anything to charge?</Text>
        <Text style={[styles.lead, { color: colors.textSecondary }]}>
          {`${guest} returned your ${ride}. Check the readings, then choose what to charge. It’s up to you. ${preview ? 'Returned Sat, Dec 6 at 12:12 PM, 2 h 12 min after the 10:00 AM return time.' : returnedSentence(Math.round((Number(end.at || booking?.guestCheckedOutAt) - Number(booking?.bookingDates?.end)) / 60000))}`}
        </Text>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <View style={styles.cardHead}>
            <Text style={[styles.section, { color: colors.text }]}>Readings</Text>
            <Text style={styles.link} onPress={() => navigation.navigate('TripPhotosCompareScreen', { bookingId })}>Compare photos</Text>
          </View>
          <Pair label="Odometer" left="Pickup" leftValue={Number.isFinite(startKm) ? `${startKm.toLocaleString('en-CA')} km` : '—'} right="Return" rightValue={Number.isFinite(endKm) ? `${endKm.toLocaleString('en-CA')} km` : '—'} note={driven == null ? '' : `${driven.toLocaleString('en-CA')} km driven`} />
          <Pair label="Fuel" left="Pickup" leftValue={preview ? 'Full' : (FUEL[start.fuel] || '—')} right="Return" rightValue={preview ? '½' : (FUEL[end.fuel] || '—')} note="" />
        </View>

        {closed ? (
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.lead, { color: colors.text }]}>{closedSummary(closed)}</Text>
          </View>
        ) : (
        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.section, { color: colors.text }]}>After-trip charges</Text>
          {catalog.map((item, index) => (
            <View key={item.type}>
              {index ? <View style={[styles.hairline, { backgroundColor: colors.separator }]} /> : null}
              <ChargeSwitchRow
                icon={<Ionicons name={ICONS[item.type] || 'ellipse'} size={18} color={palette.teal} />}
                title={item.label}
                detail={item.detail}
                amount={money(item.hostCents)}
                value={!!on[item.type]}
                onValueChange={(value) => setOn((current) => ({ ...current, [item.type]: value }))}
              />
              {item.type === 'late' && autoCharge?.enabled ? (
                <Text style={[styles.autoNote, { color: colors.textSecondary }]}>
                  {on.late ? POLICY_COPY.lateChargeSwitchOff : 'Switched off. The guest won’t be charged for the late return.'}
                </Text>
              ) : null}
              {on[item.type] && item.needsAmount ? (
                <TextInput
                  value={fuelDollars}
                  onChangeText={setFuelDollars}
                  keyboardType="decimal-pad"
                  placeholder="Receipt amount ($1–$200)"
                  placeholderTextColor={colors.textTertiary}
                  style={[styles.field, { backgroundColor: colors.fill, color: colors.text }]}
                />
              ) : null}
              {on[item.type] && item.needsNote ? (
                <TextInput
                  value={notes[item.type] || ''}
                  onChangeText={(value) => setNotes((current) => ({ ...current, [item.type]: value }))}
                  placeholder="What happened"
                  placeholderTextColor={colors.textTertiary}
                  style={[styles.field, { backgroundColor: colors.fill, color: colors.text }]}
                />
              ) : null}
              {on[item.type] && (item.needsPhoto || item.needsAmount) ? (
                <Button label={photos[item.type] ? 'Photo added' : 'Add a photo'} variant="secondary" onPress={() => addPhoto(item.type)} />
              ) : null}
              {photos[item.type] ? <Image source={{ uri: photos[item.type] }} style={styles.thumb} /> : null}
            </View>
          ))}
        </View>
        )}

        {closed ? null : (
        <View style={[styles.totals, { backgroundColor: colors.fill }]}>
          <View style={styles.money}>
            <Text style={[styles.you, { color: colors.text }]}>You get</Text>
            <Text style={[styles.you, { color: palette.deepTeal }]}>{money(totals.host)}</Text>
          </View>
          <View style={styles.money}>
            <Text style={[styles.guestPays, { color: colors.textSecondary }]}>{`${guest} pays (incl. trip and processing fees)`}</Text>
            <Text style={[styles.guestPays, { color: colors.textSecondary }]}>{money(totals.guestPays)}</Text>
          </View>
          <Text style={[styles.fine, { color: colors.textSecondary }]}>
            {`You keep these charges and every inconvenience fee in full. The late return charge is pre-filled for you: a late day is paid like a trip day, so you get your rate after the 25% Rent Your Ride fee, plus the full ${POLICY_COPY.inconvenienceLabel} inconvenience fee. The guest also pays the ${POLICY_COPY.tripFeeLabel} trip fee and a ${POLICY_COPY.processingLabel} processing fee. They’re notified right away and can ask for help within 48 hours.`}
          </Text>
        </View>
        )}
      </ScrollView>
      <View
        onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
        style={[styles.footer, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) }]}
      >
        {closed ? null : (
          <Button
            label={totals.any ? `Send ${money(totals.host)} in charges` : 'No charges, close trip'}
            loading={busy}
            onPress={send}
          />
        )}
        {error ? <Text style={[styles.error, { color: colors.error }]}>{error}</Text> : null}
        {closed || !closesAt ? null : (
          <Text style={[styles.window, { color: colors.textSecondary }]}>
            {autoCharge?.enabled && on.late
              ? `${hoursLeft(closesAt)}. If you don’t send in time, the late return charge is made automatically and nothing else is charged.`
              : `${hoursLeft(closesAt)}. Nothing is charged if you don’t send within ${POLICY_COPY.chargeWindowLabel}.`}
          </Text>
        )}
      </View>
    </View>
  );
}

function Pair({ label, left, leftValue, right, rightValue, note }) {
  const colors = useThemeColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.kicker, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.pair}>
        <View style={[styles.pill, { backgroundColor: colors.fill }]}>
          <Text style={[styles.kicker, { color: colors.textSecondary }]}>{left}</Text>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{leftValue}</Text>
        </View>
        <Text style={{ color: colors.textTertiary }}>→</Text>
        <View style={[styles.pill, { backgroundColor: colors.fill }]}>
          <Text style={[styles.kicker, { color: colors.textSecondary }]}>{right}</Text>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{rightValue}</Text>
        </View>
      </View>
      {note ? <Text style={[styles.kicker, { color: colors.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  lead: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { fontFamily: fonts.heavy, fontSize: 17 },
  link: { fontFamily: fonts.heavy, fontSize: 14, color: palette.teal },
  hairline: { height: 1 },
  field: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, fontFamily: fonts.semibold, fontSize: 15 },
  thumb: { width: 72, height: 56, borderRadius: 12 },
  totals: { borderRadius: 20, padding: 16, gap: 8 },
  money: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  you: { fontFamily: fonts.heavy, fontSize: 16 },
  guestPays: { fontFamily: fonts.semibold, fontSize: 14, flexShrink: 1 },
  autoNote: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17, marginTop: 4 },
  fine: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 17 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 8 },
  window: { fontFamily: fonts.semibold, fontSize: 13, textAlign: 'center' },
  sent: { fontFamily: fonts.heavy, fontSize: 16, textAlign: 'center' },
  error: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  kicker: { fontFamily: fonts.bold, fontSize: 12 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  pair: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flex: 1, borderRadius: 14, padding: 10 },
});
