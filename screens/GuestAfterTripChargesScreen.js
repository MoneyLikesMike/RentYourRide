import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';
import { fonts, shadow, useThemeColors } from '../constants/theme';
import { openCrispChat } from '../services/crispChat';
import * as bookingsApi from '../services/bookingsApi';
import { displayTitle, personName } from '../utils/tripsList';
import { backFromTrip } from '../utils/tripNavigation';
import { tripWallDate } from '../utils/tripLocalDate';
import ServerPhoto from '../components/trips/ServerPhoto';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { formatPaymentMethodLabel } from '../utils/walletLabels';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SAMPLE = {
  guestCents: 6545,
  processingCents: 595,
  tripFeeCents: 0,
  chargedAt: Date.parse('2026-11-17T15:00:00Z'),
  items: [
    { type: 'extra_km', label: 'Extra kilometres', detail: '438 km driven · 400 included · 38 km × $0.25', guestCents: 950 },
    { type: 'fuel', label: 'Fuel', detail: 'Picked up Full · returned ½ · $80 refuel price', guestCents: 4000 },
    { type: 'inconvenience', label: 'Inconvenience fee', detail: 'For the refuel, paid to Sepoy', guestCents: 1000 },
  ],
};

function money(cents) {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

function range(booking) {
  const start = tripWallDate(booking?.bookingDates, 'start', booking?.listingSnapshot);
  const end = tripWallDate(booking?.bookingDates, 'end', booking?.listingSnapshot);
  if (!start || !end) return '';
  if (start.m === end.m) return `${MONTHS[start.m - 1]} ${start.d} – ${end.d}`;
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

function when(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value)) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export default function GuestAfterTripChargesScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const cached = useTripBooking(bookingId);
  const [fresh, setFresh] = useState(null);
  useEffect(() => {
    if (!bookingId || preview) return undefined;
    let live = true;
    bookingsApi.getBooking(bookingId).then((row) => { if (live && row?.id) setFresh(row); }).catch(() => {});
    return () => { live = false; };
  }, [bookingId, preview]);
  const booking = fresh || cached;
  const host = personName(booking, 'host');
  const charges = preview ? SAMPLE : (booking?.afterTripCharges || {});
  const items = Array.isArray(charges.items) ? charges.items : [];
  const hadCharges = preview || items.length > 0 || Number(charges.guestCents) > 0
    || ['charged', 'declined', 'support', 'refunded', 'partially_refunded'].includes(charges.status);
  const card = booking?.selectedPaymentMethod || {};
  const last4 = card.last4 || card.card?.last4;
  const brand = String(card.brand || card.card?.brand || 'Card');
  const cardName = card.walletType
    ? formatPaymentMethodLabel({
        brand: card.brand || card.card?.brand,
        last4,
        walletType: card.walletType,
      })
    : last4
      ? `${brand.charAt(0).toUpperCase()}${brand.slice(1)} ending ${last4}`
      : preview
        ? 'Visa ending 4417'
        : brand;
  const helpUntil = Number(charges.chargedAt) + 48 * 3600000;
  const helpOpen = preview || (charges.chargedAt && Date.now() <= helpUntil);
  const tripNo = `RYR-${String(booking?.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`;
  const photoSlots = photoSlotsFor(booking, charges);
  const hasLate = items.some((item) => item.type === 'late');
  const automaticLate = hasLate && (charges.automatic === true || items.some((item) => item.type === 'late' && item.automatic === true));

  const help = async () => {
    if (!preview && bookingId) {
      try { await bookingsApi.requestAfterTripHelp(bookingId); } catch (error) {
        Alert.alert('Could not ask for help', error?.message || 'Try again.');
        return;
      }
    }
    openCrispChat({ topic: 'after_trip_charges', note: `Trip ${tripNo} · after-trip charges` });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="After-trip charges" onBack={() => backFromTrip(navigation)} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + (helpOpen ? 200 : 28) }]}>
        <Text style={[styles.title, { color: colors.text }]}>
          {hadCharges ? `${money(charges.guestCents || 0)} after your trip` : 'No after-trip charges'}
        </Text>
        {hadCharges ? (
          <Text style={[styles.lead, { color: colors.textSecondary }]}>
            {automaticLate
              ? POLICY_COPY.lateChargeReceipt
              : `${host} added charges for your ${displayTitle(booking) || 'trip'}${range(booking) ? `, ${range(booking)}` : ''}.`}
          </Text>
        ) : null}
        {hadCharges ? <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          {linesFor(items, host).map((item) => (
            <View key={`${item.type}-${item.label}`} style={styles.line}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{item.label}</Text>
                {item.detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{item.detail}</Text> : null}
              </View>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{money(item.guestCents)}</Text>
            </View>
          ))}
          {charges.processingCents ? (
            <View style={styles.line}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Processing fee</Text>
                <Text style={[styles.detail, { color: colors.textSecondary }]}>10% of after-trip charges</Text>
              </View>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{money(charges.processingCents)}</Text>
            </View>
          ) : null}
          {charges.tripFeeCents ? (
            <View style={styles.line}>
              <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>Trip fee</Text>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{money(charges.tripFeeCents)}</Text>
            </View>
          ) : null}
          <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
          <View style={styles.line}>
            <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>{charges.chargedAt ? `Charged ${when(charges.chargedAt).split(',')[0]}` : 'Charged'}</Text>
            <Text style={[styles.rowTitle, { color: colors.text }]}>{money(charges.guestCents || 0)}</Text>
          </View>
          <Text style={[styles.detail, { color: colors.textSecondary, marginTop: -6 }]}>{automaticLate ? `${cardName} · charged automatically` : cardName}</Text>
        </View> : null}
        {photoSlots.length ? (
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.section, { color: colors.text }]}>The photos</Text>
            {photoSlots.map((slot) => (
              <View key={slot.label + slot.sub} style={{ gap: 6 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{slot.label}</Text>
                <Text style={[styles.detail, { color: colors.textSecondary }]}>{slot.sub}</Text>
                {slot.uri ? (
                  <ServerPhoto uri={slot.uri} style={styles.photo} />
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
        <Text style={[styles.fine, { color: colors.textSecondary }]}>
          {`Charges come from the readings in your check-in and return photos. Hosts can choose not to charge. Extra kilometres and fuel use the rates on the listing. Fuel, cleaning and smoking or pets add a $10 inconvenience fee for the host; late returns add ${POLICY_COPY.inconvenienceLabel}. ${POLICY_COPY.lateReturnAutomatic}`}
        </Text>
      </ScrollView>
      {helpOpen ? (
        <View style={[styles.footer, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <Button label="Something’s not right? Get help" variant="secondary" lines={2} onPress={help} />
          <Text style={[styles.detail, { color: colors.textSecondary, textAlign: 'center' }]}>{`You can ask for help until ${when(helpUntil)}.`}</Text>
        </View>
      ) : null}
    </View>
  );
}

function linesFor(items, host) {
  const rows = [];
  items.forEach((item) => {
    const match = String(item.detail || '').match(/\+\s*\$(\d+(?:\.\d+)?)/);
    const fee = match ? Math.round(Number(match[1]) * 100) : 0;
    if (fee && item.guestCents > fee) {
      rows.push({ ...item, guestCents: item.guestCents - fee, detail: item.detail.replace(/\s*\+\s*\$\d+(?:\.\d+)?/, '') });
      rows.push({
        type: `${item.type}-fee`,
        label: 'Inconvenience fee',
        detail: `Paid to ${host}`,
        guestCents: fee,
      });
    } else {
      rows.push(item.type === 'inconvenience' ? { ...item, detail: item.detail.includes('paid to') ? `Paid to ${host}` : item.detail } : item);
    }
  });
  return rows;
}

function asUri(photo) {
  const raw = typeof photo === 'string' ? photo : photo?.uri || photo?.url || '';
  return resolveMediaUrl(raw);
}

function photoAt(list, step) {
  if (!Array.isArray(list)) return null;
  const match = list.find((photo) => photo && typeof photo === 'object' && Number(photo.step) === step);
  return match || list[step] || null;
}

function photoSlotsFor(booking, charges) {
  const checkIn = booking?.guestCheckInPhotos || booking?.hostCheckInPhotos || [];
  const returned = booking?.guestReturnPhotos || booking?.hostReturnPhotos || [];
  const start = booking?.guestCheckInReadings || booking?.hostCheckInReadings || {};
  const end = booking?.guestReturnReadings || booking?.hostReturnReadings || {};
  const slots = [
    { label: 'Odometer', sub: `Pickup${start.odometerKm ? ` · ${Number(start.odometerKm).toLocaleString('en-CA')} km` : ''}`, uri: asUri(photoAt(checkIn, 7)) },
    { label: 'Odometer', sub: `Return${end.odometerKm ? ` · ${Number(end.odometerKm).toLocaleString('en-CA')} km` : ''}`, uri: asUri(photoAt(returned, 7)) },
    { label: 'Fuel gauge', sub: `Pickup${start.fuel ? ` · ${start.fuel}` : ''}`, uri: asUri(photoAt(checkIn, 6)) },
    { label: 'Fuel gauge', sub: `Return${end.fuel ? ` · ${end.fuel}` : ''}`, uri: asUri(photoAt(returned, 6)) },
  ].filter((slot) => slot.uri);
  (charges.items || []).forEach((item) => {
    (item.photoUris || []).forEach((uri) => {
      slots.push({ label: item.label || 'Photo', sub: 'Sent with the charge', uri: asUri(uri) });
    });
  });
  return slots;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 20, gap: 12 },
  kicker: { fontFamily: fonts.bold, fontSize: 13 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  lead: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  detail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  hairline: { height: 1 },
  section: { fontFamily: fonts.heavy, fontSize: 17 },
  photo: { width: '100%', height: 160, borderRadius: 12 },
  fine: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, gap: 8 },
});
