import { useCallback, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import ResultScreen from '../../components/ui/ResultScreen';
import StateArt from '../../components/states/StateArt';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useListings } from '../../context/ListingsContext';
import { listBookings } from '../../services/bookingsApi';
import { hostPublishListing } from '../../services/listingsApi';
import { payoutRequirements, payoutsSummary } from '../../services/payoutsApi';
import { listingCardUri } from '../../utils/listingPhotos';
import { deviceTimeZone, formatZoneWhen } from '../../utils/guestPickupTimes';
import { navigateRootStack } from '../../utils/navigateRootStack';
import { rideLabel } from '../../utils/rideLabel';
import { countedHostDollars, countsTowardHostEarnings } from '../../utils/tripsList';
import { tripWallDate } from '../../utils/tripLocalDate';
import { listingPriceSummary, listingStatus, listingStatusLabel } from '../../utils/listingStatus';
import { startListRideFlow } from '../../utils/verificationGates';

const NEXT_STEP = [
  'HostVinScreen',
  'HostRideDetailsScreen',
  'HostPhotosScreen',
  'HostDescribeScreen',
  'HostPriceScreen',
  'HostExtrasScreen',
  'HostHoursScreen',
  'HostBookingModeScreen',
];

function untilLabel(value) {
  const ms = new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  const when = formatZoneWhen(ms, deviceTimeZone());
  return `${when.monthShort} ${when.day}`;
}

function priceLine(listing) {
  return listingPriceSummary(listing);
}

