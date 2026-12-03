import { useCallback, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import Sheet from '../../components/ui/Sheet';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
import { hostDeleteListing, hostPatchListing, hostPreviewListing } from '../../services/listingsApi';
import { rideLabel } from '../../utils/rideLabel';

const STEPS = [
  ['Photos and video', 'HostPhotosScreen'],
  ['Ride details', 'HostRideDetailsScreen'],
  ['Description and features', 'HostDescribeScreen'],
  ['Price', 'HostPriceScreen'],
  ['Extras and delivery', 'HostExtrasScreen'],
  ['Hours and availability', 'HostHoursScreen'],
  ['How guests book', 'HostBookingModeScreen'],
  ['Calendar', 'HostCalendarScreen'],
];

function plusDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export default function ManageRideScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const listingId = route.params?.listingId;
  const { getMyListings, refreshMyListingsFromApi, beginEditListing } = useListings();
  const listing = (getMyListings() || []).find((item) => String(item.id) === String(listingId));
  const [snooze, setSnooze] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const snoozed = !!listing?.snoozedUntil;

  useFocusEffect(useCallback(() => {
    refreshMyListingsFromApi();
  }, [refreshMyListingsFromApi]));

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

  const preview = async () => {
    beginEditListing(listingId);
    const body = await hostPreviewListing(listingId);
    navigation.navigate('VehicleDetailScreen', { listing: body, preview: true, listingId });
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
        <ScreenHeader title="Ride" onBack={() => navigation.goBack()} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title={rideLabel(listing)} onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[styles.name, { color: colors.text }]}>{snoozed ? 'Snoozed' : 'Listed'}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {snoozed ? 'Hidden from search. Existing trips stay booked.' : 'Guests can find and book it.'}
          </Text>
          <Button label={snoozed ? 'List it again' : 'Snooze'} variant="outline" onPress={() => (snoozed ? setSnoozedUntil(null) : setSnooze(true))} loading={busy} />
        </View>
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[styles.body, { color: colors.text }]}>{`Views this week · ${listing.viewsThisWeek || 0}`}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>{listing.hostRating ? `★ ${listing.hostRating}` : 'No rating yet'}</Text>
        </View>
        <Button label="Preview your listing" variant="secondary" onPress={preview} />
        {STEPS.map(([label, screen]) => (
          <Pressable key={screen} accessibilityRole="button" onPress={() => edit(screen)} style={[styles.row, { borderColor: colors.separator }]}>
            <Text style={[styles.rowText, { color: colors.text }]}>{label}</Text>
          </Pressable>
        ))}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Remove this listing" variant="danger" onPress={remove} />
      </HostingScroll>
      <Sheet visible={snooze} onClose={() => setSnooze(false)} title="Snooze until">
        <Button label="Tomorrow" variant="outline" onPress={() => setSnoozedUntil(plusDays(1))} />
        <Button label="Next week" variant="outline" onPress={() => setSnoozedUntil(plusDays(7))} />
        <Button label="Keep it listed" variant="secondary" onPress={() => setSnooze(false)} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  card: { borderRadius: radius.card, padding: 14, gap: 8 },
  name: { fontFamily: fonts.display, fontSize: 28 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  row: { borderBottomWidth: 1, paddingVertical: 14 },
  rowText: { fontFamily: fonts.heavy, fontSize: 16 },
  error: { fontFamily: fonts.heavy, color: palette.error },
});
