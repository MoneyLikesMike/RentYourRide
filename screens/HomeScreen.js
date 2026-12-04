import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Svg, Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import RoadScene from '../components/RoadScene';
import Chip from '../components/ui/Chip';
import InstantBolt from '../components/ui/InstantBolt';
import RideCard from '../components/ui/RideCard';
import { useAuth } from '../context/AuthContext';
import { useFavorites } from '../context/FavoritesContext';
import { useListings } from '../context/ListingsContext';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { searchListings } from '../services/listingsApi';
import { getHomeDiscoverySnapshot, getHomeDiscoveryTimings, noteFirstRideDrawn, startHomeDiscovery, subscribeHomeDiscovery } from '../utils/homeDiscoveryLoad';
import HomeLoadingStrips from '../components/home/HomeLoadingStrips';
import { getInAppNotificationUnreadCount, getMe, listInAppNotifications } from '../services/usersApi';
import { countUnreadNotifications } from '../utils/inAppNotifications';
import { buildAccountSetupSteps } from '../utils/accountSetupSteps';
import { getDevVerificationMode } from '../utils/devVerification';
import { createDefaultBookingDates, formatSearchDateRangeShort } from '../utils/bookingDatesDefaults';
import { askForAccount } from '../utils/guestIntent';
import { markFirstScreenReady } from '../utils/launchReady';
import { buildHomeDiscoveryStrips, distanceKm } from '../utils/homeDiscovery';
import {
  formatListingVehicleType,
  isNewHostListing,
} from '../utils/listingCardMeta';
import { extractProvinceCode } from '../utils/approximateLocation';
import { navigateToRideResults } from '../utils/openRideSearch';
import { loadRecentSearches } from '../utils/recentSearches';
import { isMarketplaceListing } from '../utils/searchLocation';
import { getCurrentCoordinates } from '../utils/currentLocation';
import { startListRideFlow } from '../utils/verificationGates';
import VerifyBeforeBookingSheet from '../components/verify/VerifyBeforeBookingSheet';

const HEADER_HEIGHT = 380;
const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'cars', label: 'Cars' },
  { id: 'suvs', label: 'SUVs' },
  { id: 'trucks', label: 'Trucks' },
  { id: 'vans', label: 'Vans' },
  { id: 'instant', label: 'Instant book' },
];

function matchesCategory(listing, category) {
  if (category === 'all') return true;
  if (category === 'instant') return Boolean(listing?.instantBooking);
  const type = formatListingVehicleType(listing);
  if (category === 'cars') return type === 'Car' || type === 'Sedan';
  if (category === 'suvs') return type === 'SUV';
  if (category === 'trucks') return type === 'Pickup' || type === 'Truck';
  if (category === 'vans') return type === 'Van';
  return true;
}

function verificationProgress(me) {
  const counted = buildAccountSetupSteps(me).steps.filter((step) => step.id !== 'signup');
  const done = counted.filter((step) => step.status === 'verified').length;
  if (done >= counted.length) return null;
  return { done, total: counted.length };
}

function pillLine(recent) {
  if (!recent) return 'Any dates';
  const place = recent.label || recent.city;
  const dates = recent.dates ? formatSearchDateRangeShort(recent.dates).replace(' - ', ' – ') : '';
  const when = dates || 'Add dates';
  if (!place) return when;
  return `${place} · ${when}`;
}

function BellIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Path
        d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"
        stroke={palette.white}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function SearchIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Circle cx={11} cy={11} r={7} stroke={palette.white} strokeWidth={2.4} />
      <Path d="M20 20l-3.5-3.5" stroke={palette.white} strokeWidth={2.4} strokeLinecap="round" />
    </Svg>
  );
}