export default function YourRidesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const { isAuthenticated, isReady } = useAuth();
  const { getMyListings, refreshMyListingsFromApi, beginEditListing, canUseListingsHub } = useListings();
  const [earned, setEarned] = useState(0);
  const [trips, setTrips] = useState(0);
  const [banner, setBanner] = useState(null);
  const [bannerReady, setBannerReady] = useState(false);
  const [earningsReady, setEarningsReady] = useState(false);
  const [publishingId, setPublishingId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const listings = getMyListings();

  useFocusEffect(useCallback(() => {
    if (isAuthenticated && isReady) {
      Promise.resolve(refreshMyListingsFromApi()).finally(() => setLoaded(true));
    } else {
      setLoaded(true);
    }
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    listBookings('host').then((rows) => {
      const done = (Array.isArray(rows) ? rows : []).filter((booking) => {
        if (!countsTowardHostEarnings(booking)) return false;
        const wall = tripWallDate(booking.bookingDates, 'end', booking.listingSnapshot);
        return wall && wall.y === year && wall.m === month;
      });
      setTrips(done.length);
      setEarned(done.reduce((sum, booking) => sum + countedHostDollars(booking), 0));
    }).catch(() => {}).finally(() => setEarningsReady(true));
    Promise.all([payoutRequirements().catch(() => null), payoutsSummary().catch(() => null)]).then(([needs, summary]) => {
      const rows = needs?.rows || [];
      const unfinished = !needs?.express && !needs?.payoutsEnabled && !needs?.bankLast4;
      if (!rows.length && !needs?.payoutsPaused && !unfinished) {
        setBanner('');
        return;
      }
      const earnedNet = Array.isArray(summary?.months)
        ? summary.months.reduce((sum, month) => sum + (Number(month.amount) || 0), 0)
        : 0;
      const paidOut = Number(summary?.paidThisYear) || 0;
      const requirementsDue = typeof summary?.requirementsDue === 'boolean'
        ? summary.requirementsDue
        : (Array.isArray(summary?.setupRows) && summary.setupRows.some((row) => row.done === false));
      const bookWaiting = Number.isFinite(Number(summary?.waitingAmount))
        ? Number(summary.waitingAmount)
        : Math.max(0, Math.round((earnedNet - paidOut) * 100) / 100);
      const stripeBalance = (Number(summary?.pendingAmount) || 0) + (Number(summary?.availableAmount) || 0);
      const waiting = requirementsDue ? stripeBalance : bookWaiting;
      const formatted = Number.isFinite(waiting)
        ? waiting.toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '';
      const money = waiting > 0 ? ` before it can send $${formatted}` : '';
      if (unfinished && !rows.length && !needs?.payoutsPaused) {
        setBanner('Finish payout setup');
        return;
      }
      setBanner(`Finish payout setup · ${rows[0]?.label || 'Stripe needs one more thing'}${money}.`);
    }).finally(() => setBannerReady(true));
    return undefined;
  }, [isAuthenticated, isReady, refreshMyListingsFromApi]));

  const openDraft = (listing) => {
    beginEditListing(listing.id);
    const step = Number(listing.draftStep) || 0;
    const screen = NEXT_STEP[Math.min(step, NEXT_STEP.length - 1)] || 'HostVinScreen';
    navigateRootStack(navigation, 'ListRideStack', {
      screen,
      params: { listingId: listing.id, listing, vehicleData: listing.vehicleData },
    });
  };

  const openRide = (listing) => {
    if (listingStatus(listing) === 'draft') {
      openDraft(listing);
      return;
    }
    beginEditListing(listing.id);
    navigateRootStack(navigation, 'ListRideStack', {
      screen: 'ManageRideScreen',
      params: { listingId: listing.id },
    });
  };

  const monthName = new Date().toLocaleString('en-CA', { month: 'long' });

  if (!loaded || !earningsReady || !bannerReady) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader title="" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={palette.teal} style={styles.spinner} />
      </View>
    );
  }

  if (listings.length === 0) {
    return (
      <ResultScreen
        onBack={() => navigation.goBack()}
        title="No rides listed"
        subtitle="List yours in minutes and earn when you're not driving."
        illustration={<StateArt name="car-sport-outline" />}
      >
        <Button label="List your ride" onPress={() => startListRideFlow(navigation)} />
      </ResultScreen>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 96 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Your rides</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Earnings, payouts and the rides guests can book.</Text>
        <View style={styles.bannerSlot}>
          {banner ? (
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('GetPaidLandingScreen')} style={[styles.banner, { backgroundColor: colors.warningTint }]}>
              <Text style={[styles.bannerText, { color: colors.text }]}>{banner}</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={[styles.earn, night ? null : shadow.card]}>
          <Text style={styles.earnLabel}>{`Earned in ${monthName}`}</Text>
          <Text style={styles.earnAmount}>{`$${earned.toFixed(2)}`}</Text>
          <Text style={styles.earnMeta}>{`${trips} trip${trips === 1 ? '' : 's'}`}</Text>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('PayoutsDashboardScreen')}>
            <Text style={styles.payouts}>Payouts</Text>
          </Pressable>
        </View>
        {listings.map((listing) => {
          const status = listingStatus(listing);
          const photo = listingCardUri(listing.photos);
          const done = Math.min(8, Number(listing.draftStep) || 0);
          return (
            <Pressable key={listing.id} accessibilityRole="button" onPress={() => openRide(listing)} style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
              {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : (
                <View style={[styles.photo, styles.mint]}>
                  <Ionicons name="car-outline" size={28} color={palette.deepTeal} />
                </View>
              )}
              <View style={styles.copy}>
                <Text style={[styles.name, { color: colors.text }]}>{rideLabel(listing)}</Text>
                <Text style={[styles.meta, { color: colors.textSecondary }]}>{priceLine(listing)}</Text>
                {status === 'draft' ? (
                  <View style={styles.draft}>
                    <View style={[styles.pill, { backgroundColor: colors.fill }]}>
                      <Text style={[styles.chip, { color: colors.text }]}>Draft</Text>
                    </View>
                    {done >= 8 ? (
                      <>
                        <Text style={[styles.meta, { color: colors.textSecondary }]}>Ready to publish</Text>
                        <Pressable
                          accessibilityRole="button"
                          disabled={publishingId === listing.id}
                          onPress={async (event) => {
                            event?.stopPropagation?.();
                            setPublishingId(listing.id);
                            try {
                              await hostPublishListing(listing.id);
                              await refreshMyListingsFromApi();
                            } catch {
                              /* the card stays a draft */
                            } finally {
                              setPublishingId('');
                            }
                          }}
                          style={[styles.publish, { backgroundColor: palette.teal }]}
                        >
                          <Text style={styles.publishLabel}>{publishingId === listing.id ? 'Publishing…' : 'Publish'}</Text>
                        </Pressable>
                      </>
                    ) : (
                      <>
                        <View style={[styles.track, { backgroundColor: colors.fill }]}>
                          <View style={[styles.bar, { width: `${(done / 8) * 100}%` }]} />
                        </View>
                        <Text style={[styles.meta, { color: colors.textSecondary }]}>{`${done} of 8 steps done · Continue`}</Text>
                      </>
                    )}
                  </View>
                ) : (
                  <View style={[styles.pill, { backgroundColor: status === 'snoozed' ? colors.warningTint : status === 'unpublished' ? colors.fill : colors.tinted }]}>
                    {status === 'listed' && listing.instantBooking ? <Ionicons name="flash" size={14} color={palette.teal} /> : null}
                    <Text style={[styles.chip, { color: status === 'snoozed' || status === 'unpublished' ? colors.text : palette.deepTeal }]}>
                      {status === 'snoozed'
                        ? `Snoozed until ${untilLabel(listing.snoozedUntil)}`
                        : listingStatusLabel(listing)}
                    </Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
        <Button label="List another ride" variant="outline" icon={<Ionicons name="add" size={20} color={colors.text} />} onPress={() => startListRideFlow(navigation, { canUseListingsHub })} />
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  spinner: { marginTop: 48 },
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  subtitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  bannerSlot: { minHeight: 48 },
  banner: { borderRadius: radius.card, padding: 14 },
  publish: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8 },
  publishLabel: { fontFamily: fonts.heavy, fontSize: 14, color: palette.white },
  bannerText: { fontFamily: fonts.heavy, fontSize: 15, lineHeight: 20 },
  earn: { backgroundColor: palette.nightRoad, borderRadius: radius.card, padding: 16, gap: 4 },
  earnLabel: { fontFamily: fonts.heavy, fontSize: 13, color: '#C9DCDB' },
  earnAmount: { fontFamily: fonts.display, fontSize: 40, color: palette.white },
  earnMeta: { fontFamily: fonts.regular, fontSize: 15, color: '#C9DCDB' },
  payouts: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal, marginTop: 6 },
  card: { borderRadius: radius.card, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' },
  photo: { width: 92, height: 70, borderRadius: 14 },
  mint: { backgroundColor: palette.mint, alignItems: 'center', justifyContent: 'center' },
  draft: { gap: 6 },
  pill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.button, paddingHorizontal: 10, paddingVertical: 4 },
  track: { height: 4, borderRadius: 999, overflow: 'hidden' },
  bar: { height: 4, backgroundColor: palette.teal },
  copy: { flex: 1, gap: 4 },
  name: { fontFamily: fonts.heavy, fontSize: 16 },
  meta: { fontFamily: fonts.regular, fontSize: 14 },
  chip: { fontFamily: fonts.heavy, fontSize: 13 },
});
