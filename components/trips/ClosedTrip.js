import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../ui/Button';
import { fonts, palette, shadow, useThemeColors } from '../../constants/theme';
import { openCrispChat } from '../../services/crispChat';
import { listPaymentMethods } from '../../services/paymentsApi';
import { listingFromBookingSnapshot } from '../../utils/bookingListing';
import { navigateInNearestStack, navigateToUserProfile, navigateToVehicleDetail } from '../../utils/navigateRootStack';
import { rideTimeZone, tripWallDate } from '../../utils/tripLocalDate';
import { guestTripLines, moneyLabel } from '../../utils/tripQuote';
import { extraName } from '../../utils/extraName';
import { hostCancellationEarnings, hostNoShowEarnings } from '../../utils/hostBookingEarnings';
import { payoutsAccountStatus } from '../../services/payoutsApi';
import { displayTitle, isClosedNoShow, mergedNote, personName, tripPhoto } from '../../utils/tripsList';
import { backFromTrip } from '../../utils/tripNavigation';
import ResultScreen from '../ui/ResultScreen';
import StateArt from '../states/StateArt';
import { useListings } from '../../context/ListingsContext';
import { searchAndOpenResults } from '../../utils/openRideSearch';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function noShowChargedDays(booking) {
  const kept = Number(booking?.noShow?.keptBaseCents);
  const rate = Math.round(Number(booking?.pricing?.pricePerDay || 0) * 100);
  if (Number.isFinite(kept) && kept > 0 && rate > 0) return Math.max(1, Math.round(kept / rate));
  const saved = Number(booking?.noShow?.days);
  if (Number.isFinite(saved) && saved > 0) return Math.max(1, Math.round(saved));
  return 1;
}

function cents(value) {
  const n = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(n)) return '';
  return `$${n.toFixed(2)}`;
}

function range(booking) {
  const start = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  const end = tripWallDate(booking.bookingDates, 'end', booking.listingSnapshot);
  if (!start || !end) return '';
  if (start.y === end.y && start.m === end.m) return `${MONTHS[start.m - 1]} ${start.d} – ${end.d}`;
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

function noShowChargeLine(booking, timeZone, cardName) {
  const day = when(booking.noShow?.chargedAt, timeZone);
  const days = noShowChargedDays(booking);
  return [day ? `Charged ${day}` : '', cardName && cardName !== 'Card' ? cardName : '', `No-show · ${days} day${days === 1 ? '' : 's'} charged`].filter(Boolean).join(' · ');
}

function when(ms, timeZone) {
  const value = typeof ms === 'string' && Number.isNaN(Number(ms)) ? Date.parse(ms) : Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone }).format(new Date(value));
}

function receiptLines(booking) {
  const pricing = booking.pricing || {};
  const lines = guestTripLines(booking).lines.slice();
  const seen = new Set();
  const extras = [
    ...(Array.isArray(pricing.selectedExtras) ? pricing.selectedExtras : []),
    ...(Array.isArray(booking.extras) ? booking.extras : []),
  ];
  extras.forEach((extra) => {
    const amount = Number(extra.amount);
    if (!(amount > 0)) return;
    const key = String(extra.key || extra.label || extra.name || amount);
    if (seen.has(key)) return;
    seen.add(key);
    lines.push({ label: extraName(extra), amount: cents(amount) });
  });
  [
    ['unlimitedKmFee', 'kms'],
    ['prepaidFuelFee', 'fuel'],
    ['prepaidCleanFee', 'clean'],
    ['selectedDeliveryFee', 'delivery'],
  ].forEach(([field, key]) => {
    const label = extraName(key);
    const amount = Number(pricing[field]);
    if (!(amount > 0) || lines.some((line) => line.label === label)) return;
    lines.push({ label, amount: cents(amount) });
  });
  if (Number(booking.deliveryFee || pricing.deliveryFee) > 0 && !lines.some((line) => line.label === 'Delivery')) {
    lines.push({ label: 'Delivery', amount: cents(Number(booking.deliveryFee || pricing.deliveryFee)) });
  }
  return lines;
}

