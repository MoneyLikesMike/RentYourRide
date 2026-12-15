import React, { useState, useRef, useMemo, useEffect } from 'react';
import { uiScale } from '../utils/uiScale';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Dimensions,
  FlatList,
  Platform,
  Alert,
  Share,
  Animated,
  Pressable,
  ScrollView,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import MapView, { Circle } from 'react-native-maps';
import { Svg, Path, Circle as SvgCircle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import DatesTakenNote from '../components/ui/DatesTakenNote';
import InstantBolt from '../components/ui/InstantBolt';
import NewHostMark, { Sparkle } from '../components/ui/NewHostMark';
import { useReduceMotion } from '../components/ui/useRiseIn';
import { MAP_PROVIDER } from '../utils/mapProvider';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { useListings } from '../context/ListingsContext';
import { useFavorites } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';
import { askForAccount } from '../utils/guestIntent';
import { getListing, hostPublishListing } from '../services/listingsApi';
import { isRemoteListingId } from '../utils/listingId';
import { ensureIdentityVerified } from '../utils/verificationGates';
import { rideLabel } from '../utils/rideLabel';
import { extraChips, pickupHoursLine } from '../utils/hostTripCopy';
import { listingStatus } from '../utils/listingStatus';
import {
  bookingOverlapsListingBlocks,
  resolveListingCalendarData,
} from '../utils/listingAvailability';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { listingPhotoUrls, isListingVideo, listingPhotoUri } from '../utils/listingPhotos';
import { Video, ResizeMode } from 'expo-av';
import {
  formatSearchDateRangeShort,
  formatVehicleDetailDateLine,
  resolveBookingDates,
} from '../utils/bookingDatesDefaults';
import {
  clampBookingDatesToTripLimits,
  listingTripConstraints,
  tripLengthRejectionMessage,
} from '../utils/tripConstraints';
import {
  formatListingTripLabel,
  getListingDisplayRating,
  getListingTripCount,
  formatNoReviewsLabel,
  isNewHostListing,
  listingHasGuestReviews,
} from '../utils/listingRating';
import {
  formatCadDollars,
  formatListingVehicleType,
  getListingTripSubtotal,
} from '../utils/listingCardMeta';
import { selectionBillingDays } from '../utils/rentalTripDays';
import { navigateToUserProfile } from '../utils/navigateRootStack';
import { extractProvinceCode } from '../utils/approximateLocation';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const scale = uiScale;
const CARD_SIZE = (screenWidth - 40 * scale - 2 * 12 * scale) / 3;
const HERO_HEIGHT = 380;
// Content band matches checkout sticky CTA; colors still extend into the home-indicator.
const BOTTOM_BAR_HEIGHT = 56;
const STICKY_HEADER_CONTENT = 48 * scale;

const CAR_FEATURES_DISPLAY = [
  { key: 'navigation', label: 'Navigation', icon: require('../assets/icons/gps.png') },
  { key: 'remoteStart', label: 'Remote start', icon: require('../assets/icons/controller.png') },
  { key: 'backUpCamera', label: 'Backup camera', icon: require('../assets/icons/record.png') },
  { key: 'audioInput', label: 'Audio input', icon: require('../assets/icons/audioJack.png') },
  { key: 'usb', label: 'USB', icon: require('../assets/icons/usb.png') },
  { key: 'bluetooth', label: 'Bluetooth', icon: require('../assets/icons/bluetooth.png') },
  { key: 'petFriendly', label: 'Pet friendly', icon: require('../assets/icons/medal1.png') },
  { key: 'convertible', label: 'Convertible', icon: require('../assets/icons/cabriolet.png') },
  { key: 'sunroof', label: 'Sunroof', icon: require('../assets/icons/sunroof.png') },
  { key: 'heatedSeats', label: 'Heated seats', icon: require('../assets/icons/heat.png') },
  { key: 'snowTires', label: 'Snow tires', icon: require('../assets/icons/tire.png') },
  { key: 'allWheelDrive', label: 'All-wheel drive', icon: require('../assets/icons/chassis.png') },
];

function discountPercent(raw) {
  if (raw == null || raw === '') return 0;
  const n = Number(String(raw).replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function listingFieldText(listing, keys) {
  const sources = [listing?.vehicleData, listing];
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    for (const key of keys) {
      const value = source[key];
      if (value == null) continue;
      const text = String(value).trim();
      if (text) return text;
    }
  }
  return '';
}

function seatCountLabel(listing) {
  const raw = listing?.vehicleData?.seats
    ?? listing?.vehicleData?.passengerCapacity
    ?? listing?.vehicleData?.seatingCapacity
    ?? listing?.seats;
  const count = Number(raw);
  if (!Number.isFinite(count) || count <= 0) return '';
  const seats = Math.floor(count);
  return `${seats} seat${seats === 1 ? '' : 's'}`;
}

function reviewMonth(review) {
  const raw = review?.createdAt || review?.reviewedAt || review?.date;
  if (raw == null || raw === '') return '';
  const date = new Date(typeof raw === 'number' && raw < 1e12 ? raw : raw);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', { month: 'short' });
}

function BackChevron({ color = '#fff', size = 22 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <Path
        d="M31 8L17 24L31 40"
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ShareIcon({ color = '#fff', size = 20 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3v11M8 7l4-4 4 4"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 14v4a2 2 0 002 2h10a2 2 0 002-2v-4"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function HeartIcon({ filled, color = COLORS.YELLOWISH_ORANGE, size = 20 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21s-6.7-4.35-9.33-7.5C.5 10.85 1.1 7.2 3.9 5.55 5.7 4.5 8 4.85 9.5 6.4L12 9l2.5-2.6c1.5-1.55 3.8-1.9 5.6-.85 2.8 1.65 3.4 5.3 1.23 7.95C18.7 16.65 12 21 12 21z"
        fill={filled ? color : 'transparent'}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function VehicleDetailScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const night = useColorScheme() === 'dark';
  const reduceMotion = useReduceMotion();
  const isFocused = useIsFocused();
  const { user } = useAuth();
  const { listings, mergeRemoteListings, beginEditListing } = useListings();
  const previewing = route.params?.preview === true || route.params?.preview === '1';
  const { isFavorited, toggleFavorite } = useFavorites();
  const replayedGuestAction = useRef(null);
  const routeListing = route.params?.listing || {};
  const [fetchedListing, setFetchedListing] = useState(null);
  const [stickyActive, setStickyActive] = useState(false);
  const [heroInView, setHeroInView] = useState(true);
  const scrollY = useRef(new Animated.Value(0)).current;
  const listing = useMemo(() => {
    const id = routeListing?.id;
    if (id == null || id === '') return fetchedListing || routeListing;
    const live = listings.find((l) => String(l.id) === String(id));
    return { ...routeListing, ...(live || {}), ...(fetchedListing || {}) };
  }, [routeListing, listings, fetchedListing]);
  const publishedPreview = previewing && (listingStatus(listing) === 'listed' || listingStatus(listing) === 'snoozed');
  const listingIdentityKey = useMemo(
    () =>
      listing?.id != null && listing.id !== ''
        ? String(listing.id)
        : `${listing?.title || ''}|${listing?.pickupAddress || ''}|${String(listing?.pricePerDay ?? '')}`,
    [listing?.id, listing?.title, listing?.pickupAddress, listing?.pricePerDay],
  );
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [hostPhotoFailed, setHostPhotoFailed] = useState(false);
  const [datesTaken, setDatesTaken] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const videoProgressRef = useRef(0);
  const flatListRef = useRef(null);

  useEffect(() => {
    setActiveImageIndex(0);
    setDescriptionExpanded(false);
    setVideoProgress(0);
    setStickyActive(false);
    setHeroInView(true);
    scrollY.setValue(0);
    flatListRef.current?.scrollToOffset?.({ offset: 0, animated: false });
  }, [listingIdentityKey, scrollY]);

  useEffect(() => {
    const id = routeListing?.id;
    setFetchedListing(null);
    if (!isRemoteListingId(id)) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const row = await getListing(String(id));
        if (!cancelled && row) {
          setFetchedListing(row);
          mergeRemoteListings([row]);
        }
      } catch (_) {
        /* keep route listing */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [routeListing?.id, mergeRemoteListings]);

  const title = rideLabel(listing);
  const photos = Array.isArray(listing.photos) && listing.photos.length > 0 ? listing.photos : [];
  const photoUrls = useMemo(() => listingPhotoUrls(photos), [photos]);
  const pricePerDay = Number(listing.pricePerDay) || 89;
  const city = listing.city || 'Winnipeg';
  const provinceCode = extractProvinceCode(listing.province) || extractProvinceCode(listing.pickupAddress);
  const cityBadgeLabel = provinceCode ? `${city}, ${provinceCode}` : city;
  const instantBooking = listing.instantBooking === true;
  const hostName = listing.hostName || 'Host';
  const ownRide = !previewing && !publishedPreview && (
    (!!user?.id && !!listing?.hostUserId && String(user.id) === String(listing.hostUserId))
    || listing?.owned === true
    || listings.some((row) => String(row.id) === String(listing?.id) && row.owned === true)
  );
  const hostPhotoUri = useMemo(
    () => resolveMediaUrl(listing.hostPhotoUri),
    [listing.hostPhotoUri],
  );
  useEffect(() => {
    setHostPhotoFailed(false);
  }, [hostPhotoUri]);
  const favorited =
    listing?.id != null && listing.id !== '' ? isFavorited(listing.id) : false;

  const openHostProfile = () => {
    if (!listing.hostUserId && !hostName) return;
    navigateToUserProfile(navigation, {
      profileUser: {
        userId: listing.hostUserId || null,
        displayName: hostName,
        photoUri: hostPhotoUri || listing.hostPhotoUri || null,
        joinedYear: listing.hostJoinedYear ?? null,
        aboutBio: listing.hostBio || '',
      },
      highlightListings: [listing],
    });
  };
  const guestReviews = Array.isArray(listing.guestReviews) ? listing.guestReviews : [];
  const displayRating = getListingDisplayRating(listing);
  const hostStarsFilled =
    displayRating != null ? Math.min(5, Math.max(0, Math.round(displayRating))) : 0;

  const mapLatitude = typeof listing?.latitude === 'number' ? listing.latitude : 49.8951;
  const mapLongitude = typeof listing?.longitude === 'number' ? listing.longitude : -97.1384;
  const initialMapRegion = {
    latitude: mapLatitude,
    longitude: mapLongitude,
    latitudeDelta: 0.04,
    longitudeDelta: 0.04,
  };

  const tripConstraints = useMemo(() => listingTripConstraints(listing), [
    listing?.minTripDays,
    listing?.maxTripDays,
    listing?.shortestTrip,
    listing?.longestTrip,
    listing?.extras,
  ]);

  // Clamp search/default ranges to this ride's min/max without writing route params
  // (setParams here would fight the saved search dates and can freeze the screen).
  const bookingDates = useMemo(() => {
    const resolved = resolveBookingDates(route.params?.bookingDates);
    return clampBookingDatesToTripLimits(resolved, tripConstraints);
  }, [route.params?.bookingDates, tripConstraints]);

  const bookingCalendarData = useMemo(
    () => resolveListingCalendarData(listing),
    [listing?.calendarData, listing?.blockedRanges, listing?.availability],
  );

  const refreshListingCalendarData = async (fallback = bookingCalendarData) => {
    if (!isRemoteListingId(listing?.id)) return fallback;
    try {
      const fresh = await getListing(String(listing.id));
      if (!fresh) return fallback;
      setFetchedListing(fresh);
      mergeRemoteListings([fresh]);
      return resolveListingCalendarData(fresh) || fallback;
    } catch (_) {
      return fallback;
    }
  };

  const openBookingCalendar = async ({ skipVerify = false } = {}) => {
    if (!user) {
      askForAccount('book', {
        kind: 'listing',
        listing,
        bookingDates,
        action: 'book',
      });
      return;
    }
    if (
      !skipVerify &&
      !(await ensureIdentityVerified(navigation, {
        alertTitle: 'Verify your account to book',
        deferToCheckout: true,
      }))
    ) {
      return;
    }
    const calendarData = await refreshListingCalendarData(bookingCalendarData);
    navigation.navigate('CalendarScreen', {
      mode: 'booking',
      returnTo: 'VehicleDetailScreen',
      listing,
      bookingSessionKey: Date.now(),
      savedCalendarData: calendarData,
      minTripConstraint: tripConstraints.min,
      maxTripConstraint: tripConstraints.max,
    });
  };

  const proceedToCheckout = async () => {
    if (!user) {
      askForAccount('book', {
        kind: 'listing',
        listing,
        bookingDates,
        action: 'book',
      });
      return;
    }
    if (
      !(await ensureIdentityVerified(navigation, {
        alertTitle: 'Verify your account to book',
        deferToCheckout: true,
      }))
    ) {
      return;
    }
    const calendarData = await refreshListingCalendarData(bookingCalendarData);
    if (bookingOverlapsListingBlocks(bookingDates, calendarData || listing, listing)) {
      setDatesTaken(true);
      return;
    }
    const lengthError = tripLengthRejectionMessage(bookingDates, listing);
    if (lengthError) {
      Alert.alert('Trip length not allowed', lengthError);
      return;
    }
    setDatesTaken(false);
    navigation.navigate('BookingCheckoutScreen', { listing, bookingDates });
  };

  const shareListing = async () => {
    const id = listing?.id != null && listing.id !== '' ? String(listing.id) : '';
    const url = id
      ? `https://app.rentyourride.ca/find-your-car/${encodeURIComponent(id)}`
      : 'https://app.rentyourride.ca/find-your-car';
    try {
      await Share.share({
        message: `Check out ${title} on RentYourRide\n${url}`,
        url,
        title,
      });
    } catch (_) {
      /* user cancelled */
    }
  };

  const toggleFav = () => {
    if (listing?.id == null || listing.id === '') return;
    if (!user) {
      askForAccount('save', {
        kind: 'listing',
        listing,
        bookingDates,
        action: 'favorite',
      });
      return;
    }
    toggleFavorite(listing);
  };

  const guestAction = route.params?.guestAction;
  useEffect(() => {
    if (!user || !guestAction || replayedGuestAction.current === guestAction) return;
    replayedGuestAction.current = guestAction;
    navigation.setParams({ guestAction: undefined });
    if (guestAction === 'favorite') {
      toggleFavorite(listing);
      return;
    }
    if (guestAction === 'book') {
      void proceedToCheckout();
    }
  }, [user, guestAction]);

  const startDate = formatVehicleDetailDateLine(bookingDates.start, bookingDates.startTime);
  const endDate = formatVehicleDetailDateLine(bookingDates.end, bookingDates.endTime);
  const descriptionShort = listing.description?.trim()
    ? listing.description.trim()
    : "This isn't your typical Mercedes. With a hand built 6.2L V8 pushing 507 horsepower this Mercedes is built for speed. The engine is mated to a 7 speed multiclutch transmission that allows for lightning quick shifts. This...";
  const descriptionFull =
    descriptionShort +
    ' The interior is finished in premium leather with carbon fiber accents. A perfect blend of luxury and performance for the discerning driver.';
  const selectedFeatureSet = new Set(Array.isArray(listing.carFeatures) ? listing.carFeatures : []);
  const displayFeatures = CAR_FEATURES_DISPLAY.filter((f) => selectedFeatureSet.has(f.key));
  const about = (listing.description || '').trim();
  const aboutLong = about.length > 180;
  const aboutShown = !about ? '' : descriptionExpanded || !aboutLong ? about : `${about.slice(0, 180).trim()}…`;
  const weeklyPct = discountPercent(listing.weeklyDiscount);
  const monthlyPct = discountPercent(listing.monthlyDiscount);
  const tripDays = selectionBillingDays(
    bookingDates?.start,
    bookingDates?.end,
    bookingDates?.startTime,
    bookingDates?.endTime,
  );
  const appliedDiscount = tripDays >= 30 && monthlyPct > 0 ? monthlyPct : tripDays >= 7 && weeklyPct > 0 ? weeklyPct : 0;
  const tripQuote = getListingTripSubtotal(listing, bookingDates);
  const discountBits = [
    weeklyPct ? `${weeklyPct}% off trips of 7+ days` : null,
    monthlyPct ? `${monthlyPct}% off 30+ days` : null,
  ].filter(Boolean);
  const kmIncluded = String(listing.dailyKm || '200').match(/[\d.]+/)?.[0] || '200';
  const overageRaw = Number(listing?.extras?.kmOverageFee ?? listing?.kmOverageFee);
  const overageFee = Number.isFinite(overageRaw) && overageRaw > 0 ? overageRaw : 0.25;
  const vehicleBits = [
    formatListingVehicleType(listing),
    listingFieldText(listing, ['transmission', 'transmissionType']),
    seatCountLabel(listing),
  ].filter(Boolean);
  const newHost = isNewHostListing(listing);
  const hasReviews = listingHasGuestReviews(listing);
  const tripCount = getListingTripCount(listing);
  const tripLabel = formatListingTripLabel(listing);
  const ratingText = displayRating != null ? `★ ${Number(displayRating).toFixed(1)}` : '';
  const vehicleLine = vehicleBits.length ? ` · ${vehicleBits.join(' · ')}` : '';
  const hostLine = newHost
    ? 'New to Rent Your Ride'
    : hasReviews
      ? [ratingText, tripLabel].filter(Boolean).join(' · ')
      : tripLabel;
  const sameMonthRange = (() => {
    const raw = formatSearchDateRangeShort(bookingDates);
    const match = raw.match(/^(\w+) (\d+) - (\w+) (\d+)$/);
    if (!match) return raw.replace(' - ', ' –');
    if (match[1] === match[3]) return `${match[1]} ${match[2]} – ${match[4]}`;
    return `${match[1]} ${match[2]} – ${match[3]} ${match[4]}`;
  })();
  const activeVideo = photos.length > 0 && isListingVideo(photos[activeImageIndex]);

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems?.length) setActiveImageIndex(viewableItems[0].index ?? 0);
  }).current;
  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  const openPhotoGallery = (index = activeImageIndex) => {
    if (!photos.length) return;
    navigation.navigate('ListingPhotoGalleryScreen', {
      photos: photos.map((p) => ({
        uri: listingPhotoUri(p),
        type: isListingVideo(p) ? 'video' : 'image',
      })),
      initialIndex: Math.min(Math.max(index, 0), photos.length - 1),
      title,
    });
  };

  const stickyThreshold = HERO_HEIGHT - insets.top - 24;
  const syncChrome = (y) => {
    const next = y >= stickyThreshold - 8;
    setStickyActive((prev) => (prev === next ? prev : next));
    const inView = y < HERO_HEIGHT * 0.55;
    setHeroInView((prev) => (prev === inView ? prev : inView));
  };
  const stickyOpacity = scrollY.interpolate({
    inputRange: [stickyThreshold - 40, stickyThreshold],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const heroChromeOpacity = scrollY.interpolate({
    inputRange: [stickyThreshold - 40, stickyThreshold],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  const stickyHeaderHeight = insets.top + STICKY_HEADER_CONTENT;
  const checkoutBarHeight = BOTTOM_BAR_HEIGHT + insets.bottom;
  const bottomPad = checkoutBarHeight + 20;

  const iconColor = (onPhoto) => (onPhoto ? palette.nightRoad : colors.text);

  const chrome = (onPhoto) => (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back"
        onPress={() => navigation.goBack()}
        style={[styles.glassBtn, onPhoto ? styles.glassOnPhoto : { backgroundColor: colors.fill }]}
      >
        <Ionicons name="chevron-back" size={22} color={iconColor(onPhoto)} />
      </Pressable>
      <View style={styles.chromeRight}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share"
          onPress={shareListing}
          style={[styles.glassBtn, onPhoto ? styles.glassOnPhoto : { backgroundColor: colors.fill }]}
        >
          <Ionicons name="share-outline" size={18} color={iconColor(onPhoto)} />
        </Pressable>
        {!previewing && listing?.id != null && listing.id !== '' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={favorited ? 'Remove from saved' : 'Save ride'}
            onPress={toggleFav}
            style={[styles.glassBtn, onPhoto ? styles.glassOnPhoto : { backgroundColor: colors.fill }]}
          >
            <Ionicons name={favorited ? 'heart' : 'heart-outline'} size={18} color={favorited ? palette.teal : iconColor(onPhoto)} />
          </Pressable>
        ) : null}
      </View>
    </>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Animated.ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPad }]}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
          listener: (e) => syncChrome(e.nativeEvent.contentOffset.y),
        })}
        onScrollEndDrag={(e) => syncChrome(e.nativeEvent.contentOffset.y)}
        onMomentumScrollEnd={(e) => syncChrome(e.nativeEvent.contentOffset.y)}
      >
        <View style={[styles.hero, { height: HERO_HEIGHT }]}>
          {photos.length > 0 ? (
            <FlatList
              key={listingIdentityKey}
              ref={flatListRef}
              data={photos}
              horizontal
              pagingEnabled
              style={styles.heroList}
              showsHorizontalScrollIndicator={false}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={viewabilityConfig}
              extraData={`${activeImageIndex}:${heroInView && isFocused ? 1 : 0}`}
              keyExtractor={(item, i) => (item.uri || item.url || i).toString()}
              renderItem={({ item, index }) => {
                const uri = photoUrls[index] || item.uri || item.url;
                const video = isListingVideo(item);
                const autoplay = video && index === activeImageIndex && heroInView && isFocused && !reduceMotion;
                return (
                  <Pressable
                    onPress={() => openPhotoGallery(index)}
                    style={[styles.heroSlide, { width: screenWidth, height: HERO_HEIGHT }]}
                    accessibilityRole="button"
                    accessibilityLabel={video ? `View video ${index + 1} of ${photos.length}` : `View photo ${index + 1} of ${photos.length}`}
                  >
                    {video ? (
                      <Video
                        source={{ uri }}
                        style={styles.heroImage}
                        resizeMode={ResizeMode.COVER}
                        shouldPlay={autoplay}
                        isLooping
                        isMuted
                        useNativeControls={false}
                        onPlaybackStatusUpdate={(status) => {
                          if (index !== activeImageIndex || !status?.isLoaded || !status.durationMillis) return;
                          const next = status.positionMillis / status.durationMillis;
                          // Throttle React state: progress ticks must not re-render the hero list.
                          if (Math.abs(next - videoProgressRef.current) < 0.04) return;
                          videoProgressRef.current = next;
                          setVideoProgress(next);
                        }}
                      />
                    ) : (
                      <Image source={{ uri }} style={styles.heroImage} resizeMode="cover" />
                    )}
                  </Pressable>
                );
              }}
            />
          ) : (
            <View style={[styles.heroPlaceholder, { height: HERO_HEIGHT, backgroundColor: colors.fill }]}>
              <Text style={[styles.heroPlaceholderText, { color: colors.textSecondary }]}>No photos</Text>
            </View>
          )}
          {photos.length > 0 ? (
            <View style={styles.mediaChip}>
              {activeVideo ? <Ionicons name="play" size={12} color={palette.nightRoad} /> : null}
              <Text style={styles.mediaChipText}>
                {`${activeImageIndex + 1} / ${photos.length}${activeVideo ? ' · Video' : ''}`}
              </Text>
            </View>
          ) : null}
          {previewing ? (
            <View style={styles.previewPill}>
              <Text style={styles.previewPillText}>Preview · what guests see</Text>
            </View>
          ) : null}
          {activeVideo ? (
            <View style={styles.progressTrack}>
              <View style={[styles.progressBar, { width: `${Math.min(1, videoProgress) * 100}%` }]} />
            </View>
          ) : null}
          {photos.length > 1 ? (
            <View style={styles.dots}>
              {photos.map((photo, index) => (
                <View
                  key={`${photo?.uri || index}`}
                  style={[styles.dot, index === activeImageIndex ? styles.dotOn : null]}
                />
              ))}
            </View>
          ) : null}
          <Animated.View
            pointerEvents={stickyActive ? 'none' : 'box-none'}
            style={[styles.heroChrome, { paddingTop: insets.top + 8, opacity: heroChromeOpacity }]}
          >
            {chrome(true)}
          </Animated.View>
        </View>

        <View style={[styles.sheet, { backgroundColor: colors.background }]}>
          <View style={[styles.cityBadge, { backgroundColor: night ? 'rgba(58,175,169,0.18)' : palette.mint }]}>
            <Text style={[styles.cityBadgeText, { color: night ? palette.teal : palette.deepTeal }]}>{cityBadgeLabel}</Text>
          </View>
          <Text style={[styles.pageTitle, { color: colors.text }]}>{title}</Text>
          <View style={styles.headlineRow}>
            {newHost ? <NewHostMark size={17} color={colors.text} labelSize={15} /> : null}
            <Text style={[styles.headline, { color: colors.textSecondary }]}>
              {newHost ? null : hasReviews ? (
                <>
                  <Text style={{ color: palette.yellow }}>★ </Text>
                  <Text style={{ color: colors.text, fontFamily: fonts.heavy }}>
                    {Number(displayRating).toFixed(1)}
                  </Text>
                </>
              ) : (
                <Text style={{ color: colors.text, fontFamily: fonts.heavy }}>{tripLabel}</Text>
              )}
              {newHost ? vehicleLine : hasReviews ? ` · ${tripLabel}${vehicleLine}` : ` · ${formatNoReviewsLabel(listing)}${vehicleLine}`}
            </Text>
          </View>

          {instantBooking ? (
            <View style={styles.infoRow}>
              <InstantBolt size={22} />
              <View style={styles.infoCopy}>
                <Text style={[styles.infoTitle, { color: colors.text }]}>Instant book</Text>
                <Text style={[styles.infoBody, { color: colors.textSecondary }]}>
                  Your trip is confirmed the moment you book. No waiting for the host to accept.
                </Text>
              </View>
            </View>
          ) : null}

          {discountBits.length ? (
            <View style={styles.infoRow}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.6 8.6a1.4 1.4 0 0 1 0 2l-6.7 6.7a1.4 1.4 0 0 1-2 0z"
                  stroke={palette.teal}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <SvgCircle cx="8.3" cy="8.3" r="1.6" stroke={palette.teal} strokeWidth={2} />
              </Svg>
              <View style={styles.infoCopy}>
                <Text style={[styles.infoTitle, { color: colors.text }]}>Longer trips cost less</Text>
                <Text style={[styles.infoBody, { color: colors.textSecondary }]}>{discountBits.join(' · ')}</Text>
              </View>
            </View>
          ) : null}

          <View style={styles.infoRow}>
            <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
              <Path
                d="M4.2 17.5a8.5 8.5 0 1 1 15.6 0"
                stroke={palette.teal}
                strokeWidth={2}
                strokeLinecap="round"
              />
              <Path
                d="M12 13.2l4-4"
                stroke={palette.teal}
                strokeWidth={2}
                strokeLinecap="round"
              />
              <SvgCircle cx="12" cy="13.6" r="1.4" fill={palette.teal} />
              <Path d="M7 17.5h10" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
            </Svg>
            <View style={styles.infoCopy}>
              <Text style={[styles.infoTitle, { color: colors.text }]}>{`${kmIncluded} km a day included`}</Text>
              <Text style={[styles.infoBody, { color: colors.textSecondary }]}>
                {`Then $${Number(overageFee.toFixed(2))} for each extra km`}
              </Text>
            </View>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Hosted by ${hostName}`}
            onPress={openHostProfile}
            style={[styles.hostCard, { borderColor: colors.separator }]}
          >
            {hostPhotoUri && !hostPhotoFailed && !/favicon\.ico/i.test(hostPhotoUri) ? (
              <Image
                source={{ uri: hostPhotoUri }}
                style={styles.hostAvatar}
                onError={() => setHostPhotoFailed(true)}
              />
            ) : (
              <View style={[styles.hostAvatar, styles.hostInitial, { backgroundColor: palette.teal }]}>
                <Text style={styles.hostInitialText}>{(hostName || 'H').trim().charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <View style={styles.infoCopy}>
              <Text style={[styles.infoTitle, { color: colors.text }]}>{`Hosted by ${hostName}`}</Text>
              <Text style={[styles.infoBody, { color: colors.textSecondary }]}>{hostLine}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>

          {displayFeatures.length ? (
            <View>
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Car features</Text>
                {previewing ? <Text style={styles.editLink} onPress={() => { beginEditListing(route.params?.listingId || listing.id); navigation.navigate('HostDescribeScreen', { listingId: route.params?.listingId || listing.id, edit: true }); }}>Edit</Text> : null}
              </View>
              <View style={styles.featureGrid}>
                {displayFeatures.map((feature) => (
                  <View key={feature.key} style={[styles.featureTile, { backgroundColor: colors.fill }]}>
                    <Image source={feature.icon} style={styles.featureIcon} resizeMode="contain" />
                    <Text style={[styles.featureLabel, { color: colors.text }]}>{feature.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {about ? (
            <View>
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>About this ride</Text>
                {previewing ? <Text style={styles.editLink} onPress={() => { beginEditListing(route.params?.listingId || listing.id); navigation.navigate('HostDescribeScreen', { listingId: route.params?.listingId || listing.id, edit: true }); }}>Edit</Text> : null}
              </View>
              <Text style={[styles.about, { color: colors.textSecondary }]}>{aboutShown}</Text>
              {aboutLong ? (
                <Pressable onPress={() => setDescriptionExpanded((open) => !open)} accessibilityRole="button">
                  <Text style={styles.readMore}>{descriptionExpanded ? 'Read less' : 'Read more'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {guestReviews.length > 0 ? (
            <View>
              <View style={styles.reviewHead}>
                <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                  {`${ratingText || '★'} · ${tripCount} trip${tripCount === 1 ? '' : 's'}`}
                </Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.reviewRow}>
                {guestReviews.map((review) => {
                  const reviewer = String(review.guestName || review.reviewerName || 'Guest').trim().split(/\s+/)[0] || 'Guest';
                  const reviewText = String(review.publicText || review.text || '').trim();
                  const stars = Math.max(0, Math.min(5, Math.round(Number(review.rating) || 0)));
                  return (
                  <View key={review.bookingId || review.id} style={[styles.reviewCard, { borderColor: colors.separator }]}>
                    <Text style={[styles.reviewName, { color: colors.text }]} numberOfLines={1}>
                      {reviewer}
                    </Text>
                    {reviewMonth(review) ? (
                      <Text style={[styles.reviewMonth, { color: colors.textSecondary }]}>{reviewMonth(review)}</Text>
                    ) : null}
                    {stars > 0 ? (
                      <Text style={{ color: palette.yellow, fontFamily: fonts.heavy, fontSize: 13 }}>
                        {'★'.repeat(stars)}
                      </Text>
                    ) : null}
                    {reviewText ? (
                      <Text style={[styles.reviewBody, { color: colors.textSecondary }]} numberOfLines={4}>
                        {reviewText}
                      </Text>
                    ) : null}
                  </View>
                  );
                })}
              </ScrollView>
            </View>
          ) : (
            <View style={[styles.emptyReviews, { backgroundColor: colors.fill }]}>
              <Sparkle size={30} />
              <View style={styles.infoCopy}>
                <Text style={[styles.emptyReviewsTitle, { color: colors.text }]}>No reviews yet</Text>
                <Text style={[styles.emptyReviewsBody, { color: colors.textSecondary }]}>
                  {newHost
                    ? `${hostName} is new to Rent Your Ride. Book this ride and leave their first review.`
                    : 'Be the first to review this ride.'}
                </Text>
              </View>
            </View>
          )}

          {extraChips(listing).length ? (
            <View>
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Extras</Text>
                {previewing ? <Text style={styles.editLink} onPress={() => { beginEditListing(route.params?.listingId || listing.id); navigation.navigate('HostExtrasScreen', { listingId: route.params?.listingId || listing.id, edit: true }); }}>Edit</Text> : null}
              </View>
              <View style={styles.extraRow}>
                {extraChips(listing).map((chip) => (
                  <View key={chip.label} style={[styles.extraChip, { backgroundColor: colors.fill }]}>
                    <Text style={[styles.extraChipText, { color: colors.text }]}>{`${chip.label} · $${Math.round(chip.price)}`}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, styles.sectionTitleFlush, { color: colors.text }]}>Pickup hours</Text>
              {previewing ? <Text style={[styles.editLink, styles.sectionTitleFlush]} onPress={() => { beginEditListing(route.params?.listingId || listing.id); navigation.navigate('HostHoursScreen', { listingId: route.params?.listingId || listing.id, edit: true }); }}>Edit</Text> : null}
            </View>
            <Text style={[styles.about, { color: colors.textSecondary }]}>{pickupHoursLine(listing)}</Text>
          </View>

          <View style={styles.sectionBlock}>
            <View style={styles.sectionHead}>
              <Text style={[styles.sectionTitle, styles.sectionTitleFlush, { color: colors.text }]}>Pickup & drop-off</Text>
              {previewing ? <Text style={[styles.editLink, styles.sectionTitleFlush]} onPress={() => { beginEditListing(route.params?.listingId || listing.id); navigation.navigate('HostHoursScreen', { listingId: route.params?.listingId || listing.id, edit: true }); }}>Edit</Text> : null}
            </View>
            <View style={styles.mapWrap}>
              <MapView
                key={listingIdentityKey}
                provider={MAP_PROVIDER}
                style={styles.map}
                userInterfaceStyle={night ? 'dark' : 'light'}
                initialRegion={initialMapRegion}
                showsUserLocation={false}
                scrollEnabled={false}
                zoomEnabled={false}
                pitchEnabled={false}
                rotateEnabled={false}
              >
                <Circle
                  center={{ latitude: mapLatitude, longitude: mapLongitude }}
                  radius={350}
                  strokeColor={palette.teal}
                  fillColor="rgba(58, 175, 169, 0.18)"
                  strokeWidth={2}
                />
              </MapView>
              <View style={styles.mapChip}>
                <Text style={[styles.mapChipText, { color: night ? palette.white : palette.nightRoad }]}>{cityBadgeLabel}</Text>
              </View>
            </View>
            <Text style={[styles.mapNote, { color: colors.textSecondary }]}>
              You'll get the exact address once your booking is confirmed.
            </Text>
          </View>
        </View>
      </Animated.ScrollView>

      <Animated.View
        pointerEvents={stickyActive ? 'box-none' : 'none'}
        style={[
          styles.stickyHeader,
          {
            height: stickyHeaderHeight,
            paddingTop: insets.top,
            opacity: stickyOpacity,
            backgroundColor: colors.surface,
            borderBottomColor: colors.separator,
          },
        ]}
      >
        <View style={styles.stickyInner}>{chrome(false)}</View>
        <View style={styles.stickyTitleWrap} pointerEvents="none">
          <Text style={[styles.stickyTitle, { color: colors.text }]} numberOfLines={1}>{title}</Text>
        </View>
      </Animated.View>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 12), backgroundColor: colors.background, borderTopColor: colors.separator }]}>
        {datesTaken ? (
          <DatesTakenNote onChangeDates={() => openBookingCalendar({ skipVerify: true })} />
        ) : null}
        <View style={styles.bottomRow}>
          <View style={styles.priceBlock}>
            <View style={styles.priceRow}>
              <Text maxFontSizeMultiplier={1.3} style={[styles.dayPrice, { color: colors.text }]}>{`$${Math.round(pricePerDay)}`}</Text>
              <Text maxFontSizeMultiplier={1.3} style={[styles.perDay, { color: colors.textSecondary }]}>/day</Text>
              {appliedDiscount ? (
                <View style={styles.offPill}>
                  <Text style={styles.offText}>{`${appliedDiscount}% off`}</Text>
                </View>
              ) : null}
            </View>
            <Pressable onPress={openBookingCalendar} accessibilityRole="button">
              {appliedDiscount && tripQuote ? (
                <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[styles.dateLink, { color: colors.text }]}>
                  <Text style={styles.struck}>{formatCadDollars(tripQuote.originalTotal)}</Text>
                  {` ${formatCadDollars(tripQuote.total)} for ${tripDays} day${tripDays === 1 ? '' : 's'}`}
                </Text>
              ) : (
                <Text numberOfLines={2} maxFontSizeMultiplier={1.3} style={[styles.dateLink, { color: colors.text }]}>
                  {`${sameMonthRange}${tripQuote ? ` · ${formatCadDollars(tripQuote.total)} total` : ''}`}
                </Text>
              )}
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={publishedPreview ? 'Done' : previewing ? 'Publish' : ownRide ? 'This is your ride' : 'Continue'}
            disabled={ownRide}
            onPress={ownRide ? undefined : publishedPreview ? () => navigation.goBack() : previewing ? async () => {
              const ok = await ensureIdentityVerified(navigation, { alertTitle: 'Verify your account to list' });
              if (!ok) return;
              const published = await hostPublishListing(route.params?.listingId || listing.id);
              navigation.navigate('ListingLiveScreen', { listing: published || listing });
            } : proceedToCheckout}
            style={[styles.continueBtn, ownRide && { opacity: 0.7 }]}
          >
            <Text maxFontSizeMultiplier={1.2} style={styles.continueLabel}>{publishedPreview ? 'Done' : previewing ? 'Publish' : ownRide ? 'This is your ride' : 'Continue'}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: {},
  hero: { width: screenWidth, backgroundColor: palette.nightRoad, overflow: 'hidden' },
  heroList: { width: screenWidth },
  heroSlide: {},
  heroImage: { width: screenWidth, height: HERO_HEIGHT },
  heroPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  heroPlaceholderText: { fontFamily: fonts.semibold, fontSize: 16 },
  heroChrome: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chromeRight: { flexDirection: 'row', gap: 8 },
  glassBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassOnPhoto: { backgroundColor: 'rgba(254,255,255,0.72)' },
  mediaChip: {
    position: 'absolute',
    left: 16,
    bottom: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 28,
    borderRadius: radius.button,
    backgroundColor: 'rgba(254,255,255,0.88)',
  },
  mediaChipText: { fontFamily: fonts.heavy, fontSize: 12, color: palette.nightRoad },
  progressTrack: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 28,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  progressBar: { height: 3, borderRadius: 2, backgroundColor: palette.white },
  dots: {
    position: 'absolute',
    bottom: 44,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  dotOn: { width: 22, backgroundColor: palette.white },
  sheet: {
    marginTop: -24,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 22,
  },
  cityBadge: { alignSelf: 'flex-start', borderRadius: radius.button, paddingHorizontal: 10, paddingVertical: 5 },
  cityBadgeText: { fontFamily: fonts.heavy, fontSize: 12 },
  pageTitle: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  headlineRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: -14 },
  headline: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  emptyReviews: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, paddingVertical: 16, paddingHorizontal: 18 },
  emptyReviewsTitle: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 22 },
  emptyReviewsBody: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  infoRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  infoCopy: { flex: 1, gap: 2 },
  infoTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  infoBody: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  hostCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
  },
  hostAvatar: { width: 52, height: 52, borderRadius: 26, overflow: 'hidden' },
  hostInitial: { alignItems: 'center', justifyContent: 'center' },
  hostInitialText: { fontFamily: fonts.heavy, fontSize: 20, color: palette.white },
  sectionTitle: { fontFamily: fonts.heavy, fontSize: 18, marginBottom: 12 },
  sectionTitleFlush: { marginBottom: 0 },
  sectionBlock: { gap: 8 },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editLink: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal, marginBottom: 12 },
  previewPill: { position: 'absolute', top: 110, alignSelf: 'center', backgroundColor: palette.yellow, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  previewPillText: { fontFamily: fonts.heavy, fontSize: 13, color: palette.nightRoad },
  featureGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  featureTile: {
    width: '31%',
    borderRadius: 18,
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 6,
    gap: 8,
  },
  // Artwork is 71×50. The design shows it 40 tall with the width left natural (~57).
  featureIcon: { width: 57, height: 40 },
  featureLabel: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 16, textAlign: 'center' },
  about: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24 },
  readMore: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal, marginTop: 8 },
  reviewHead: { marginBottom: 12 },
  reviewRow: { gap: 12, paddingRight: 8 },
  reviewCard: { width: 260, borderWidth: 1, borderRadius: 20, padding: 14, gap: 4 },
  reviewName: { fontFamily: fonts.heavy, fontSize: 15 },
  reviewMonth: { fontFamily: fonts.semibold, fontSize: 13 },
  reviewBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  mapWrap: { height: 190, borderRadius: 22, overflow: 'hidden' },
  map: { flex: 1 },
  mapChip: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    backgroundColor: 'rgba(254,255,255,0.9)',
    borderRadius: radius.button,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  mapChipText: { fontFamily: fonts.heavy, fontSize: 13, color: palette.nightRoad },
  mapNote: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, marginTop: -10 },
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  stickyInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 48,
  },
  stickyTitleWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 14 },
  stickyTitle: { fontFamily: fonts.heavy, fontSize: 16, maxWidth: '46%' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'column',
    alignItems: 'stretch',
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  priceBlock: { flex: 1, minWidth: 0 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  dayPrice: { fontFamily: fonts.display, fontSize: 22 },
  perDay: { fontFamily: fonts.semibold, fontSize: 14 },
  offPill: { marginLeft: 6, backgroundColor: palette.yellow, borderRadius: radius.button, paddingHorizontal: 8, paddingVertical: 2 },
  offText: { fontFamily: fonts.heavy, fontSize: 12, color: palette.nightRoad },
  dateLink: { fontFamily: fonts.semibold, fontSize: 14, textDecorationLine: 'underline', marginTop: 2 },
  struck: { textDecorationLine: 'line-through', fontFamily: fonts.semibold },
  continueBtn: {
    minWidth: 132,
    paddingHorizontal: 22,
    height: 54,
    borderRadius: radius.button,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueLabel: { fontFamily: fonts.heavy, fontSize: 17, color: palette.white },
  extraRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  extraChip: { borderRadius: radius.button, paddingHorizontal: 12, paddingVertical: 8 },
  extraChipText: { fontFamily: fonts.heavy, fontSize: 14 },
});
