import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { cancelBookingPreview } from '../services/bookingsApi';
import { displayTitle, formatMoney } from '../utils/tripsList';
import { formatTripRangeShort } from '../utils/tripLocalDate';

const REASONS = ['Plans changed', 'Found another ride', 'Booked by mistake', 'Other'];
const POLICY = 'https://app.rentyourride.ca/terms-conditions?section=cancelation';

/** Guest cancel. Same cancel call, with an optional reason. */
export default function CancelTripScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const { cancelGuestBooking } = useGuestBookings();
  const [reason, setReason] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refundPreview, setRefundPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(!preview);
  const paid = Number(booking?.pricing?.grandTotal);
  const card = booking?.selectedPaymentMethod || {};
  const last4 = card.last4 || card.card?.last4;

  useEffect(() => {
    if (preview || !bookingId) {
      setPreviewLoading(false);
      return undefined;
    }
    let cancelled = false;
    setPreviewLoading(true);
    cancelBookingPreview(bookingId)
      .then((data) => {
        if (!cancelled) setRefundPreview(data);
      })
      .catch(() => {
        if (!cancelled) setRefundPreview(null);
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId, preview]);

  const refundDollars =
    refundPreview && Number.isFinite(Number(refundPreview.refundDollars))
      ? Number(refundPreview.refundDollars)
      : refundPreview && Number.isFinite(Number(refundPreview.refundCents))
        ? Number(refundPreview.refundCents) / 100
        : null;
  const keptDollars =
    refundPreview && Number.isFinite(Number(refundPreview.keptGuestDollars))
      ? Number(refundPreview.keptGuestDollars)
      : refundPreview && Number.isFinite(Number(refundPreview.keptGuestCents))
        ? Number(refundPreview.keptGuestCents) / 100
        : null;

  const confirm = async () => {
    if (preview) {
      navigation.replace('TripCancelledScreen', { bookingId, preview: true });
      return;
    }
    setBusy(true);
    setError('');
    try {
      await cancelGuestBooking(bookingId, reason);
      navigation.replace('TripCancelledScreen', {
        bookingId,
        paid,
        refund: refundDollars,
      });
    } catch (err) {
      setError(err?.message || 'Could not cancel this trip.');
      setBusy(false);
    }
  };

  const refundLabel =
    previewLoading
      ? '…'
      : refundDollars == null
        ? 'per the cancellation policy'
        : refundDollars > 0
          ? `You'll get ${formatMoney(refundDollars)} back`
          : 'No refund';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 140 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Cancel this trip?</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>
          {booking ? `${displayTitle(booking)} · ${formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)}` : 'This trip'}
        </Text>
        <Text style={[styles.label, { color: colors.text }]}>What changed? (optional)</Text>
        <View style={styles.reasons}>
          {REASONS.map((item) => {
            const on = reason === item;
            return (
              <Pressable
                key={item}
                onPress={() => setReason(on ? null : item)}
                style={[styles.chip, { backgroundColor: on ? colors.dark : colors.fill }]}
              >
                <Text style={[styles.chipLabel, { color: on ? colors.onDark : colors.text }]}>{item}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.card, { backgroundColor: colors.fill }]}>
          <Row label="You paid" value={Number.isFinite(paid) ? formatMoney(paid) : '—'} />
          <Row label="Refund" value={refundLabel} />
          {keptDollars != null && keptDollars > 0 ? (
            <Row label="Kept" value={formatMoney(keptDollars)} />
          ) : null}
          {refundPreview?.reason ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>{refundPreview.reason}</Text>
          ) : null}
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            {last4 ? `Back to the card ending ${last4}.` : 'Back to the card you paid with.'}
          </Text>
          {Number(refundPreview?.creditRefundDollars) > 0 ? (
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              {formatMoney(Number(refundPreview.creditRefundDollars))} travel credit returns to your account.
            </Text>
          ) : null}
          <Pressable onPress={() => Linking.openURL(POLICY).catch(() => {})}>
            <Text style={styles.link}>Cancellation policy</Text>
          </Pressable>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 12, backgroundColor: colors.background }]}>
        <Button label="Cancel trip" variant="danger" onPress={confirm} loading={busy} />
        <Button label="Keep my trip" variant="secondary" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}

function Row({ label, value }) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.rowValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 20, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  sub: { fontFamily: fonts.semibold, fontSize: 15 },
  label: { fontFamily: fonts.heavy, fontSize: 16, marginTop: 8 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: radius.button, paddingHorizontal: 14, paddingVertical: 10 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  card: { borderRadius: 20, padding: 16, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  rowLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  rowValue: { fontFamily: fonts.heavy, fontSize: 15, flexShrink: 1, textAlign: 'right' },
  hint: { fontFamily: fonts.regular, fontSize: 14 },
  link: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal },
  error: { fontFamily: fonts.semibold, color: '#B4471A' },
  footer: { position: 'absolute', left: 20, right: 20, bottom: 0, gap: 10 },
});
