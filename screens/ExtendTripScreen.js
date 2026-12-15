import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ReceiptLines from '../components/ui/ReceiptLines';
import ApplePayCheckoutButton from '../components/ApplePayCheckoutButton';
import useTripBooking from '../components/trips/useTripBooking';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';
import { fonts, palette, useThemeColors } from '../constants/theme';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { useApplePayCheckout } from '../hooks/useApplePayCheckout';
import { isApplePayConfigured } from '../constants/stripe';
import * as bookingsApi from '../services/bookingsApi';
import * as paymentsApi from '../services/paymentsApi';
import { formatMoney, personName } from '../utils/tripsList';
import { formatReturnClock } from '../utils/tripLocalDate';
import { formatPaymentMethodLabel } from '../utils/walletLabels';
import { openCardDeclined } from './CardDeclinedScreen';

const DAY = 24 * 60 * 60 * 1000;

/** Extend sheet. Same quote and request calls as before. */
export default function ExtendTripScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const { refreshBookingsFromApi } = useGuestBookings();
  const [days, setDays] = useState(() => Math.max(1, Number(route.params?.days) || 1));
  const [quote, setQuote] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [walletOpen, setWalletOpen] = useState(false);
  const [applePayLoading, setApplePayLoading] = useState(false);
  const [walletLabel, setWalletLabel] = useState('');
  const { supported: applePaySupported, savePaymentMethod } = useApplePayCheckout();
  const showApplePay =
    Platform.OS === 'ios' && isApplePayConfigured() && applePaySupported;

  const pendingExtension = booking?.status === 'extension_pending';
  const currentEnd = Number(booking?.bookingDates?.end || 0);
  const newEnd = currentEnd + days * DAY;
  const previewDates = booking
    ? { ...booking.bookingDates, end: newEnd, endDate: undefined, endTime: undefined }
    : null;

  useEffect(() => {
    if (pendingExtension || !bookingId || !currentEnd || preview || days < 1) {
      if (preview) setQuote(exampleQuote(days));
      setLoading(false);
      return undefined;
    }
    let live = true;
    setLoading(true);
    setError('');
    bookingsApi.quoteExtension(bookingId, currentEnd + days * DAY)
      .then((next) => {
        if (!live) return;
        setQuote(next);
        const max = Number(next?.maxExtraDays);
        if (Number.isFinite(max) && max < 1) setDays(0);
        else if (Number.isFinite(max) && days > max) setDays(max);
      })
      .catch((err) => { if (live) setError(err?.message || 'Could not price this extension.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [bookingId, currentEnd, days, preview, pendingExtension]);

  const submit = async () => {
    if (noRoom || days < 1) return;
    const total = Number(quote?.grandTotal ?? 0);
    if (preview) {
      navigation.replace('ExtensionResultScreen', {
        bookingId, outcome: 'requested', days, amount: total, newEndMs: newEnd,
      });
      return;
    }
    setSubmitting(true);
    try {
      await bookingsApi.requestExtension(bookingId, { newEndMs: newEnd });
      await refreshBookingsFromApi?.();
      navigation.replace('ExtensionResultScreen', {
        bookingId,
        outcome: 'requested',
        days,
        amount: total,
        newEndMs: newEnd,
      });
    } catch (err) {
      if (!openCardDeclined(navigation, err)) setError(err?.message || 'Could not request the extension.');
    } finally {
      setSubmitting(false);
    }
  };

  const until = previewDates
    ? formatReturnClock(previewDates, booking.listingSnapshot)
    : 'the new return time';
  const shortUntil = until.replace(':00', '');
  const maxDays = Number(quote?.maxExtraDays);
  const noRoom = quote?.available === false || (Number.isFinite(maxDays) && maxDays < 1);
  const atMax = noRoom || (Number.isFinite(maxDays) && days >= maxDays);
  const shownDays = noRoom ? 0 : days;
  const priced = !noRoom && Number(quote?.baseTripSubtotal) > 0;
  const host = personName(booking, 'host');
  const card = booking?.selectedPaymentMethod || {};
  const cardName =
    walletLabel ||
    formatPaymentMethodLabel({
      brand: card.brand || card.card?.brand,
      last4: card.last4 || card.card?.last4,
      walletType: card.walletType,
    }) ||
    'your card';
  const total = Number(quote?.grandTotal);
  const lines = receiptLines(quote);

  const addApplePayForExtension = async () => {
    if (applePayLoading || preview || !bookingId) return;
    setApplePayLoading(true);
    setError('');
    try {
      const method = await savePaymentMethod({
        amountDollars: Number.isFinite(total) ? total : 0,
        deferredPaymentDateMs:
          Number(booking?.replyDeadline) > 0
            ? Number(booking.replyDeadline)
            : Date.now() + 8 * 60 * 60 * 1000,
      });
      await paymentsApi.updateBookingPaymentMethod(bookingId, method.id);
      setWalletLabel(method.label || formatPaymentMethodLabel(method));
      setWalletOpen(false);
      await refreshBookingsFromApi?.();
    } catch (err) {
      setError(err?.message || 'Could not switch payment method.');
    } finally {
      setApplePayLoading(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Pressable style={styles.dim} onPress={() => navigation.goBack()} />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.grabber, { backgroundColor: colors.separator }]} />
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Need it longer?</Text>
            {noRoom ? null : (
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                Your host gets a request and can approve it in one tap.
              </Text>
            )}
          </View>
          <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} style={[styles.close, { backgroundColor: colors.fill }]}>
            <Ionicons name="close" size={20} color={colors.text} />
          </Pressable>
        </View>
        {pendingExtension ? (
          <Text style={[styles.body, { color: colors.text }]}>
            {`You already asked to extend this trip. Waiting for ${host}.`}
          </Text>
        ) : noRoom ? (
          <Text style={[styles.body, { color: colors.text }]}>
            You can't extend because your ride is booked right after your trip.
          </Text>
        ) : (
        <View style={[styles.stepper, { backgroundColor: colors.fill }]}>
          <Pressable
            accessibilityLabel="One day less"
            accessibilityState={{ disabled: noRoom || shownDays <= 1 }}
            disabled={noRoom || shownDays <= 1}
            onPress={() => setDays((n) => Math.max(1, n - 1))}
            style={[styles.minus, { borderColor: colors.separator, backgroundColor: colors.surface }, (noRoom || shownDays <= 1) && styles.dimmed]}
          >
            <Ionicons name="remove" size={20} color={colors.text} />
          </Pressable>
          <View style={styles.dayCopy}>
            <Text style={[styles.days, { color: colors.text }]}>{shownDays === 0 ? '0 days' : `+${shownDays} ${shownDays === 1 ? 'day' : 'days'}`}</Text>
            {noRoom ? null : <Text style={[styles.until, { color: colors.textSecondary }]}>New return: {shortUntil}</Text>}
          </View>
          <Pressable
            accessibilityLabel="One day more"
            accessibilityState={{ disabled: atMax }}
            disabled={atMax}
            onPress={() => setDays((n) => (atMax ? n : n + 1))}
            style={[styles.plus, atMax && styles.dimmed]}
          >
            <Ionicons name="add" size={20} color={palette.white} />
          </Pressable>
        </View>
        )}
        {quote?.limitLabel ? (
          <Text style={[styles.limit, { color: colors.textSecondary }]}>{quote.limitLabel}</Text>
        ) : null}
        {loading && !noRoom ? <ActivityIndicator color={palette.teal} /> : (
          <>
            {priced ? (
              <ReceiptLines
                lines={lines}
                total={Number.isFinite(total) ? { label: 'Total', amount: formatMoney(total) } : null}
              />
            ) : null}
            {priced ? (
              <View style={styles.cost}>
                <Text style={[styles.extraLabel, { color: colors.text }]}>Kilometres added</Text>
                <Text style={[styles.extraLabel, { color: colors.text }]}>{quote?.kmAddedLabel || 'Unlimited'}</Text>
              </View>
            ) : null}
            {priced ? (
              <View style={styles.cost}>
                <Text style={[styles.extraLabel, { color: colors.text }]}>New return</Text>
                <Text style={[styles.extraLabel, { color: colors.text }]}>{until}</Text>
              </View>
            ) : null}
          </>
        )}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label="Request extension"
          onPress={submit}
          loading={submitting}
          disabled={pendingExtension || noRoom || (loading && !preview) || (Number.isFinite(maxDays) && days > maxDays)}
        />
        {!noRoom && Number.isFinite(total) && total > 0 ? (
          <>
            <Text style={[styles.hold, { color: colors.textSecondary }]}>
              {`We'll hold ${formatMoney(total)} on ${cardName}. You're only charged if ${host} approves.`}
            </Text>
            {showApplePay && !preview ? (
              <>
                <Pressable onPress={() => setWalletOpen((v) => !v)}>
                  <Text style={[styles.hold, { color: palette.teal }]}>
                    {walletOpen ? 'Hide Apple Pay' : 'Use Apple Pay'}
                  </Text>
                </Pressable>
                {walletOpen ? (
                  <View style={{ gap: 8 }}>
                    <ApplePayCheckoutButton
                      variant="plain"
                      loading={applePayLoading}
                      disabled={applePayLoading || submitting}
                      onPress={addApplePayForExtension}
                    />
                  </View>
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'flex-end' },
  dim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(23,37,42,0.45)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 8, gap: 20 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: -6 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 29 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, marginTop: 8 },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, borderRadius: 20 },
  minus: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  plus: { width: 48, height: 48, borderRadius: 24, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' },
  dimmed: { opacity: 0.35 },
  dayCopy: { alignItems: 'center', flex: 1, paddingHorizontal: 8 },
  days: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  until: { fontFamily: fonts.bold, fontSize: 14, textAlign: 'center' },
  cost: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  costLabel: { fontFamily: fonts.heavy, fontSize: 17 },
  extraLabel: { fontFamily: fonts.semibold, fontSize: 15 },
  limit: { fontFamily: fonts.semibold, fontSize: 13, marginTop: -8 },
  hold: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  error: { fontFamily: fonts.semibold, fontSize: 14, color: palette.error },
});

function receiptLines(quote) {
  if (!quote) return [];
  const days = Number(quote.tripDays) || 1;
  const lines = [{
    label: `${formatMoney(Number(quote.pricePerDay))} × ${days} ${days === 1 ? 'day' : 'days'}`,
    amount: formatMoney(Number(quote.baseTripSubtotal)),
  }];
  if (Number(quote.tripDiscountSavings) > 0) {
    const kind = quote.appliesMonthlyDiscount ? 'Monthly' : 'Weekly';
    const pct = quote.appliesMonthlyDiscount ? quote.monthlyDiscountPct : quote.weeklyDiscountPct;
    lines.push({
      label: `${kind} discount (${quote.totalTripDays}-day trip, ${pct}%)`,
      amount: `−${formatMoney(Number(quote.tripDiscountSavings))}`,
    });
  }
  lines.push({ label: 'Trip fee (10%)', amount: formatMoney(Number(quote.tripFee)) });
  // Only after the return time and the grace period. grandTotal already includes this row.
  if (quote.lateExtensionApplies === true) {
    lines.push({
      label: POLICY_COPY.lateExtensionLine,
      amount: formatMoney(Number(quote.lateExtensionTotal)),
      detail: POLICY_COPY.lateExtensionNote,
    });
  }
  return lines;
}

/** The worked example: a 5-day trip extended at $58 with a 10% weekly discount. */
function exampleQuote(days) {
  const totalDays = 5 + days;
  const weekly = totalDays >= 7;
  const baseCents = 5800 * days;
  const discountCents = weekly ? Math.round(baseCents * 0.1) : 0;
  const discounted = baseCents - discountCents;
  const fee = Math.round(discounted * 0.1);
  return {
    pricePerDay: 58,
    tripDays: days,
    totalTripDays: totalDays,
    baseTripSubtotal: baseCents / 100,
    tripDiscountSavings: discountCents / 100,
    appliesWeeklyDiscount: weekly,
    weeklyDiscountPct: 10,
    tripFee: fee / 100,
    grandTotal: (discounted + fee) / 100,
    kmAddedLabel: `${200 * days} km`,
    limitLabel: null,
  };
}
