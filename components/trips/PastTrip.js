import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import ServerPhoto from './ServerPhoto';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../ui/Button';
import { fonts, palette, shadow, useThemeColors } from '../../constants/theme';
import { openCrispChat } from '../../services/crispChat';
import { listingFromBookingSnapshot } from '../../utils/bookingListing';
import { navigateToUserProfile, navigateToVehicleDetail } from '../../utils/navigateRootStack';
import { rideTimeZone, tripWallDate } from '../../utils/tripLocalDate';
import { formatZoneWhen } from '../../utils/guestPickupTimes';
import { afterTripGuestLines, guestTripLines, moneyLabel } from '../../utils/tripQuote';
import { displayTitle, modelName, personName, tripPhoto } from '../../utils/tripsList';
import { backFromTrip } from '../../utils/tripNavigation';
import { formatAddressLine } from '../../utils/formatAddress';
import { extraName } from '../../utils/extraName';
import { listPaymentMethods } from '../../services/paymentsApi';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FUEL = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'Full' };

function agreementLine(booking, host) {
  const hostSigned = booking?.hostAgreementSignedAt || booking?.hostCheckedInAt || (booking?.hostCheckInPhotos || []).length;
  if (hostSigned) return `Signed by you and ${host}`;
  if (booking?.hostTermsAcceptedAt) return `Signed by you · ${host} accepted the terms`;
  return 'Signed by you';
}

function cents(value) {
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n)) return '';
  return `$${n.toFixed(2)}`;
}

function km(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n).toLocaleString('en-CA') : '';
}

function clock(ms, timeZone) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '';
  const when = formatZoneWhen(value, timeZone);
  return `${when.monthShort} ${when.day} at ${when.time}`;
}

function booked(booking, which) {
  const wall = tripWallDate(booking.bookingDates, which, booking.listingSnapshot);
  if (!wall) return '';
  const time = (which === 'end' ? booking.bookingDates?.endTime : booking.bookingDates?.startTime) || '';
  const day = `${MONTHS[wall.m - 1]} ${wall.d}`;
  return time ? `${day} at ${time}` : day;
}

