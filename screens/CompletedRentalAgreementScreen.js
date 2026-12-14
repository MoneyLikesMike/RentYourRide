import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from '../components/ui/ScreenHeader';
import ServerPhoto from '../components/trips/ServerPhoto';
import { fonts, palette, shadow, useThemeColors } from '../constants/theme';
import { GUEST_RENTAL_ACKNOWLEDGMENT_TERMS } from '../constants/guestRentalAcknowledgmentTerms';
import useTripBooking from '../components/trips/useTripBooking';
import { displayTitle } from '../utils/tripsList';
import { backFromTrip } from '../utils/tripNavigation';
import { formatAddressLine } from '../utils/formatAddress';
import { tripWallDate } from '../utils/tripLocalDate';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function when(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(n));
}

function photosOf(booking, key) {
  const list = booking?.[key];
  return Array.isArray(list) ? list : [];
}

function tripNo(booking) {
  const id = String(booking?.id || '').replace(/-/g, '');
  return id ? `RYR-${id.slice(0, 4).toUpperCase()}` : '';
}

function colourOf(snap) {
  const data = snap?.vehicleData || {};
  return snap?.color || snap?.colour || data.color || data.colour || '';
}

function whenLine(bookingDates, listing, which) {
  const wall = tripWallDate(bookingDates, which, listing);
  if (!wall) return '';
  const time = (which === 'end' ? bookingDates?.endTime : bookingDates?.startTime) || '';
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(wall.y, wall.m - 1, wall.d)),
  );
  const date = `${weekday}, ${MONTHS[wall.m - 1]} ${wall.d}`;
  return time ? `${date} at ${time}` : date;
}

function kmIncluded(booking) {
  const label = booking?.pricing?.kmIncludedLabel;
  if (/unlimited/i.test(String(label || ''))) return 'Unlimited kilometres';
  const daily = Number(String(booking?.listingSnapshot?.dailyKm || '').replace(/[^\d.]/g, ''));
  const days = Number(booking?.pricing?.tripDays || 1);
  if (daily > 0) return `${daily * days} km included`;
  if (label) return /included/i.test(label) ? label : `${label} included`;
  return 'Unlimited kilometres';
}

function extraLine(booking) {
  const extras = Array.isArray(booking?.extras) ? booking.extras : [];
  const names = extras.map((item) => item?.label || item?.name).filter(Boolean);
  return names.length ? names.join(', ') : 'None';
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

function Field({ label, value, detail, verified }) {
  const colors = useThemeColors();
  if (!value && !detail) return null;
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      {value ? <Text style={[styles.fieldValue, { color: colors.text }]}>{value}</Text> : null}
      {detail ? <Text style={[styles.fieldDetail, { color: colors.textSecondary }]}>{detail}</Text> : null}
      {verified ? <Text style={[styles.verified, { color: palette.teal }]}>Licence verified</Text> : null}
    </View>
  );
}