function Chevron() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="M9 5l7 7-7 7" stroke={palette.deepTeal} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function ProgressRing({ done, total }) {
  const r = 18;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - (total ? done / total : 0));
  return (
    <View style={styles.ring}>
      <Svg width={44} height={44} viewBox="0 0 44 44">
        <Circle cx={22} cy={22} r={r} stroke={palette.white} strokeWidth={5} fill="none" />
        <Circle
          cx={22}
          cy={22}
          r={r}
          stroke={palette.teal}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c}`}
          strokeDashoffset={offset}
          transform="rotate(-90 22 22)"
        />
      </Svg>
      <Text style={styles.ringLabel}>{`${done}/${total}`}</Text>
    </View>
  );
}

function DiscoverySection({ title, subtitle, items, onSeeAll, onPressListing, onToggleFavorite, isFavorited, origin, dates }) {
  const colors = useThemeColors();
  if (!items?.length) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionTitles}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
          {subtitle ? <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`See all ${title}`} onPress={onSeeAll} hitSlop={8}>
          <Text style={[styles.seeAll, { color: colors.link }]}>See all</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.strip}
        keyboardShouldPersistTaps="handled"
      >
        {items.map((item) => (
          <RideCard
            key={item.listing.id}
            listing={item.listing}
            size="strip"
            distanceKm={item.distanceKm}
            searchOrigin={origin}
            bookingDates={dates}
            isFavorited={isFavorited(item.listing)}
            onToggleFavorite={() => onToggleFavorite(item.listing)}
            onPress={() => onPressListing(item.listing)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

export default function HomeScreen({ navigation }) {
  const colors = useThemeColors();
  const scheme = useColorScheme();
  const night = scheme === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user, isAuthenticated, isReady } = useAuth();
  const { isFavorited, toggleFavorite } = useFavorites();
  const { mergeRemoteListings } = useListings();
  const [discovery, setDiscovery] = useState(getHomeDiscoverySnapshot);
  const pool = discovery.pool;
  const origin = discovery.origin;
  const loadingStrips = discovery.loading && pool.length === 0;
  const drewRide = useRef(false);
  const [category, setCategory] = useState('all');
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [recent, setRecent] = useState(null);
  const [opening, setOpening] = useState(false);
  const [progress, setProgress] = useState(null);
  const [notificationUnread, setNotificationUnread] = useState(0);
  const dates = useMemo(() => recent?.dates || createDefaultBookingDates(), [recent]);
  const first = (user?.firstName || '').trim();
  const greeting = first ? `Hi ${first}` : 'Hi there';

  useEffect(() => {
    startHomeDiscovery();
    return subscribeHomeDiscovery((next) => {
      setDiscovery(next);
      if (next.pool?.length) mergeRemoteListings(next.pool);
    });
  }, [mergeRemoteListings]);

  useEffect(() => {
    if (drewRide.current || !pool.length) return;
    drewRide.current = true;
    noteFirstRideDrawn(Date.now() - (getHomeDiscoveryTimings().startedAt || Date.now()));
  }, [pool]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadRecentSearches().then((rows) => {
        if (active) setRecent(rows[0] || null);
      });
      if (!isAuthenticated || !isReady) {
        setProgress(null);
        setNotificationUnread(0);
      } else {
        getMe()
          .then((me) => {
            if (active) setProgress(verificationProgress(me));
          })
          .catch(() => {
            if (active) setProgress(null);
          });
        (async () => {
          try {
            const countRes = await getInAppNotificationUnreadCount();
            if (!active) return;
            if (typeof countRes?.count === 'number') {
              setNotificationUnread(countRes.count);
              return;
            }
          } catch {
            /* fall back to list */
          }
          try {
            const list = await listInAppNotifications();
            if (!active) return;
            const items = Array.isArray(list) ? list : list?.items || [];
            setNotificationUnread(countUnreadNotifications(items));
          } catch {
            if (active) setNotificationUnread(0);
          }
        })();
      }
      return () => {
        active = false;
      };
    }, [isAuthenticated, isReady]),
  );

  const filtered = useMemo(
    () =>
      buildHomeDiscoveryStrips(
        pool.filter((listing) => matchesCategory(listing, category)),
        { origin, limit: 3 },
      ),
    [pool, category, origin],
  );

  const openListing = useCallback(
    (listing) => navigation.navigate('VehicleDetailScreen', { listing }),
    [navigation],
  );

  const onToggleFavorite = useCallback(
    (listing) => {
      if (!user) {
        askForAccount('save', { kind: 'listing', listing, action: 'favorite' });
        return;
      }
      toggleFavorite(listing);
    },
    [toggleFavorite, user],
  );

  const onBell = useCallback(() => {
    if (!user) {
      askForAccount('account');
      return;
    }
    navigation.navigate('NotificationInboxScreen');
  }, [navigation, user]);

  const seeAll = useCallback(
    async (kind, title) => {
      if (opening) return;
      setOpening(true);
      try {
        let here = origin;
        if (!here) {
          try {
            here = await getCurrentCoordinates();
          } catch (_) {
            here = null;
          }
        }
        const dateQuery = dates?.start != null && dates?.end != null
          ? { start: dates.start, end: dates.end }
          : {};
        let remote = [];
        try {
          if (here) {
            remote = await searchListings({
              latitude: here.latitude,
              longitude: here.longitude,
              radiusKm: 80,
              ...dateQuery,
            });
          }
          if (!Array.isArray(remote) || remote.length < 3) {
            const all = await searchListings(dateQuery);
            if (Array.isArray(all)) remote = all;
          }
        } catch (_) {
          remote = [];
        }
        if (Array.isArray(remote) && remote.length) mergeRemoteListings(remote);
        let list = (Array.isArray(remote) ? remote : []).filter(
          (listing) => isMarketplaceListing(listing) && matchesCategory(listing, category),
        );
        if (kind === 'near') {
          list = list
            .map((listing) => ({
              listing,
              distance:
                here && Number.isFinite(Number(listing.latitude)) && Number.isFinite(Number(listing.longitude))
                  ? distanceKm(here.latitude, here.longitude, Number(listing.latitude), Number(listing.longitude))
                  : null,
            }))
            .sort((a, b) => {
              if (a.distance == null && b.distance == null) return 0;
              if (a.distance == null) return 1;
              if (b.distance == null) return -1;
              return a.distance - b.distance;
            })
            .map((row) => row.listing);
        } else if (kind === 'value') {
          list = [...list].sort((a, b) => (Number(a.pricePerDay) || 0) - (Number(b.pricePerDay) || 0));
        } else {
          list = list.filter(isNewHostListing);
        }
        const sample = list[0] || {};
        const placeCity = recent?.city || sample.city || '';
        navigateToRideResults(navigation, {
          listings: list,
          city: placeCity,
          country: recent?.country || '',
          region: recent?.region || sample.province || extractProvinceCode(sample.pickupAddress) || '',
          locationQuery: placeCity,
          latitude: here?.latitude,
          longitude: here?.longitude,
          bookingDates: dates,
          emptyLocation: placeCity || title,
        });
      } finally {
        setOpening(false);
      }
    },
    [category, dates, mergeRemoteListings, navigation, opening, origin, recent],
  );

  const hasStrips = filtered.nearYou.length || filtered.bestValue.length || filtered.newHosts.length;

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background }]}
      onLayout={markFirstScreenReady}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 26 + 64 + insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.header, { backgroundColor: colors.heroBackground, paddingTop: Math.max(insets.top, 54) }]}>
          <View style={styles.scene} pointerEvents="none">
            <RoadScene
              key={night ? 'night' : 'day'}
              width={width}
              height={HEADER_HEIGHT}
              top={0.6153}
              carSize={46}
              sunX={0.94}
              sunY={0.55}
              night={night}
            />
          </View>
          <View style={styles.headerRow}>
            <Text style={styles.greeting} maxFontSizeMultiplier={1.4}>{greeting}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                notificationUnread > 0
                  ? `Notifications, ${notificationUnread} unread`
                  : 'Notifications'
              }
              onPress={onBell}
              style={styles.bell}
            >
              <BellIcon />
              {notificationUnread > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>
                    {notificationUnread > 9 ? '9+' : String(notificationUnread)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          </View>
          <Text style={styles.heroTitle} maxFontSizeMultiplier={1.2}>
            {'Where are we\ndriving next?'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Where to?"
          onPress={() => navigation.navigate('WhereToScreen')}
          style={[
            styles.pill,
            {
              backgroundColor: night ? 'rgba(27,52,56,0.86)' : 'rgba(254,255,255,0.72)',
              borderColor: night ? 'rgba(254,255,255,0.12)' : 'rgba(254,255,255,0.6)',
            },
          ]}
        >
          <View style={styles.pillText}>
            <Text style={[styles.pillTitle, { color: colors.text }]}>Where to?</Text>
            <Text style={[styles.pillSub, { color: colors.textSecondary }]} numberOfLines={1}>
              {pillLine(recent)}
            </Text>
          </View>
          <View style={styles.searchCircle}>
            <SearchIcon />
          </View>
        </Pressable>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {CATEGORIES.map((item) => (
            <Chip
              key={item.id}
              label={item.label}
              selected={category === item.id}
              onPress={() => setCategory(item.id)}
              icon={item.id === 'instant' ? <InstantBolt size={16} /> : null}
            />
          ))}
        </ScrollView>

        {progress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Get verified now, ${progress.done} of ${progress.total}`}
            onPress={() => {
              if (typeof __DEV__ !== 'undefined' && __DEV__ && getDevVerificationMode() === 'pending') {
                navigation.navigate('LicenseVerificationPendingScreen');
                return;
              }
              void (async () => {
                try {
                  const me = await getMe();
                  const steps = buildAccountSetupSteps(me).steps.filter((step) => step.id !== 'signup');
                  const licence = steps.find((step) => step.id === 'license');
                  const othersOpen = steps.some((step) => step.id !== 'license' && step.status !== 'verified');
                  if (licence?.status === 'pending' && !othersOpen) {
                    navigation.navigate('LicenseVerificationPendingScreen');
                    return;
                  }
                } catch (_) {
                  // The sheet still lists whatever is left.
                }
                setVerifyOpen(true);
              })();
            }}
            style={[styles.verify, { backgroundColor: night ? colors.surface : palette.mint }]}
          >
            <ProgressRing done={progress.done} total={progress.total} />
            <View style={styles.verifyText}>
              <Text style={[styles.verifyTitle, { color: colors.text }]}>Get verified now</Text>
              <Text style={[styles.verifySub, { color: colors.textSecondary }]}>
                Add your licence so booking takes one tap
              </Text>
            </View>
            <Chevron />
          </Pressable>
        ) : null}

        {loadingStrips && !hasStrips ? <HomeLoadingStrips /> : null}

        <DiscoverySection
          title="Near you"
          items={filtered.nearYou}
          onSeeAll={() => seeAll('near', 'Near you')}
          onPressListing={openListing}
          onToggleFavorite={onToggleFavorite}
          isFavorited={isFavorited}
          origin={origin}
          dates={dates}
        />
        <DiscoverySection
          title="Best value this week"
          items={filtered.bestValue}
          onSeeAll={() => seeAll('value', 'Best value this week')}
          onPressListing={openListing}
          onToggleFavorite={onToggleFavorite}
          isFavorited={isFavorited}
          origin={origin}
          dates={dates}
        />
        <DiscoverySection
          title="New hosts"
          subtitle="First-booking deals"
          items={filtered.newHosts}
          onSeeAll={() => seeAll('new', 'New hosts')}
          onPressListing={openListing}
          onToggleFavorite={onToggleFavorite}
          isFavorited={isFavorited}
          origin={origin}
          dates={dates}
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Earn with your ride"
          onPress={() => startListRideFlow(navigation)}
          style={styles.earn}
        >
          <Image source={require('../assets/earnRide.jpg')} style={styles.earnPhoto} />
          <Svg
            width={Math.max(width - 40, 0)}
            height={150}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <LinearGradient id="earnInkFade" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={palette.nightRoad} />
                <Stop offset="0.45" stopColor={palette.nightRoad} />
                <Stop offset="1" stopColor={palette.nightRoad} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect width={Math.max(width - 40, 0)} height={150} fill="url(#earnInkFade)" />
          </Svg>
          <View style={styles.earnCopy}>
            <View>
              <Text style={styles.earnTitle}>Earn with your ride</Text>
              <Text style={styles.earnSub}>You set the price.</Text>
            </View>
            <View style={styles.earnButton}>
              <Text style={styles.earnButtonLabel}>List your ride</Text>
              <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M9 5l7 7-7 7"
                  stroke={palette.white}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
          </View>
        </Pressable>
      </ScrollView>
      <VerifyBeforeBookingSheet
        visible={verifyOpen}
        navigation={navigation}
        onClose={() => setVerifyOpen(false)}
        onComplete={() => setVerifyOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { minHeight: HEADER_HEIGHT, paddingBottom: 64 },
  scene: { position: 'absolute', left: 0, right: 0, bottom: 0, height: HEADER_HEIGHT },
  headerRow: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  greeting: {
    fontFamily: fonts.heavy,
    fontSize: 15,
    color: 'rgba(254,255,255,0.85)',
  },
  bell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(23,37,42,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(254,255,255,0.14)',
  },
  bellBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.yellow,
    borderWidth: 2,
    borderColor: 'rgba(23,37,42,0.45)',
  },
  bellBadgeText: {
    fontFamily: fonts.heavy,
    fontSize: 10,
    color: palette.nightRoad,
  },
  heroTitle: {
    marginTop: 12,
    paddingHorizontal: 20,
    fontFamily: fonts.display,
    fontSize: 38,
    lineHeight: 52,
    color: palette.white,
  },
  pill: {
    marginTop: -36,
    marginHorizontal: 20,
    height: 64,
    borderRadius: 22,
    borderWidth: 1,
    paddingLeft: 20,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pillText: { flex: 1 },
  pillTitle: { fontFamily: fonts.heavy, fontSize: 17 },
  pillSub: { fontFamily: fonts.semibold, fontSize: 13 },
  searchCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: { gap: 8, paddingHorizontal: 20, paddingTop: 22 },
  verify: {
    marginTop: 18,
    marginHorizontal: 20,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  ring: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ringLabel: {
    position: 'absolute',
    fontFamily: fonts.heavy,
    fontSize: 12,
    color: palette.deepTeal,
  },
  verifyText: { flex: 1, gap: 2 },
  verifyTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  verifySub: { fontFamily: fonts.semibold, fontSize: 13 },
  loader: { marginTop: 28 },
  section: { marginTop: 26 },
  sectionHead: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionTitles: { flex: 1, paddingRight: 12 },
  sectionTitle: { fontFamily: fonts.heavy, fontSize: 22 },
  sectionSubtitle: { fontFamily: fonts.semibold, fontSize: 13, marginTop: 2 },
  seeAll: { fontFamily: fonts.heavy, fontSize: 15 },
  strip: { gap: 14, paddingHorizontal: 20 },
  earn: {
    marginTop: 26,
    marginHorizontal: 20,
    height: 150,
    borderRadius: radius.sheet,
    backgroundColor: palette.nightRoad,
    overflow: 'hidden',
  },
  earnPhoto: {
    position: 'absolute',
    right: -40,
    top: 0,
    width: 230,
    height: '100%',
    opacity: 0.55,
  },
  earnCopy: {
    position: 'absolute',
    left: 20,
    top: 22,
    bottom: 22,
    right: 16,
    justifyContent: 'space-between',
  },
  earnTitle: {
    fontFamily: fonts.display,
    fontSize: 24,
    lineHeight: 28,
    color: palette.white,
  },
  earnSub: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: 'rgba(254,255,255,0.8)',
  },
  earnButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: palette.teal,
    borderRadius: radius.button,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  earnButtonLabel: {
    fontFamily: fonts.heavy,
    fontSize: 14,
    color: palette.white,
  },
});