function range(booking) {
  const start = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  const end = tripWallDate(booking.bookingDates, 'end', booking.listingSnapshot);
  if (!start || !end) return '';
  if (start.y === end.y && start.m === end.m) return `${MONTHS[start.m - 1]} ${start.d} – ${end.d}`;
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

function mergedReading(guest, host) {
  const primary = guest && typeof guest === 'object' ? guest : {};
  const fallback = host && typeof host === 'object' ? host : {};
  return {
    ...fallback,
    ...primary,
    at: primary.at || fallback.at,
    odometerKm: primary.odometerKm ?? fallback.odometerKm,
    fuel: primary.fuel || fallback.fuel,
  };
}

function lateLine(actual, due, chargedLate) {
  if (!actual || !due) return '';
  const late = actual - due;
  if (late < 30 * 60 * 1000) return 'On time';
  if (!chargedLate) return '';
  const mins = Math.round(late / 60000);
  if (mins < 60) return `${mins} min late`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest ? `${hours} h ${rest} min late` : `${hours} h late`;
}

function includedKm(booking, days) {
  const extras = Array.isArray(booking.extras) ? booking.extras : [];
  const unlimited = extras.some((extra) => /unlimited/i.test(`${extra.key || ''} ${extra.label || extra.name || ''}`))
    || /unlimited/i.test(String(booking.listingSnapshot?.dailyKm || booking.pricing?.kmIncludedLabel || ''));
  if (unlimited) return null;
  // The ride's allowance times the trip's days now: the saved label is the booking-time figure and goes stale.
  const daily = String(booking.listingSnapshot?.dailyKm || '').match(/(\d[\d,]*)/);
  if (daily) return Number(daily[1].replace(/,/g, '')) * days;
  const fromLabel = String(booking.pricing?.kmIncludedLabel || '').match(/(\d[\d,]*)/);
  return fromLabel ? Number(fromLabel[1].replace(/,/g, '')) : null;
}

export default function PastTrip({ booking, navigation, part }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const scroller = useRef(null);
  const zone = rideTimeZone(booking.bookingDates, booking.listingSnapshot);
  const host = personName(booking, 'host');
  const cover = tripPhoto(booking);
  const startRead = mergedReading(booking.guestCheckInReadings, booking.hostCheckInReadings);
  const endRead = mergedReading(booking.guestReturnReadings, booking.hostReturnReadings);
  const startKm = Number(startRead.odometerKm);
  const endKm = Number(endRead.odometerKm);
  const hasReadings = Number.isFinite(startKm) && Number.isFinite(endKm);
  const driven = hasReadings ? Math.max(0, Math.round(endKm - startKm)) : null;
  const days = Math.max(1, Math.round(Number(booking.pricing?.tripDays) || 1));
  const included = includedKm(booking, days);
  const extra = driven != null && included != null ? Math.max(0, driven - included) : 0;
  const checkInPhotos = Array.isArray(booking.guestCheckInPhotos) ? booking.guestCheckInPhotos : [];
  const returnPhotos = Array.isArray(booking.guestReturnPhotos) ? booking.guestReturnPhotos : [];
  const review = booking.guestReview;
  const tripNo = `RYR-${String(booking.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`;
  const due = Number(booking.bookingDates?.end);
  const returnedAt = Number(endRead.at);
  const pickedAt = Number(startRead.at);
  const fuelOut = FUEL[startRead.fuel];
  const fuelIn = FUEL[endRead.fuel];
  const hasFuel = Boolean(fuelOut || fuelIn);
  const charges = booking.afterTripCharges;
  const chargeItems = Array.isArray(charges?.items) ? charges.items : [];
  const card = booking.selectedPaymentMethod || {};
  const [savedCard, setSavedCard] = useState(null);
  const last4 = card.last4 || card.card?.last4 || savedCard?.last4;
  const brand = String(card.brand || card.card?.brand || savedCard?.brand || 'Card');
  const cardName = last4 ? `${brand.charAt(0).toUpperCase()}${brand.slice(1)} ending ${last4}` : 'Card';
  const paidAt = clock(booking.paymentCapturedAt || booking.lifecycle?.paymentCapturedAt || booking.createdAt, zone).split(' at ')[0];
  const tripReceipt = guestTripLines(booking);
  const lines = [...tripReceipt.lines, ...extraLines(booking)];
  const chargeLines = afterTripGuestLines(charges);
  const chargeDeclined = String(charges?.status || '') === 'declined';
  const chargedLate = chargeItems.some((item) => /late/i.test(`${item.type || ''} ${item.label || ''}`));
  const breakdown = booking.breakdownHold && !booking.breakdownHold.decision;

  useEffect(() => {
    const known = card.last4 || card.card?.last4;
    if (known || !card.id) return undefined;
    let live = true;
    listPaymentMethods()
      .then((rows) => {
        if (!live) return;
        const match = (Array.isArray(rows) ? rows : []).find((item) => item?.id && item.id === card.id);
        if (match) setSavedCard(match);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [card.id, card.last4, card.card?.last4]);

  useEffect(() => {
    const y = part === 'bottom' ? 1400 : part === 'middle' ? 700 : 0;
    if (!y) return undefined;
    const timer = setTimeout(() => scroller.current?.scrollTo({ y, animated: false }), 400);
    return () => clearTimeout(timer);
  }, [part]);

  const again = () => {
    const listing = listingFromBookingSnapshot(booking);
    if (listing) navigateToVehicleDetail(navigation, listing);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView ref={scroller} contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          {cover ? (
            <Image source={{ uri: cover }} style={styles.heroImage} />
          ) : (
            <View style={[styles.heroImage, styles.placeholder, { backgroundColor: colors.fill }]}>
              <Ionicons name="car-sport" size={64} color={palette.teal} />
            </View>
          )}
          <Pressable accessibilityLabel="Back" onPress={() => backFromTrip(navigation)} style={[styles.back, { top: insets.top + 8 }]}>
            <Ionicons name="chevron-back" size={22} color={palette.nightRoad} />
          </Pressable>
        </View>
        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.chip, { backgroundColor: breakdown ? palette.yellow : colors.fill }]}>
            <Text style={[styles.chipLabel, breakdown ? { color: palette.nightRoad } : null]}>
              {breakdown ? 'Breakdown reported' : 'Completed'}
            </Text>
          </View>
          {breakdown ? (
            <Text style={[styles.detail, { color: colors.textSecondary }]}>
              You reported a breakdown · support is reviewing a refund
            </Text>
          ) : null}
          <Text style={[styles.title, { color: colors.text }]}>{displayTitle(booking)}</Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {`${range(booking)} · ${days} day${days === 1 ? '' : 's'} · ${host} · Trip #${tripNo}`}
          </Text>

          {chargeDeclined ? (
            <View style={[styles.card, shadow.card, { backgroundColor: colors.warningTint || palette.yellow }]}>
              <Text style={[styles.rowTitle, { color: colors.text }]}>
                {`Payment needed · ${moneyLabel((Number(charges?.guestCents) || 0) / 100)}`}
              </Text>
              <Button label="Pay now" onPress={() => navigation.navigate('GuestAfterTripChargesScreen', { bookingId: booking.id })} />
            </View>
          ) : null}

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <View style={styles.reviewRow}>
              <Ionicons name="star" size={22} color={palette.yellow} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {review?.rating ? `You rated ${review.rating}` : `How was the ${modelName(booking)}?`}
                </Text>
                <Text style={[styles.detail, { color: colors.textSecondary }]}>
                  {review?.text || `Your review helps other guests and ${host}.`}
                </Text>
              </View>
            </View>
            {review?.rating ? null : (
              <Button label="Leave a review" onPress={() => navigation.navigate('GuestHostReviewScreen', { bookingId: booking.id })} />
            )}
          </View>

          <Text style={[styles.section, { color: colors.text }]}>Trip summary</Text>
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <IconRow icon="time-outline" title="Picked up" detail={clock(pickedAt, zone) || booked(booking, 'start')} sub={formatAddressLine(booking.pickupAddress)} />
            <IconRow
              icon="flag-outline"
              title="Returned"
              detail={[clock(returnedAt, zone) || booked(booking, 'end'), returnedAt ? lateLine(returnedAt, due, chargedLate) : ''].filter(Boolean).join(' · ')}
            />
            {hasReadings ? (
              <IconRow
                icon="speedometer-outline"
                title="Driven"
                detail={`${driven.toLocaleString('en-CA')} km`}
                sub={included == null
                  ? `${km(startKm)} → ${km(endKm)} km · Unlimited`
                  : `${km(startKm)} → ${km(endKm)} km · ${included.toLocaleString('en-CA')} included${extra ? `, ${extra.toLocaleString('en-CA')} extra` : ''}`}
              />
            ) : null}
            {hasFuel ? (
              <IconRow icon="flash-outline" title="Fuel" detail={`Picked up ${fuelOut || '—'} · returned ${fuelIn || '—'}`} />
            ) : null}
          </View>

          <Text style={[styles.section, { color: colors.text }]}>Receipt</Text>
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            {lines.map((line) => (
              <View key={line.label} style={styles.money}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>{line.label}</Text>
                  {line.detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{line.detail}</Text> : null}
                </View>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{line.amount}</Text>
              </View>
            ))}
            <View style={styles.money}>
              <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>{paidAt ? `Paid ${paidAt}` : 'Paid'}</Text>
              <Text style={[styles.rowTitle, { color: colors.text }]}>{moneyLabel(tripReceipt.total)}</Text>
            </View>
            <Text style={[styles.detail, { color: colors.textSecondary, marginTop: -6 }]}>{cardName}</Text>
            {chargeLines.length > 0 && charges?.status !== 'none' ? (
              <View style={{ gap: 8, marginTop: 8 }}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {chargeDeclined ? 'Payment failed — update your card' : `After-trip charges from ${host}`}
                </Text>
                {chargeLines.map((item) => (
                  <View key={item.label} style={styles.money}>
                    <Text style={[styles.detail, { color: colors.text, flex: 1 }]}>{item.label}</Text>
                    <Text style={[styles.detail, { color: colors.text }]}>{moneyLabel(item.amount)}</Text>
                  </View>
                ))}
                <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
                <View style={styles.money}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>{chargeDeclined ? 'Not paid' : 'Total'}</Text>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {chargeDeclined
                      ? moneyLabel((Number(charges.guestCents) || 0) / 100)
                      : moneyLabel(tripReceipt.total + (Number(charges.guestCents) || 0) / 100)}
                  </Text>
                </View>
                {chargeDeclined ? (
                  <>
                    <Button label="Pay now" onPress={() => navigation.navigate('GuestAfterTripChargesScreen', { bookingId: booking.id })} />
                    <Button label="Change card" variant="secondary" onPress={() => navigation.navigate('PaymentInformationScreen')} />
                  </>
                ) : (
                  <Text style={styles.link} onPress={() => navigation.navigate('GuestAfterTripChargesScreen', { bookingId: booking.id })}>See the after-trip charges</Text>
                )}
              </View>
            ) : null}
          </View>

          {checkInPhotos.length || returnPhotos.length ? (
            <>
              <Text style={[styles.section, { color: colors.text }]}>Photos</Text>
              <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
                {checkInPhotos.length ? <PhotoRow title="Check-in" photos={checkInPhotos} when={clock(pickedAt, zone)} /> : null}
                {returnPhotos.length ? <PhotoRow title="Return" photos={returnPhotos} when={clock(returnedAt, zone)} /> : null}
              </View>
            </>
          ) : null}

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <LinkRow
              icon="document-text-outline"
              title="Rental agreement"
              detail={agreementLine(booking, host)}
              onPress={() => navigation.navigate('CompletedRentalAgreementScreen', { bookingId: booking.id })}
            />
            <LinkRow
              icon="person-outline"
              title={host}
              detail="Your host"
              onPress={() => navigateToUserProfile(navigation, {
                profileUser: { userId: booking.hostUserId || null, displayName: host, photoUri: booking.listingSnapshot?.hostPhotoUri || null },
              })}
            />
            <LinkRow
              icon="help-circle-outline"
              title="Get help with this trip"
              detail="Charges, damage or something you left behind"
              onPress={() => openCrispChat({ topic: 'trip', note: `Trip ${tripNo} · Get help` })}
            />
          </View>
          <Button label="Book this ride again" onPress={again} />
        </View>
      </ScrollView>
    </View>
  );
}

function extraLines(booking) {
  const pricing = booking.pricing || {};
  const lines = [];
  const seen = new Set();
  const extras = [
    ...(Array.isArray(pricing.selectedExtras) ? pricing.selectedExtras : []),
    ...(Array.isArray(booking.extras) ? booking.extras : []),
  ];
  extras.forEach((extra) => {
    const amount = Number(extra.amount);
    if (!(amount > 0)) return;
    const label = extraName(extra);
    if (seen.has(label)) return;
    seen.add(label);
    lines.push({ label, amount: cents(amount) });
  });
  [
    ['unlimitedKmFee', 'kms'],
    ['prepaidFuelFee', 'fuel'],
    ['prepaidCleanFee', 'clean'],
    ['selectedDeliveryFee', 'delivery'],
  ].forEach(([field, key]) => {
    const amount = Number(pricing[field]);
    const label = extraName(key);
    if (!(amount > 0) || seen.has(label)) return;
    seen.add(label);
    lines.push({ label, amount: cents(amount) });
  });
  if (Number(booking.deliveryFee || pricing.deliveryFee) > 0 && !seen.has('Delivery')) {
    lines.push({ label: 'Delivery', amount: cents(Number(booking.deliveryFee || pricing.deliveryFee)) });
  }
  return lines;
}

function IconRow({ icon, title, detail, sub }) {
  const colors = useThemeColors();
  return (
    <View style={styles.iconRow}>
      <Ionicons name={icon} size={22} color={palette.teal} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.kicker, { color: colors.textSecondary }]}>{title}</Text>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{detail}</Text>
        {sub ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{sub}</Text> : null}
      </View>
    </View>
  );
}