export default function CompletedRentalAgreementScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId } = route.params || {};
  const booking = useTripBooking(bookingId);
  const snap = booking?.listingSnapshot || {};
  const guestPhotos = photosOf(booking, 'guestCheckInPhotos');
  const hostPhotos = photosOf(booking, 'hostCheckInPhotos');
  const guestReturn = photosOf(booking, 'guestReturnPhotos');
  const hostReturn = photosOf(booking, 'hostReturnPhotos');
  const guestIn = booking?.guestCheckInReadings;
  const fuel = guestIn?.fuel || booking?.hostCheckInReadings?.fuel || '';
  const shown = (guestPhotos.length ? guestPhotos : hostPhotos).slice(0, 10);
  const place = formatAddressLine(booking?.pickupAddress || snap.pickupAddress || snap.city);
  const returnPlace = formatAddressLine(booking?.dropoffAddress) || place;

  const guestCheck = booking?.guestAgreementSignedAt
    ? `Signed "${booking.guestAgreementSignerName || ''}", ${when(booking.guestAgreementSignedAt)} · ${guestPhotos.length || guestIn?.photoCount || 0} photos`
    : "Didn't do check-in — the guest's photos are the record.";
  const hostCheck = booking?.hostCheckedInAt || hostPhotos.length
    ? `${when(booking.hostCheckedInAt)} · ${hostPhotos.length || booking?.hostCheckInReadings?.photoCount || 0} photos`
    : "Didn't do check-in — the guest's photos are the record.";

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Full agreement" onBack={() => backFromTrip(navigation)} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 32, gap: 14 }}>
        <Text style={[styles.title, { color: colors.text }]}>Rental agreement</Text>
        {!booking ? <Text style={{ color: colors.textSecondary }}>This trip is not on this phone yet.</Text> : null}
        {booking ? (
          <>
            <Text style={[styles.tripNo, { color: colors.textSecondary }]}>{`Trip #${tripNo(booking)}`}</Text>
            <Card title="The people">
              <Field label="Host" value={snap.hostName || 'Host'} verified />
              <Field label="Guest" value={booking.guestName || 'Guest'} verified={!!booking.guestLicenseVerified} />
            </Card>
            <Card title="The ride">
              <Field label="Vehicle" value={displayTitle(booking)} />
              <Field label="Plate" value={snap.licensePlate || '—'} />
              <Field label="Colour" value={colourOf(snap) || '—'} />
            </Card>
            <Card title="The trip">
              <Field label="Pickup" value={whenLine(booking.bookingDates, snap, 'start')} detail={place} />
              <Field label="Return" value={whenLine(booking.bookingDates, snap, 'end')} detail={returnPlace} />
              <Field label="Km included" value={kmIncluded(booking)} />
              <Field label="Extras" value={extraLine(booking)} />
            </Card>
            <Text style={[styles.section, { color: colors.text }]}>
              {`Condition at check-in${shown.length ? ` · ${shown.length} photos` : ''}`}
            </Text>
            <View style={styles.photos}>
              {shown.map((uri) => (
                <ServerPhoto key={String(uri)} uri={uri} style={[styles.thumb, { backgroundColor: colors.fill }]} />
              ))}
            </View>
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              {guestIn ? `Odometer ${Number(guestIn.odometerKm).toLocaleString('en-CA')} km · Fuel ${fuel}` : 'No readings yet'}
            </Text>
            {booking.guestCheckInDamageNotes ? <Text style={[styles.meta, { color: colors.text }]}>{booking.guestCheckInDamageNotes}</Text> : null}
            <Text style={[styles.section, { color: colors.text }]}>Your acknowledgment and terms</Text>
            <Text style={[styles.terms, { color: colors.textSecondary }]}>{GUEST_RENTAL_ACKNOWLEDGMENT_TERMS}</Text>
            <Text style={[styles.section, { color: colors.text }]}>Agreement record</Text>
            <View style={[styles.table, shadow.card, { backgroundColor: colors.surface }]}>
              <Text style={[styles.head, { color: colors.textSecondary }]}>Accepted terms · Check-in · Return</Text>
              <Text style={[styles.person, { color: colors.text }]}>Guest</Text>
              <Text style={[styles.cell, { color: colors.textSecondary }]}>
                {when(booking.guestTermsAcceptedAt) || '—'} (at booking)
              </Text>
              <Text style={[styles.cell, { color: colors.textSecondary }]}>{guestCheck}</Text>
              <Text style={[styles.cell, { color: colors.textSecondary }]}>
                {booking.guestCheckedOutAt ? `${when(booking.guestCheckedOutAt)} · ${guestReturn.length} photos` : '—'}
              </Text>
              <Text style={[styles.person, { color: colors.text }]}>Host</Text>
              <Text style={[styles.cell, { color: colors.textSecondary }]}>
                {when(booking.hostTermsAcceptedAt) || '—'} ({booking.hostTermsAcceptedVia === 'instant_book' ? 'instant book' : 'accepted request'})
              </Text>
              <Text style={[styles.cell, { color: colors.textSecondary }]}>{hostCheck}</Text>
              <Text style={[styles.cell, { color: colors.textSecondary }]}>
                {booking.hostCheckoutTripEndedAt ? `${when(booking.hostCheckoutTripEndedAt)} · ${hostReturn.length} photos` : '—'}
              </Text>
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  tripNo: { fontFamily: fonts.semibold, fontSize: 14, marginTop: -8 },
  section: { fontFamily: fonts.heavy, fontSize: 16, marginTop: 8 },
  meta: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  terms: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  cardTitle: { fontFamily: fonts.heavy, fontSize: 17 },
  field: { gap: 2 },
  fieldLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  fieldValue: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 21 },
  fieldDetail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  verified: { fontFamily: fonts.bold, fontSize: 13 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 64, height: 64, borderRadius: 12 },
  table: { borderRadius: 22, padding: 16, gap: 4 },
  head: { fontFamily: fonts.semibold, fontSize: 12, marginBottom: 6 },
  person: { fontFamily: fonts.heavy, fontSize: 15, marginTop: 8 },
  cell: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
});
