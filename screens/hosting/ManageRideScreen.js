import { useCallback, useState } from 'react';
import { Alert, Image, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import Sheet from '../../components/ui/Sheet';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
import { hostDeleteListing, hostPatchListing, hostPreviewListing, hostPublishListing, hostUnpublishListing } from '../../services/listingsApi';
import { listBookings } from '../../services/bookingsApi';
import { rideLabel } from '../../utils/rideLabel';
import { formatListingVehicleType, formatVinBodyStyle } from '../../utils/listingCardMeta';
import { listingCardUri } from '../../utils/listingPhotos';
import { extraChips, pickupHoursLine, priceSummary } from '../../utils/hostTripCopy';
import { listingStatus, listingStatusLabel } from '../../utils/listingStatus';
import { getListingDisplayRating, getListingTripCount } from '../../utils/listingRating';
import { deviceTimeZone, formatZoneWhen } from '../../utils/guestPickupTimes';

function plusDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function untilLabel(value) {
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  const when = formatZoneWhen(ms, deviceTimeZone());
  return `${when.monthShort} ${when.day}`;
}

function daysBookedThisMonth(rows, listingId) {
  const now = new Date();
  const month = now.getMonth();
  const year = now.getFullYear();
  const count = new Set(['confirmed', 'active', 'completed']);
  const seen = new Set();
  (Array.isArray(rows) ? rows : []).forEach((booking) => {
    if (String(booking.listingId) !== String(listingId)) return;
    if (!count.has(String(booking.status || ''))) return;
    const start = Number(booking.bookingDates?.start);
    const end = Number(booking.bookingDates?.end);
    if (!start || !end) return;
    const cursor = new Date(start);
    const stop = new Date(end);
    let guard = 0;
    while (cursor <= stop && guard < 40) {
      if (cursor.getMonth() === month && cursor.getFullYear() === year) {
        seen.add(cursor.toDateString());
      }
      cursor.setDate(cursor.getDate() + 1);
      guard += 1;
    }
  });
  return seen.size;
}

export default function ManageRideScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const insets = useSafeAreaInsets();
  const listingId = route.params?.listingId;
  const { getMyListings, refreshMyListingsFromApi, beginEditListing } = useListings();
  const listing = (getMyListings() || []).find((item) => String(item.id) === String(listingId));
  const [snooze, setSnooze] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [bookedDays, setBookedDays] = useState(0);
  const status = listingStatus(listing);
  const snoozed = status === 'snoozed';

  useFocusEffect(useCallback(() => {
    refreshMyListingsFromApi();
    listBookings('host').then((rows) => setBookedDays(daysBookedThisMonth(rows, listingId))).catch(() => {});
  }, [refreshMyListingsFromApi, listingId]));

  const edit = (screen) => {
    beginEditListing(listingId);
    navigation.navigate(screen, { listingId, edit: true, listing });
  };

  const setSnoozedUntil = async (until) => {
    setBusy(true);
    setError('');
    try {
      await hostPatchListing(listingId, { snoozedUntil: until });
      await refreshMyListingsFromApi();
      setSnooze(false);
    } catch (err) {
      setError(err?.message || 'Could not update snooze.');
    } finally {
      setBusy(false);
    }
  };

  const setPublished = async (published) => {
    setBusy(true);
    setError('');
    try {
      if (published) await hostPublishListing(listingId);
      else await hostUnpublishListing(listingId);
      await refreshMyListingsFromApi();
    } catch (err) {
      setError(err?.message || 'Could not update listing.');
    } finally {
      setBusy(false);
    }
  };

  const preview = async () => {
    beginEditListing(listingId);
    const body = await hostPreviewListing(listingId);
    navigation.navigate('VehicleDetailScreen', { listing: body, preview: true, listingId });
  };

  const share = () => {
    const name = rideLabel(listing);
    Share.share({ message: `${name} on Rent Your Ride` }).catch(() => {});
  };

  const remove = () => {
    Alert.alert('Remove this listing', 'Guests will no longer see it.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          await hostDeleteListing(listingId);
          await refreshMyListingsFromApi();
          navigation.goBack();
        } catch (err) {
          setError(err?.message || 'This ride has upcoming trips.');
        }
      } },
    ]);
  };

  if (!listing) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.goBack()} style={[styles.float, { top: insets.top + 8 }]}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
      </View>
    );
  }

  const photo = listingCardUri(listing.photos);
  const photoCount = Array.isArray(listing.photos) ? listing.photos.length : 0;
  const videoCount = listing.video ? 1 : 0;
  const type = formatListingVehicleType(listing);
  const bodyStyle = formatVinBodyStyle(listing);
  const year = listing.vehicleData?.year ? String(listing.vehicleData.year) : '';
  const chips = extraChips(listing);
  const groups = [
    {
      title: 'Listing',
      rows: [
        ['camera-outline', 'Photos and video', 'HostPhotosScreen', [photoCount ? `${photoCount} photo${photoCount === 1 ? '' : 's'}` : 'No photos', videoCount ? `${videoCount} video` : ''].filter(Boolean).join(' · ')],
        ['car-outline', 'Ride details', 'HostRideDetailsScreen', [bodyStyle || type, year].filter(Boolean).join(' · ') || 'Year, make and model'],
        ['document-text-outline', 'Description and features', 'HostDescribeScreen', listing.description ? 'About this ride' : 'Add a description'],
        ['key-outline', 'Check-in and check-out', 'HostDescribeScreen', listing.checkInInstructions ? 'Instructions added' : 'Add instructions'],
      ],
    },
    {
      title: 'Booking',
      rows: [
        ['pricetag-outline', 'Price', 'HostPriceScreen', priceSummary(listing)],
        ['gift-outline', 'Extras and delivery', 'HostExtrasScreen', chips.length ? chips.map((chip) => chip.label).join(' · ') : 'None yet'],
        ['time-outline', 'Hours and availability', 'HostHoursScreen', pickupHoursLine(listing)],
        ['flash-outline', 'How guests book', 'HostBookingModeScreen', listing.instantBooking ? 'Instant book' : 'Request to book'],
        ['calendar-outline', 'Calendar', 'HostCalendarScreen', 'Block days guests cannot book'],
      ],
    },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <HostingScroll contentContainerStyle={styles.scroll}>
        <View style={styles.hero}>
          {photo ? <Image source={{ uri: photo }} style={styles.heroPhoto} /> : (
            <View style={[styles.heroPhoto, styles.mint]}>
              <Ionicons name="car-outline" size={48} color={palette.deepTeal} />
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={share} style={[styles.float, { top: insets.top + 8, right: 16 }]}>
            <Ionicons name="share-outline" size={20} color={palette.nightRoad} />
          </Pressable>
        </View>
        <Text style={[styles.name, { color: colors.text }]}>{rideLabel(listing)}</Text>
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          {status === 'unpublished' || status === 'draft' ? (
            <>
              <View style={[styles.switch, { backgroundColor: colors.fill, alignSelf: 'stretch' }]}>
                <Text style={[styles.switchText, { color: colors.text }]}>{listingStatusLabel(listing, { instantBook: false })}</Text>
              </View>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {status === 'draft' ? 'Finish listing this ride before guests can find it.' : 'Hidden from search. Existing trips stay booked.'}
              </Text>
              {status === 'unpublished' ? (
                <Button label="Publish" onPress={() => setPublished(true)} loading={busy} />
              ) : null}
            </>
          ) : (
            <>
              <View style={styles.switchRow}>
                <Pressable accessibilityRole="button" onPress={() => (snoozed ? setSnoozedUntil(null) : null)} style={[styles.switch, { backgroundColor: snoozed ? colors.fill : colors.tinted }]}>
                  <Text style={[styles.switchText, { color: colors.text }]}>Listed</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => (snoozed ? null : setSnooze(true))} style={[styles.switch, { backgroundColor: snoozed ? colors.tinted : colors.fill }]}>
                  <Text style={[styles.switchText, { color: colors.text }]}>Snoozed</Text>
                </Pressable>
              </View>
              <Text style={[styles.body, { color: colors.textSecondary }]}>
                {snoozed
                  ? `Hidden from search until ${untilLabel(listing.snoozedUntil)}. Existing trips stay booked.`
                  : 'Guests can find and book it.'}
              </Text>
              {status === 'listed' ? (
                <Pressable accessibilityRole="button" onPress={() => setPublished(false)} disabled={busy}>
                  <Text style={[styles.body, { color: palette.error }]}>Unpublish</Text>
                </Pressable>
              ) : null}
            </>
          )}
        </View>
        <View style={styles.stats}>
          {[
            ['Views this week', String(listing.viewsThisWeek || 0)],
            ['Days booked', String(bookedDays)],
            ['Rating', (() => {
              const rating = getListingDisplayRating(listing);
              const trips = getListingTripCount(listing);
              if (rating != null) return `★ ${rating.toFixed(1)}`;
              if (trips > 0) return `${trips} trip${trips === 1 ? '' : 's'}`;
              return 'New';
            })()],
          ].map(([label, value]) => (
            <View key={label} style={[styles.stat, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
              <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
            </View>
          ))}
        </View>
        <Button label="Preview your listing" variant="secondary" onPress={preview} />
        {groups.map((group) => (
          <View key={group.title} style={styles.group}>
            <Text style={[styles.groupTitle, { color: colors.textSecondary }]}>{group.title}</Text>
            {group.rows.map(([icon, label, screen, summary]) => (
              <Pressable key={label} accessibilityRole="button" onPress={() => edit(screen)} style={[styles.row, { borderColor: colors.separator }]}>
                <Ionicons name={icon} size={20} color={palette.teal} />
                <View style={styles.rowCopy}>
                  <Text style={[styles.rowText, { color: colors.text }]}>{label}</Text>
                  <Text style={[styles.body, { color: colors.textSecondary }]} numberOfLines={1}>{summary}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </Pressable>
            ))}
          </View>
        ))}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" onPress={remove}>
          <Text style={styles.remove}>Remove this listing</Text>
        </Pressable>
      </HostingScroll>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.goBack()} style={[styles.float, { top: insets.top + 8, left: 16, zIndex: 4 }]}>
        <Ionicons name="chevron-back" size={22} color={palette.nightRoad} />
      </Pressable>
      <Sheet visible={snooze} onClose={() => setSnooze(false)} title="Snooze until">
        <Button label="Tomorrow" variant="outline" onPress={() => setSnoozedUntil(plusDays(1))} loading={busy} />
        <Button label="Next week" variant="outline" onPress={() => setSnoozedUntil(plusDays(7))} loading={busy} />
        <Button label="Keep it listed" variant="secondary" onPress={() => setSnooze(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingBottom: 48, gap: 14 },
  hero: { height: 240 },
  heroPhoto: { width: '100%', height: 240, alignItems: 'center', justifyContent: 'center' },
  mint: { backgroundColor: palette.mint },
  float: { position: 'absolute', width: 40, height: 40, borderRadius: 20, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  name: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, paddingHorizontal: 20 },
  card: { marginHorizontal: 20, borderRadius: radius.card, padding: 14, gap: 10 },
  switchRow: { flexDirection: 'row', gap: 8 },
  switch: { flex: 1, borderRadius: radius.button, paddingVertical: 10, alignItems: 'center' },
  switchText: { fontFamily: fonts.heavy, fontSize: 15 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  stats: { flexDirection: 'row', gap: 8, paddingHorizontal: 20 },
  stat: { flex: 1, borderRadius: radius.card, padding: 12, gap: 4 },
  statValue: { fontFamily: fonts.display, fontSize: 22 },
  statLabel: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16 },
  group: { paddingHorizontal: 20, gap: 2 },
  groupTitle: { fontFamily: fonts.heavy, fontSize: 13, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  rowCopy: { flex: 1, gap: 2 },
  rowText: { fontFamily: fonts.heavy, fontSize: 16 },
  error: { fontFamily: fonts.heavy, color: palette.error, paddingHorizontal: 20 },
  remove: { fontFamily: fonts.heavy, fontSize: 16, color: palette.error, textAlign: 'center', paddingVertical: 8 },
});