function happened({ booking, viewer, host, guest, cardName, zone }) {
  const status = String(booking.status || '').toLowerCase();
  const who = String(booking.cancelledBy || booking.cancelledByRole || '').toLowerCase();
  const date = when(booking.cancelledAt || booking.paymentRefundedAt || booking.declinedAt, zone);
  const amount = cents(booking.pricing?.grandTotal);
  if (mergedNote(booking)) return mergedNote(booking);
  if (status === 'no_show') {
    return viewer === 'host' ? "Guest didn't show up" : 'You were marked as a no-show';
  }
  if (booking.lateCancel && viewer === 'guest') return 'Late cancellation';
  if (status === 'declined') {
    return viewer === 'host'
      ? `You declined · ${guest} wasn't charged`
      : `${host} declined · you weren't charged`;
  }
  if (who === 'host') {
    return viewer === 'host'
      ? `You cancelled${date ? ` on ${date}` : ''}`
      : `${host} had to cancel · full refund`;
  }
  if (viewer === 'host') return `${guest} cancelled${date ? ` on ${date}` : ''}`;
  const refund = amount ? `refunded ${amount}${cardName && cardName !== 'Card' ? ` to ${cardName}` : ''}` : 'refunded';
  return `You cancelled${date ? ` on ${date}` : ''} · ${refund}`;
}

function noPayout(booking, guest) {
  if (mergedNote(booking)) return `No separate payout · see ${booking.mergedInto?.tripNumber || 'the extension'}`;
  const status = String(booking.status || '').toLowerCase();
  const who = String(booking.cancelledBy || booking.cancelledByRole || '').toLowerCase();
  if (status === 'declined') return 'No payout · You declined';
  if (who === 'host') return 'No payout · You cancelled';
  return `No payout · ${guest} cancelled`;
}