function PhotoRow({ title, photos, when }) {
  const colors = useThemeColors();
  const shown = photos.slice(0, 3);
  const more = photos.length - shown.length;
  return (
    <View style={{ gap: 8 }}>
      <Text style={[styles.rowTitle, { color: colors.text }]}>{title}{when ? ` · ${when}` : ''}</Text>
      <View style={styles.thumbs}>
        {shown.map((uri) => <ServerPhoto key={String(uri)} uri={uri} style={styles.thumb} />)}
        {more > 0 ? <Text style={[styles.more, { color: colors.textSecondary }]}>+{more}</Text> : null}
      </View>
    </View>
  );
}

function LinkRow({ icon, title, detail, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable onPress={onPress} style={styles.iconRow}>
      <Ionicons name={icon} size={22} color={palette.teal} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hero: { height: 250 },
  heroImage: { width: '100%', height: '100%' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  back: {
    position: 'absolute',
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(254,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: -24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 14,
  },
  chip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 13, color: palette.teal },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  meta: { fontFamily: fonts.semibold, fontSize: 14, marginTop: -8 },
  section: { fontFamily: fonts.heavy, fontSize: 18, marginTop: 4 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  reviewRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  iconRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  kicker: { fontFamily: fonts.bold, fontSize: 12 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 16 },
  detail: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  money: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
  hairline: { height: 1 },
  link: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal },
  thumbs: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  thumb: { width: 72, height: 56, borderRadius: 12 },
  more: { fontFamily: fonts.heavy, fontSize: 14 },
});