export default function ClosedTrip({ booking, navigation, viewer = 'guest' }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { getListingsByCity, mergeRemoteListings } = useListings();
  const zone = rideTimeZone(booking.bookingDates, booking.listingSnapshot);
  const host = personName(booking, 'host');
  const guest = personName(booking, 'guest');
  const cover = tripPhoto(booking);
  const tripNo = `RYR-${String(booking.id || '').replace(/-/g, '').slice(0, 4).toUpperCase()}`;
  const declined = String(booking.status || '').toLowerCase() === 'declined';
  const late = booking.lateCancel && viewer === 'guest' ? booking.lateCancel : null;
  const lateChargeFailed = Boolean(
    late
    && (
      String(late.status || '') === 'declined'
      || String(late.status || '') === 'support'
      || (Number(late.guestCents) > 0 && !late.stripeChargeId && !late.paymentIntentId)
    ),
  );
  const kept = late ? Number(late.guestCents) / 100 : 0;
  const refunded = late ? Number(late.refundCents) / 100 : 0;
  const noShow = isClosedNoShow(booking);
  const [payoutLabel, setPayoutLabel] = useState('');
  const card = booking.selectedPaymentMethod || {};
  const [savedCard, setSavedCard] = useState(null);
  const last4 = card.last4 || card.card?.last4 || savedCard?.last4;
  const brand = String(card.brand || card.card?.brand || savedCard?.brand || '');
  const cardName = last4 ? `${(brand || 'Card').charAt(0).toUpperCase()}${(brand || 'card').slice(1)} ending ${last4}` : 'Card';
  const total = Number(booking.pricing?.grandTotal);
  const lines = receiptLines(booking);
  const earnings = viewer === 'host' ? (noShow ? hostNoShowEarnings(booking) : hostCancellationEarnings(booking)) : null;
  useEffect(() => {
    if (viewer !== 'host' || !noShow || !booking.hostTransferId) return undefined;
    let live = true;
    payoutsAccountStatus()
      .then((status) => { if (live && status?.payoutLabel) setPayoutLabel(status.payoutLabel); })
      .catch(() => {});
    return () => { live = false; };
  }, [viewer, noShow, booking.hostTransferId]);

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

  const again = () => {
    const listing = listingFromBookingSnapshot(booking);
    if (listing) navigateToVehicleDetail(navigation, listing);
  };
  const disputeNoShow = () => {
    const params = {
      bookingId: booking.id,
      booking,
      prefilledTopic: 'A trip',
      noShowDispute: true,
    };
    if (navigateInNearestStack(navigation, 'MessageUsScreen', params)) return;
    const tabNav = navigation.getParent?.();
    if (tabNav?.navigate) {
      tabNav.navigate('ProfileScreen', { screen: 'MessageUsScreen', params, initial: false });
      return;
    }
    navigation.navigate('MessageUsScreen', params);
  };
  const seeRides = () => {
    const snap = booking.listingSnapshot || {};
    const city = snap.city || snap.pickupCity || '';
    searchAndOpenResults(navigation, { getListingsByCity, mergeRemoteListings }, {
      searchInput: snap.pickupAddress || city,
      explicitCity: city,
      latitude: snap.latitude,
      longitude: snap.longitude,
      bookingDates: booking.bookingDates,
    }).catch(() => {});
  };
  const expired = String(booking.cancelReason || '') === 'reply_timeout';
  if (expired) {
    const guestCopy = viewer !== 'host';
    return (
      <ResultScreen
        onBack={() => backFromTrip(navigation)}
        title={guestCopy ? 'Your request expired' : 'Request expired'}
        subtitle={guestCopy ? `${host} didn't reply in time. No charge.` : "You didn't reply in time."}
        illustration={<StateArt name="paper-plane-outline" />}
      >
        {guestCopy ? (
          <>
            <Button label="Request again" onPress={again} />
            <Button label="Find another ride" variant="secondary" onPress={seeRides} />
          </>
        ) : null}
      </ResultScreen>
    );
  }
  const person = viewer === 'host'
    ? { title: guest, detail: 'Guest', userId: booking.guestUserId, name: booking.guestName, photo: booking.guestPhotoUri }
    : { title: host, detail: 'Your host', userId: booking.hostUserId, name: host, photo: booking.listingSnapshot?.hostPhotoUri };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 28 }} showsVerticalScrollIndicator={false}>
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
          <View style={[styles.chip, { backgroundColor: colors.surface2 }]}>
            <Text style={[styles.chipLabel, { color: colors.textSecondary }]}>{mergedNote(booking) ? 'Moved to extension' : noShow ? 'No-show' : declined ? 'Declined' : late ? 'Late cancellation' : 'Cancelled'}</Text>
          </View>
          <Text style={[styles.title, { color: colors.text }]}>
            {viewer === 'host' ? `${guest}’s trip` : displayTitle(booking)}
          </Text>
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {viewer === 'host'
              ? `${displayTitle(booking)} · ${range(booking)} · Trip #${tripNo}`
              : `${range(booking)} · ${host} · Trip #${tripNo}`}
          </Text>

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>
              {happened({ booking, viewer, host, guest, cardName, zone })}
            </Text>
            {late ? (
              <Text style={[styles.detail, { color: colors.textSecondary }]}>
                {lateChargeFailed
                  ? `You cancelled less than 24 h before pickup, so 1 day (${kept % 1 === 0 ? `$${kept}` : cents(kept)}) should have been kept, but we couldn't charge your card.`
                  : `You cancelled less than 24 h before pickup, so 1 day (${kept % 1 === 0 ? `$${kept}` : cents(kept)}) was kept.`}
              </Text>
            ) : null}
            {viewer === 'guest' && noShow ? (
              <Text style={[styles.detail, { color: colors.textSecondary }]}>
                Were you there?{' '}
                <Text style={{ color: colors.link, fontFamily: fonts.heavy }} onPress={disputeNoShow}>
                  Message us
                </Text>
                {' '}within 24 hours and we'll look into it.
              </Text>
            ) : null}
          </View>

          <Text style={[styles.section, { color: colors.text }]}>{viewer === 'host' ? 'Earnings' : 'Receipt'}</Text>
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            {viewer === 'host' ? (
              earnings.payout > 0 ? (
                <>
                  {earnings.lines.map((line) => (
                    <View key={line.label} style={styles.money}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: colors.text }, line.strong && { fontFamily: fonts.heavy }]}>{line.label}</Text>
                        {line.detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{line.detail}</Text> : null}
                      </View>
                      <Text style={[styles.rowTitle, { color: colors.text }, line.strong && { fontFamily: fonts.heavy }]}>{line.amount}</Text>
                    </View>
                  ))}
                  {noShow && booking.hostTransferId ? (
                    <Text style={[styles.detail, { color: colors.textSecondary }]}>
                      {`${when(booking.hostTransferredAt, zone) ? `Paid out ${when(booking.hostTransferredAt, zone)}` : 'Paid out'}${payoutLabel ? ` · ${payoutLabel}` : ''}`}
                    </Text>
                  ) : null}
                </>
              ) : (
                <Text style={[styles.rowTitle, { color: colors.text }]}>{noPayout(booking, guest)}</Text>
              )
            ) : (
              <>
                {(noShow ? [{
                  label: Number(booking.noShow?.days) >= 2 ? `${cents(Number(booking.noShow?.keptBaseCents) / 100)} × 1 day` : '50% of the trip',
                  amount: cents(Number(booking.noShow?.keptBaseCents) / 100),
                }] : lines).map((line) => (
                  <View key={line.label} style={styles.money}>
                    <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>{line.label}</Text>
                    <Text style={[styles.rowTitle, { color: colors.text }]}>{line.amount}</Text>
                  </View>
                ))}
                {late ? (
                  <>
                    <View style={styles.money}>
                      <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>Paid</Text>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{moneyLabel(total)}</Text>
                    </View>
                    <View style={styles.money}>
                      <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>
                        {`Kept by ${host} · 1 day, late cancellation`}
                      </Text>
                      <Text style={[styles.rowTitle, { color: colors.text }]}>{moneyLabel(kept)}</Text>
                    </View>
                  </>
                ) : null}
                <View style={styles.money}>
                  <Text style={[styles.rowTitle, { color: colors.text, flex: 1 }]}>
                    {mergedNote(booking)
                      ? mergedNote(booking)
                      : noShow
                      ? noShowChargeLine(booking, zone, last4 ? cardName : '')
                      : declined
                        ? 'Not charged'
                        : lateChargeFailed
                          ? 'Payment failed — update your card'
                          : late
                            ? `Refunded to ${last4 ? `${(brand || 'Card').charAt(0).toUpperCase()}${(brand || 'card').slice(1)} ${last4}` : 'your card'}`
                            : 'Refund'}
                  </Text>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    {mergedNote(booking)
                      ? '—'
                      : noShow
                      ? cents(Number(booking.noShow?.guestCents) / 100)
                      : declined
                        ? '$0.00'
                        : lateChargeFailed
                          ? 'Not paid'
                          : late
                            ? `−${moneyLabel(refunded)}`
                            : `−${cents(total)}`}
                  </Text>
                </View>
                {lateChargeFailed ? (
                  <View style={{ gap: 8, marginTop: 8 }}>
                    <Button label="Change card" variant="secondary" onPress={() => navigation.navigate('PaymentInformationScreen')} />
                  </View>
                ) : null}
                {declined || noShow || late || !last4 || mergedNote(booking) ? null : (
                  <Text style={[styles.detail, { color: colors.textSecondary, marginTop: -6 }]}>
                    {cardName}
                  </Text>
                )}
              </>
            )}
          </View>

          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <LinkRow
              icon="person-outline"
              title={person.title}
              detail={person.detail}
              onPress={() => navigateToUserProfile(navigation, {
                profileUser: { userId: person.userId || null, displayName: person.name, photoUri: person.photo || null },
              })}
            />
            <LinkRow
              icon="help-circle-outline"
              title="Get help with this trip"
              detail="Charges, damage or something you left behind"
              onPress={() => openCrispChat({ topic: 'trip', note: `Trip ${tripNo} · Get help` })}
            />
          </View>
          {viewer === 'guest' && declined ? <Button label="See available rides" onPress={seeRides} /> : null}
          {viewer === 'guest' ? <Button label="Book this ride again" variant={declined ? 'secondary' : 'primary'} onPress={again} /> : null}
        </View>
      </ScrollView>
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
  chipLabel: { fontFamily: fonts.heavy, fontSize: 13 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  meta: { fontFamily: fonts.semibold, fontSize: 14, marginTop: -8 },
  section: { fontFamily: fonts.heavy, fontSize: 18, marginTop: 4 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  iconRow: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  rowTitle: { fontFamily: fonts.bold, fontSize: 16 },
  detail: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  money: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'center' },
});
