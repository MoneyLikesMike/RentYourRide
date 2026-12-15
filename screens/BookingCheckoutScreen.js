import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { uiScale } from '../utils/uiScale';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  ScrollView,
  TextInput,
  Image,
  Modal,
  Alert,
  Animated,
  Linking,
  Platform,
  Switch,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, palette, shadow, useThemeColors } from '../constants/theme';
import DatesTakenNote from '../components/ui/DatesTakenNote';
import { openCardDeclined } from './CardDeclinedScreen';
import { bookedRangeLabel, isDatesTakenError } from './DatesJustBookedScreen';
import { maybeOpenNotificationPrompt } from '../services/notificationPrompt';
import { isSessionExpiredError } from '../services/sessionGate';
import Button from '../components/ui/Button';
import BottomActions from '../components/ui/BottomActions';
import IconButton from '../components/ui/IconButton';
import Sheet from '../components/ui/Sheet';
import TermsCheckbox from '../components/ui/TermsCheckbox';
import { useReduceMotion } from '../components/ui/useRiseIn';
import { Ionicons } from '@expo/vector-icons';
import { getListingDisplayRating } from '../utils/listingRating';
import MapView, { Marker } from 'react-native-maps';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { selectionBillingDays } from '../utils/rentalTripDays';
import {
  formatSearchDateRangeShort,
  getTimeToMinutes,
  resolveBookingDates,
  timeStringFromMinutes,
} from '../utils/bookingDatesDefaults';
import { useFocusEffect } from '@react-navigation/native';
import { usePaymentMethods } from '../context/PaymentMethodsContext';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { useUserProfile } from '../context/UserProfileContext';
import { useAuth } from '../context/AuthContext';
import * as bookingsApi from '../services/bookingsApi';
import { isRemoteListingId } from '../utils/listingId';
import { rideLabel } from '../utils/rideLabel';
import CardBrandBadge from '../components/CardBrandBadge';
import { TRIP_FEE_DISCLOSURE_TEXT } from '../constants/tripFeeDisclosure';
import GooglePlacesAutocompleteField from '../components/GooglePlacesAutocompleteField';
import { getCurrentCoordinates } from '../utils/currentLocation';
import { reverseGeocode } from '../services/geocodeApi';
import { MAP_PROVIDER } from '../utils/mapProvider';
import {
  getUseTravelCreditAtCheckout,
  setUseTravelCreditAtCheckout,
} from '../constants/travelCreditPrefs';
import { getReferralsSummary } from '../services/referralsApi';
import { isApplePayConfigured } from '../constants/stripe';
import { useApplePayCheckout } from '../hooks/useApplePayCheckout';
import ApplePayCheckoutButton from '../components/ApplePayCheckoutButton';
import { formatPaymentMethodLabel, hostReplyDeadlineMs } from '../utils/walletLabels';
import { ensureIdentityVerified, registerVerifySheet } from '../utils/verificationGates';
import { getDevVerificationMode } from '../utils/devVerification';
import { hostReplyPhrase } from '../utils/hostReplyTime';
import { listingTimeNote } from '../utils/guestPickupTimes';
import VerifyBeforeBookingSheet from '../components/verify/VerifyBeforeBookingSheet';
import { bookingOverlapsListingBlocks, resolveListingCalendarData } from '../utils/listingAvailability';
import { getListing } from '../services/listingsApi';
import { listingPhotoUrls } from '../utils/listingPhotos';
import { formatApproximatePickup } from '../utils/approximateLocation';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { navigateToUserProfile, navigateToAddCard } from '../utils/navigateRootStack';
import { carTimeNote } from '../utils/carTime';
import {
  listingTripConstraints,
  tripLengthRejectionMessage,
} from '../utils/tripConstraints';

const scale = uiScale;
// Match listing detail CTA: content band + flush yellow/teal into the home-indicator.
const TERMS_URL = 'https://app.rentyourride.ca/terms-conditions?section=terms-of-service';
const PRIVACY_URL = 'https://app.rentyourride.ca/terms-conditions?section=privacy';
const CANCELLATION_POLICY_URL = 'https://app.rentyourride.ca/terms-conditions?section=cancelation';
const FREE_CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;

function openLegalUrl(url) {
  Linking.openURL(url).catch(() => {});
}

/** Trip start as a local Date from booking date + startTime. */
function resolveTripStartDate(bookingDates) {
  if (bookingDates?.start == null) return null;
  const start = new Date(bookingDates.start);
  if (Number.isNaN(start.getTime())) return null;
  const mins = getTimeToMinutes(bookingDates.startTime || '10:00 AM');
  start.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return start;
}

/**
 * Free-cancel deadline = trip start − 24 hours (guest cancellation policy).
 * Shown as the same date/time style as Start / End on checkout.
 */
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatFreeCancelParts(bookingDates) {
  const start = resolveTripStartDate(bookingDates);
  if (!start) return null;
  const until = new Date(start.getTime() - FREE_CANCEL_WINDOW_MS);
  return {
    date: `${SHORT_MONTHS[until.getMonth()]} ${until.getDate()}`,
    time: timeStringFromMinutes(until.getHours() * 60 + until.getMinutes()),
    ended: until.getTime() <= Date.now(),
  };
}

function formatMoney(value) {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  const body = Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
  return `$${body}`;
}

function TealIcon({ children }) {
  return (
    <View style={iconStyles.slot}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
        {children}
      </Svg>
    </View>
  );
}

function CalendarIcon() {
  return (
    <TealIcon>
      <Path d="M4 8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8z" stroke={palette.teal} strokeWidth={2} />
      <Path d="M4 10h16M9 3v4M15 3v4" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
    </TealIcon>
  );
}

function ShieldIcon() {
  return (
    <TealIcon>
      <Path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" stroke={palette.teal} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M9 12l2 2 4-4" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </TealIcon>
  );
}

function PinIcon({ size = 20 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" stroke={palette.teal} strokeWidth={2} strokeLinejoin="round" />
      <Circle cx="12" cy="9.5" r="2.5" stroke={palette.teal} strokeWidth={2} />
    </Svg>
  );
}

function GaugeIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M4.2 17.5a8.5 8.5 0 1 1 15.6 0" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
      <Path d="M12 13.2l4-4" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
      <Circle cx="12" cy="13.6" r="1.4" fill={palette.teal} />
      <Path d="M7 17.5h10" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function CardIcon() {
  return (
    <TealIcon>
      <Path d="M3 6h18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" stroke={palette.teal} strokeWidth={2} />
      <Path d="M1 10h22M7 15h4" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
    </TealIcon>
  );
}

function LocateIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="7" stroke={palette.teal} strokeWidth={2} />
      <Circle cx="12" cy="12" r="2.6" fill={palette.teal} />
      <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function SearchIcon({ color = '#969D9F' }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth={2} />
      <Path d="M20 20l-3.5-3.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function ExtraCheck({ on }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(on ? 1 : 0.85)).current;
  useEffect(() => {
    if (reduce) {
      scale.setValue(on ? 1 : 0.85);
      return undefined;
    }
    Animated.spring(scale, { toValue: on ? 1 : 0.85, speed: 20, bounciness: 6, useNativeDriver: true }).start();
    return undefined;
  }, [on, reduce, scale]);
  return (
    <Animated.View
      style={[
        iconStyles.check,
        {
          borderColor: on ? colors.primary : colors.checkboxBorder,
          backgroundColor: on ? colors.primary : 'transparent',
          transform: [{ scale }],
        },
      ]}
    >
      {on ? (
        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
          <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={colors.onPrimary} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : null}
    </Animated.View>
  );
}

function PriceLine({ label, amount, emphasis }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const rise = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      rise.setValue(1);
      return undefined;
    }
    rise.setValue(0);
    Animated.timing(rise, { toValue: 1, duration: 280, useNativeDriver: true }).start();
    return undefined;
  }, [label, amount, reduce, rise]);
  const color = emphasis ? colors.success : colors.textSecondary;
  return (
    <Animated.View
      style={[
        iconStyles.priceLine,
        {
          opacity: rise,
          transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }],
        },
      ]}
    >
      <Text style={[iconStyles.priceLabel, { color, fontFamily: emphasis ? fonts.heavy : fonts.semibold }]}>{label}</Text>
      <Text style={[iconStyles.priceLabel, { color: emphasis ? colors.success : colors.text, fontFamily: emphasis ? fonts.heavy : fonts.semibold }]}>{amount}</Text>
    </Animated.View>
  );
}

const iconStyles = StyleSheet.create({
  slot: { width: 24, alignItems: 'center' },
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priceLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  priceLabel: { fontSize: 15, lineHeight: 20 },
});


function paymentMethodName(method) {
  if (!method) return 'Add a payment method';
  if (method.type === 'paypal' || method.brand === 'paypal') return 'PayPal';
  return formatPaymentMethodLabel(method);
}

function hostFirstNameFrom(hostName) {
  const raw = String(hostName || '').trim();
  if (!raw) return 'Host';
  return raw.split(/\s+/)[0] || 'Host';
}

const parsePercent = (value) => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return 0;
  const numeric = Number(value.replace('%', '').trim());
  return Number.isFinite(numeric) ? numeric : 0;
};

function isCardPaymentMethod(m) {
  if (!m) return false;
  if (m.type === 'paypal' || m.brand === 'paypal') return false;
  return true;
}

function checkoutMethodSubtitle(m) {
  if (!m) return '';
  return formatPaymentMethodLabel(m);
}

function normalizeCheckoutPaymentMethod(method) {
  if (!method) return null;
  const id = method.id || method.paymentMethodId;
  if (!id) return null;
  return { ...method, id };
}

function PaymentMethodIcons() {
  const iconBox = 22 * scale;
  return (
    <View style={styles.paymentHeaderIcons}>
      <View style={[styles.paymentHeaderIconBox, { width: iconBox, height: iconBox }]}>
        <View style={styles.paymentHeaderIconAppleInner}>
          <Text style={styles.paymentHeaderIconAppleText}>Pay</Text>
        </View>
      </View>
      <View
        style={[styles.paymentHeaderIconBox, { width: iconBox, height: iconBox }]}
        accessibilityLabel="Card"
      >
        <Svg width={16 * scale} height={11 * scale} viewBox="0 0 24 16" fill="none">
          <Path
            d="M2 2.5h20A1.5 1.5 0 0 1 23.5 4v8a1.5 1.5 0 0 1-1.5 1.5H2A1.5 1.5 0 0 1 .5 12V4A1.5 1.5 0 0 1 2 2.5z"
            stroke="#6A6A6A"
            strokeWidth={1.4}
          />
          <Path d="M1 6h22" stroke="#6A6A6A" strokeWidth={1.4} />
        </Svg>
      </View>
    </View>
  );
}

function CheckoutBrandChip({ method }) {
  if (!method) return null;
  if (method.walletType === 'apple_pay' || method.type === 'apple_pay' || method.brand === 'apple_pay') {
    return (
      <View style={[checkoutChipStyles.chip, { backgroundColor: '#000000' }]}>
        <Text style={checkoutChipStyles.chipText}>APPLE PAY</Text>
      </View>
    );
  }
  return <CardBrandBadge brand={method.brand} type={method.type} size="sm" />;
}

const checkoutChipStyles = StyleSheet.create({
  chip: {
    width: 52 * scale,
    height: 32 * scale,
    borderRadius: 4 * scale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 8 * scale,
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
});

export default function BookingCheckoutScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const reduceMotion = useReduceMotion();
  const { listing = {}, bookingDates: routeBookingDates } = route.params || {};
  const bookingDates = useMemo(() => resolveBookingDates(routeBookingDates), [routeBookingDates]);
  const { methods, defaultMethodId, refreshFromApi } = usePaymentMethods();
  const { addGuestBooking } = useGuestBookings();
  const { firstName, lastName, photoUri: profilePhotoUri } = useUserProfile();
  const { isAuthenticated, isReady } = useAuth();
  const { supported: applePaySupported, savePaymentMethod } = useApplePayCheckout();
  const [quotePricing, setQuotePricing] = useState(null);
  const [useTravelCredit, setUseTravelCredit] = useState(true);
  const [creditBalance, setCreditBalance] = useState(0);
  const [declinedLast4, setDeclinedLast4] = useState(() => new Set());
  const [selectedMethodId, setSelectedMethodId] = useState(null);
  const [paymentPickerVisible, setPaymentPickerVisible] = useState(false);
  const [verifyVisible, setVerifyVisible] = useState(false);
  const verifyResolveRef = useRef(null);
  const finishVerify = useCallback((ok) => {
    setVerifyVisible(false);
    const resolve = verifyResolveRef.current;
    verifyResolveRef.current = null;
    resolve?.(ok);
  }, []);
  const openVerifySheet = useCallback(
    () =>
      new Promise((resolve) => {
        verifyResolveRef.current = resolve;
        setVerifyVisible(true);
      }),
    [],
  );
  useFocusEffect(useCallback(() => registerVerifySheet(openVerifySheet), [openVerifySheet]));
  const [applePayLoading, setApplePayLoading] = useState(false);
  const [applePayError, setApplePayError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [datesTaken, setDatesTaken] = useState(false);
  const [confirmedPaymentIntentId, setConfirmedPaymentIntentId] = useState(null);
  const [applePayMethod, setApplePayMethod] = useState(null);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(null);
  // Still have this car? Then these dates extend the trip instead of booking again (server decides, we show it).
  const [autoExtend, setAutoExtend] = useState(null);
  const [autoExtendNonce, setAutoExtendNonce] = useState(0);
  useEffect(() => {
    let live = true;
    setAutoExtend(null);
    if (!isAuthenticated || !isReady || !isRemoteListingId(listing?.id) || bookingDates?.start == null || bookingDates?.end == null) {
      return undefined;
    }
    bookingsApi
      .previewAutoExtend({ listingId: String(listing.id), bookingDates })
      .then((result) => {
        if (live && result) setAutoExtend(result);
      })
      .catch(() => {
        /* a normal booking is always the fallback */
      });
    return () => {
      live = false;
    };
  }, [isAuthenticated, isReady, listing?.id, bookingDates, autoExtendNonce]);
  const extending = autoExtend?.applies === true;

  const checkoutSessionKey = useMemo(() => {
    const lid =
      listing?.id != null && listing.id !== ''
        ? String(listing.id)
        : `${listing?.title || ''}|${listing?.pickupAddress || ''}|${String(listing?.pricePerDay ?? '')}`;
    return `${lid}|${bookingDates?.start ?? ''}|${bookingDates?.end ?? ''}`;
  }, [listing?.id, listing?.title, listing?.pickupAddress, listing?.pricePerDay, bookingDates?.start, bookingDates?.end]);

  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [mapRegion, setMapRegion] = useState({
    latitude: typeof listing?.latitude === 'number' ? listing.latitude : 49.8951,
    longitude: typeof listing?.longitude === 'number' ? listing.longitude : -97.1384,
    latitudeDelta: 0.02,
    longitudeDelta: 0.02,
  });
  const [extraUnlimitedKm, setExtraUnlimitedKm] = useState(false);
  const [extraPrepaidFuel, setExtraPrepaidFuel] = useState(false);
  const [extraPrepaidClean, setExtraPrepaidClean] = useState(false);
  const [introMessage, setIntroMessage] = useState('');
  const [addressFocused, setAddressFocused] = useState(false);
  const [agreedToTerms, setAgreedToTerms] = useState(false);

  const showApplePayButton =
    Platform.OS === 'ios' && isApplePayConfigured() && applePaySupported && isAuthenticated && isReady;

  const cardMethods = useMemo(() => (methods || []).filter(isCardPaymentMethod), [methods]);

  // Native stack can reuse this screen; reset local state when listing or trip changes
  useEffect(() => {
    setMapRegion({
      latitude: typeof listing?.latitude === 'number' ? listing.latitude : 49.8951,
      longitude: typeof listing?.longitude === 'number' ? listing.longitude : -97.1384,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    });
    setDeliveryEnabled(false);
    setDeliveryLocation('');
    setMapModalVisible(false);
    setExtraUnlimitedKm(false);
    setExtraPrepaidFuel(false);
    setExtraPrepaidClean(false);
    setIntroMessage('');
    setAgreedToTerms(false);
    setSelectedMethodId(null);
    setConfirmedPaymentIntentId(null);
    setApplePayMethod(null);
    setApplePayError('');
    setSubmitting(false);
    submittingRef.current = false;
    // One key per checkout session so double-taps reuse the same server booking.
    idempotencyKeyRef.current = `book_${checkoutSessionKey}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutSessionKey]);

  useFocusEffect(
    useCallback(() => {
      setSelectedMethodId((prev) => {
        if (!prev) return prev;
        return cardMethods.some((m) => m.id === prev) ? prev : null;
      });
      let cancelled = false;
      if (isAuthenticated && isReady) {
        bookingsApi
          .listBookings('guest')
          .then((rows) => {
            if (cancelled) return;
            const found = new Set();
            (Array.isArray(rows) ? rows : []).forEach((booking) => {
              const charges = booking?.afterTripCharges;
              if (String(charges?.status || '') !== 'declined') return;
              const last4 = charges.last4 || charges.cardLast4 || booking?.selectedPaymentMethod?.last4;
              if (last4) found.add(String(last4));
            });
            setDeclinedLast4(found);
          })
          .catch(() => {});
      }
      return () => {
        cancelled = true;
      };
    }, [cardMethods, isAuthenticated, isReady])
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [pref, summary] = await Promise.all([
          getUseTravelCreditAtCheckout(),
          getReferralsSummary().catch(() => null),
        ]);
        if (cancelled) return;
        setUseTravelCredit(pref === true);
        setCreditBalance(Number(summary?.creditsBalance || 0));
      } catch {
        if (!cancelled) setCreditBalance(0);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [checkoutSessionKey]);

  const selectedPaymentMethod = useMemo(() => {
    if (applePayMethod) return applePayMethod;
    if (!cardMethods.length) return null;
    if (selectedMethodId && cardMethods.some((m) => m.id === selectedMethodId)) {
      return cardMethods.find((m) => m.id === selectedMethodId);
    }
    if (defaultMethodId && cardMethods.some((m) => m.id === defaultMethodId)) {
      return cardMethods.find((m) => m.id === defaultMethodId);
    }
    return cardMethods[0];
  }, [cardMethods, defaultMethodId, selectedMethodId, applePayMethod]);

  const sortedPaymentMethods = useMemo(() => {
    const copy = [...cardMethods];
    copy.sort((a, b) => {
      const aDef = a.id === defaultMethodId ? 0 : 1;
      const bDef = b.id === defaultMethodId ? 0 : 1;
      return aDef - bDef;
    });
    return copy;
  }, [cardMethods, defaultMethodId]);

  const pricePerDay = Number(listing.pricePerDay) || 40;
  const deliveryFee = Number(listing.deliveryPrice) || 0;
  const kmPerDayRaw = listing.dailyKm || '200 km/day';
  const kmPerDayNumber = Number(String(kmPerDayRaw).replace(/[^\d]/g, '')) || 200;
  const overageRaw = Number(listing?.extras?.kmOverageFee ?? listing?.kmOverageFee);
  const overageFee = Number.isFinite(overageRaw) && overageRaw > 0 ? overageRaw : 0.25;
  const canDeliver = deliveryFee > 0;
  const pickupAddress = listing.pickupAddress || 'Winnipeg, MB R3N1P1';
  const vehicleTitle = rideLabel(listing);
  const hostName = listing.hostName || 'Host';
  const hostFirst = hostFirstNameFrom(hostName);
  const hostPhotoUri = useMemo(
    () => resolveMediaUrl(listing.hostPhotoUri),
    [listing.hostPhotoUri],
  );
  const listingThumbUri = useMemo(() => {
    const urls = listingPhotoUrls(listing.photos);
    return urls[0] || null;
  }, [listing.photos]);
  const locationDisplay = formatApproximatePickup({
    city: listing.city,
    pickupAddress: listing.pickupAddress,
    province: listing.province,
  });
  const freeCancelParts = useMemo(
    () => formatFreeCancelParts(bookingDates),
    [bookingDates],
  );
  const isInstantBooking = listing.instantBooking === true;

  const dateRangeText = formatSearchDateRangeShort(bookingDates).replace(' - ', ' – ');
  const pickupTime = bookingDates.startTime || '10:00 AM';
  const displayRating = getListingDisplayRating(listing);
  const hostReplyTime = hostReplyPhrase(listing);
  const segmentX = useRef(new Animated.Value(0)).current;

  const openHostProfile = useCallback(() => {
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
  }, [navigation, listing, hostName, hostPhotoUri]);

  const tripDays = useMemo(() => {
    if (bookingDates?.start == null || bookingDates?.end == null) return 1;
    return selectionBillingDays(
      bookingDates.start,
      bookingDates.end,
      bookingDates.startTime,
      bookingDates.endTime,
    );
  }, [bookingDates?.start, bookingDates?.end, bookingDates?.startTime, bookingDates?.endTime]);

  useEffect(() => {
    let cancelled = false;
    if (
      !isAuthenticated ||
      !isReady ||
      !isRemoteListingId(listing?.id) ||
      bookingDates?.start == null ||
      bookingDates?.end == null
    ) {
      setQuotePricing(null);
      return undefined;
    }
    (async () => {
      try {
        const q = await bookingsApi.quoteBooking({
          listingId: String(listing.id),
          bookingDates,
          extraUnlimitedKm,
          extraPrepaidFuel,
          extraPrepaidClean,
          deliveryEnabled: !!(deliveryEnabled && canDeliver),
        });
        if (!cancelled) setQuotePricing(q);
      } catch {
        if (!cancelled) setQuotePricing(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    isAuthenticated,
    isReady,
    listing?.id,
    bookingDates?.start,
    bookingDates?.end,
    bookingDates?.startTime,
    bookingDates?.endTime,
    extraUnlimitedKm,
    extraPrepaidFuel,
    extraPrepaidClean,
    deliveryEnabled,
    canDeliver,
  ]);

  const weeklyDiscountPct = parsePercent(listing.weeklyDiscount);
  const monthlyDiscountPct = parsePercent(listing.monthlyDiscount);

  const baseTripSubtotal = pricePerDay * tripDays;
  /** Monthly (30+ inclusive days) takes precedence over weekly (7+ days) when both thresholds apply */
  const appliesMonthlyDiscount = tripDays >= 30 && monthlyDiscountPct > 0;
  const appliesWeeklyDiscount = tripDays >= 7 && weeklyDiscountPct > 0 && !appliesMonthlyDiscount;

  const discountMultiplier = appliesMonthlyDiscount
    ? 1 - monthlyDiscountPct / 100
    : appliesWeeklyDiscount
      ? 1 - weeklyDiscountPct / 100
      : 1;
  const discountedTripSubtotal = Math.max(0, baseTripSubtotal * discountMultiplier);
  const tripDiscountSavings = Math.max(0, baseTripSubtotal - discountedTripSubtotal);

  const unlimitedKmFee = extraUnlimitedKm ? 150 : 0;
  const prepaidFuelFee = extraPrepaidFuel ? 80 : 0;
  const prepaidCleanFee = extraPrepaidClean ? 50 : 0;
  const selectedDeliveryFee = deliveryEnabled && canDeliver ? deliveryFee : 0;
  const extrasSubtotal = unlimitedKmFee + prepaidFuelFee + prepaidCleanFee + selectedDeliveryFee;
  const subtotal = discountedTripSubtotal + extrasSubtotal;
  // Platform trip fee: 10% of daily rental only (after trip-length discount), not extras/delivery
  const tripFee = discountedTripSubtotal * 0.1;
  const grandTotal = subtotal + tripFee;

  const effectiveTripDays = quotePricing?.tripDays ?? tripDays;
  const effectiveDiscountedTripSubtotal =
    quotePricing?.discountedTripSubtotal ?? discountedTripSubtotal;
  const effectiveBaseTripSubtotal = quotePricing?.baseTripSubtotal ?? baseTripSubtotal;
  const effectiveTripDiscountSavings = quotePricing?.tripDiscountSavings ?? tripDiscountSavings;
  const effectiveTripFee = quotePricing?.tripFee ?? tripFee;
  const effectiveSubtotal = quotePricing?.subtotal ?? subtotal;
  const effectiveGrandTotal = quotePricing?.grandTotal ?? grandTotal;
  const effectiveKmLabel = quotePricing?.kmIncludedLabel
    ? quotePricing.kmIncludedLabel
    : extraUnlimitedKm
      ? 'Unlimited kilometres'
      : `${kmPerDayNumber * effectiveTripDays} km`;

  const selectedExtras = [
    extraPrepaidClean ? { key: 'clean', label: 'Prepaid cleaning', amount: prepaidCleanFee, icon: require('../assets/icons/cleanCar.png') } : null,
    extraUnlimitedKm ? { key: 'kms', label: 'Unlimited kilometres', amount: unlimitedKmFee, icon: require('../assets/icons/road.png') } : null,
    extraPrepaidFuel ? { key: 'fuel', label: 'Prepaid fuel', amount: prepaidFuelFee, icon: require('../assets/icons/fuel.png') } : null,
    selectedDeliveryFee > 0 ? { key: 'delivery', label: 'Delivery', amount: selectedDeliveryFee, icon: require('../assets/icons/shorttrip.png') } : null,
  ].filter(Boolean);

  const openCheckoutCalendar = useCallback(() => {
    const tripConstraints = listingTripConstraints(listing);
    navigation.navigate('CalendarScreen', {
      mode: 'booking',
      returnTo: 'BookingCheckoutScreen',
      listing,
      bookingDates,
      bookingSessionKey: Date.now(),
      savedCalendarData: resolveListingCalendarData(listing) || undefined,
      minTripConstraint: tripConstraints.min,
      maxTripConstraint: tripConstraints.max,
    });
  }, [bookingDates, listing, navigation]);

  const submitBooking = useCallback(
    async ({ paymentIntentId = confirmedPaymentIntentId, paymentMethod = selectedPaymentMethod } = {}) => {
      // Hard lock: ignore double-taps while the first request is in flight.
      if (submittingRef.current) return null;
      if (!agreedToTerms) {
        Alert.alert(
          'Agreement required',
          'Please agree to the total, Terms of Service, cancellation policy, and privacy policy before booking.',
        );
        return null;
      }
      submittingRef.current = true;
      setSubmitting(true);
      let succeeded = false;
      try {
        if (!(await ensureIdentityVerified(navigation, {
          alertTitle: 'Verify your account to book',
          sheet: true,
          continueIfLicencePending: true,
        }))) {
          Alert.alert('Could not send your request', 'Verify your licence, then try again.');
          return null;
        }
        if (!normalizeCheckoutPaymentMethod(paymentMethod) && !paymentIntentId) {
          Alert.alert('Payment required', 'Add or select a payment method before booking.');
          return null;
        }
        const normalizedPaymentMethod = normalizeCheckoutPaymentMethod(paymentMethod) || paymentMethod;
        if (!extending && isRemoteListingId(listing?.id) && bookingDates?.start != null && bookingDates?.end != null) {
          let blockSource = listing;
          try {
            const fresh = await getListing(String(listing.id));
            if (fresh) blockSource = fresh;
          } catch (_) {
            /* use listing snapshot */
          }
          if (bookingOverlapsListingBlocks(bookingDates, resolveListingCalendarData(blockSource) || blockSource, blockSource)) {
            navigation.navigate('DatesJustBookedScreen', {
              range: bookedRangeLabel(bookingDates),
              listing,
              bookingDates,
            });
            return null;
          }
          const lengthError = tripLengthRejectionMessage(bookingDates, blockSource);
          if (lengthError) {
            Alert.alert('Trip length not allowed', lengthError);
            return null;
          }
          setDatesTaken(false);
        }
        if (!idempotencyKeyRef.current) {
          idempotencyKeyRef.current = `book_${checkoutSessionKey}_${Date.now()}_${Math.random()
            .toString(36)
            .slice(2, 10)}`;
        }
        const guestName = [firstName, lastName].filter(Boolean).join(' ').trim() || 'Guest';
        const dropAddr =
          deliveryEnabled && canDeliver && deliveryLocation?.trim()
            ? deliveryLocation.trim()
            : pickupAddress;
        const bookingPayload = {
          idempotencyKey: idempotencyKeyRef.current,
          instantBooking: listing.instantBooking === true,
          guestName,
          guestPhotoUri: profilePhotoUri || null,
          listingSnapshot: {
            id: listing.id,
            title: rideLabel(listing),
            photos: listing.photos,
            pickupAddress: listing.pickupAddress,
            hostName: listing.hostName,
            hostPhotoUri: listing.hostPhotoUri,
            // Contact / VIN / plate come from the booking API after confirm
            // (server listingSnapshot) — public listing no longer returns them.
            hostEmail: listing.hostEmail,
            hostPhone: listing.hostPhone,
            year: listing.year ?? listing.vehicleData?.year,
            make: listing.make ?? listing.vehicleData?.make,
            model: listing.model ?? listing.vehicleData?.model,
            vin: listing.vin ?? listing.vehicleData?.vin,
            licensePlate: listing.licensePlate,
            licenseProvince: listing.licenseProvince,
            vehicleData: listing.vehicleData ? { ...listing.vehicleData } : undefined,
          },
          bookingDates: { ...(bookingDates || {}) },
          pickupAddress,
          dropoffAddress: dropAddr,
          deliveryEnabled: !!(deliveryEnabled && canDeliver),
          extras: selectedExtras.map((e) => ({ key: e.key, label: e.label, amount: e.amount })),
          introMessage: introMessage.trim(),
          pricing: {
            tripDays: effectiveTripDays,
            pricePerDay,
            baseTripSubtotal: effectiveBaseTripSubtotal,
            discountedTripSubtotal: effectiveDiscountedTripSubtotal,
            tripDiscountSavings: effectiveTripDiscountSavings,
            appliesWeeklyDiscount,
            appliesMonthlyDiscount,
            weeklyDiscountPct,
            monthlyDiscountPct,
            unlimitedKmFee,
            prepaidFuelFee,
            prepaidCleanFee,
            selectedDeliveryFee,
            subtotal: effectiveSubtotal,
            tripFee: effectiveTripFee,
            grandTotal: effectiveGrandTotal,
            hostReceiveTotal: Math.max(0, Number(effectiveSubtotal) || 0),
            kmIncludedLabel: effectiveKmLabel,
          },
          selectedPaymentMethod: normalizedPaymentMethod,
          stripePaymentIntentId: paymentIntentId || null,
          ...(extending ? { autoExtend: { tripId: autoExtend.tripId } } : {}),
        };
        const verificationBlocked = (error) =>
          error?.cause?.body?.code === 'VERIFICATION_INCOMPLETE' ||
          String(error?.message || '').includes('license verification');
        const previewSavedRequest = () => {
          succeeded = true;
          navigation.navigate('RequestSavedScreen', {
            listing,
            bookingDates,
            bookingId: null,
            pickupAddress,
          });
          return 'preview';
        };
        let saved;
        try {
          const cap = Number(quotePricing?.travelCreditCap ?? 0);
          const applyCredits = useTravelCredit
            ? Math.max(
                0,
                Math.min(
                  creditBalance,
                  Number.isFinite(cap) && cap > 0 ? cap : creditBalance,
                ),
              )
            : 0;
          saved = await addGuestBooking(
            extending
              ? bookingPayload
              : {
                  ...bookingPayload,
                  useTravelCredit: useTravelCredit === true,
                  ...(applyCredits > 0 ? { creditsToApply: applyCredits } : {}),
                },
          );
        } catch (e) {
          if (
            typeof __DEV__ !== 'undefined' &&
            __DEV__ &&
            getDevVerificationMode() === 'pending' &&
            verificationBlocked(e)
          ) {
            return previewSavedRequest();
          }
          if (extending && e?.cause?.body?.code === 'AUTO_EXTEND_CHANGED') {
            Alert.alert('Your trip changed', e?.cause?.body?.message || e?.message || 'Please check the details and try again.');
            setAutoExtendNonce((n) => n + 1);
            return null;
          }
          if (!verificationBlocked(e)) {
            if (isDatesTakenError(e)) {
              navigation.navigate('DatesJustBookedScreen', {
                range: bookedRangeLabel(bookingDates),
                listing,
                bookingDates,
              });
            } else if (!isSessionExpiredError(e) && !openCardDeclined(navigation, e)) {
              Alert.alert(
                'Booking not saved',
                e?.message ||
                  'This trip could not be saved to the server. Messaging and trip updates require a synced booking.',
              );
            }
            return null;
          }
          const ok = await ensureIdentityVerified(navigation, {
            alertTitle: 'Verify your account to book',
            sheet: true,
            forceSheet: true,
            fromServer: true,
            continueIfLicencePending: true,
          });
          if (!ok) return null;
          try {
            saved = await addGuestBooking(bookingPayload);
          } catch (retryError) {
            if (verificationBlocked(retryError)) return null;
            if (isDatesTakenError(retryError)) {
              navigation.navigate('DatesJustBookedScreen', {
                range: bookedRangeLabel(bookingDates),
                listing,
                bookingDates,
              });
            } else if (!isSessionExpiredError(retryError) && !openCardDeclined(navigation, retryError)) {
              Alert.alert(
                'Could not send your request',
                retryError?.message || 'This trip could not be saved. Try again.',
              );
            }
            return null;
          }
        }
        succeeded = true;
        maybeOpenNotificationPrompt('request');
        const bookingId = saved?.id ?? saved;
        if (saved?.autoExtended) {
          // Same result screens as an extension from the trip: requested (host to answer) or approved.
          const done = saved.autoExtended;
          navigation.navigate('ExtensionResultScreen', {
            bookingId: done.tripId || bookingId,
            outcome: done.outcome,
            days: done.days,
            amount: done.amount,
            newEndMs: done.newEndMs,
            previousEndMs: done.previousEndMs,
          });
          return bookingId;
        }
        const savedStatus = saved?.status;
        const screen =
          savedStatus === 'awaiting_verification'
            ? 'RequestSavedScreen'
            : listing.instantBooking === true
              ? 'YoureBookedScreen'
              : 'RequestSentScreen';
        const tripAddress =
          savedStatus === 'confirmed' ||
          savedStatus === 'checkin_pending' ||
          savedStatus === 'active'
            ? saved?.deliveryEnabled && saved?.dropoffAddress
              ? saved.dropoffAddress
              : saved?.pickupAddress || ''
            : '';
        navigation.navigate(screen, {
          listing,
          bookingDates: saved?.bookingDates || bookingDates,
          selectedPaymentMethod: normalizedPaymentMethod,
          bookingId,
          pickupAddress: tripAddress,
        });
        return bookingId;
      } finally {
        if (succeeded) {
          // Stay locked so back-navigation cannot re-submit this checkout session.
          setSubmitting(true);
        } else {
          submittingRef.current = false;
          setSubmitting(false);
        }
      }
    },
    [
      addGuestBooking,
      agreedToTerms,
      checkoutSessionKey,
      appliesMonthlyDiscount,
      appliesWeeklyDiscount,
      bookingDates,
      canDeliver,
      confirmedPaymentIntentId,
      deliveryEnabled,
      deliveryLocation,
      effectiveBaseTripSubtotal,
      effectiveDiscountedTripSubtotal,
      effectiveGrandTotal,
      effectiveKmLabel,
      effectiveSubtotal,
      effectiveTripDays,
      effectiveTripDiscountSavings,
      effectiveTripFee,
      firstName,
      introMessage,
      lastName,
      listing,
      monthlyDiscountPct,
      navigation,
      pickupAddress,
      prepaidCleanFee,
      prepaidFuelFee,
      pricePerDay,
      profilePhotoUri,
      selectedExtras,
      selectedPaymentMethod,
      selectedDeliveryFee,
      unlimitedKmFee,
      weeklyDiscountPct,
      useTravelCredit,
      creditBalance,
      quotePricing,
      extending,
      autoExtend?.tripId,
    ],
  );

  const handleApplePay = useCallback(async () => {
    if (submittingRef.current || applePayLoading) return;
    if (!isAuthenticated || !isReady) {
      setApplePayError('Please sign in to pay with Apple Pay.');
      return;
    }
    setApplePayLoading(true);
    setApplePayError('');
    try {
      const pickupMs = Number(bookingDates?.start);
      const method = await savePaymentMethod({
        amountDollars: effectiveGrandTotal,
        instantBooking: listing?.instantBooking === true,
        pickupMs: Number.isFinite(pickupMs) ? pickupMs : null,
        deferredPaymentDateMs: hostReplyDeadlineMs({
          instantBooking: listing?.instantBooking === true,
          pickupMs: Number.isFinite(pickupMs) ? pickupMs : null,
        }),
      });
      setApplePayMethod(method);
      setConfirmedPaymentIntentId(null);
      await refreshFromApi();
      if (method.id) setSelectedMethodId(method.id);
    } catch (err) {
      setApplePayError(err?.message || 'Could not save Apple Pay.');
    } finally {
      setApplePayLoading(false);
    }
  }, [
    applePayLoading,
    bookingDates?.start,
    effectiveGrandTotal,
    isAuthenticated,
    isReady,
    listing?.instantBooking,
    refreshFromApi,
    savePaymentMethod,
  ]);

  const onStickyCtaPress = useCallback(async () => {
    if (!agreedToTerms) {
      Alert.alert(
        'Agreement required',
        'Please agree to the total, Terms of Service, cancellation policy, and privacy policy before booking.',
      );
      return;
    }
    try {
      await submitBooking();
    } catch (err) {
      Alert.alert('Booking failed', err?.message || 'Could not send booking request.');
    }
  }, [agreedToTerms, submitBooking]);

  const openCurrentLocationPicker = async () => {
    try {
      const coords = await getCurrentCoordinates();
      const nextRegion = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
      setMapRegion(nextRegion);
      setMapModalVisible(true);
    } catch (_) {
      /* permission denied */
    }
  };

  const confirmCurrentLocation = async () => {
    try {
      const geo = await reverseGeocode(mapRegion.latitude, mapRegion.longitude);
      setDeliveryLocation(geo.formatted || geo.city || `${mapRegion.latitude.toFixed(5)}, ${mapRegion.longitude.toFixed(5)}`);
    } finally {
      setMapModalVisible(false);
    }
  };

  const [segTrack, setSegTrack] = useState(0);
  useEffect(() => {
    const to = deliveryEnabled ? 1 : 0;
    if (reduceMotion) {
      segmentX.setValue(to);
      return undefined;
    }
    Animated.timing(segmentX, { toValue: to, duration: 300, useNativeDriver: true }).start();
    return undefined;
  }, [deliveryEnabled, reduceMotion, segmentX]);

  const deliveryAddress = deliveryLocation.trim();
  const requestReady = agreedToTerms && !(canDeliver && deliveryEnabled && !deliveryAddress);
  const cityLabel = locationDisplay || listing.city || 'your city';
  const discountName = appliesMonthlyDiscount ? 'Monthly' : 'Weekly';
  const discountPct = appliesMonthlyDiscount ? monthlyDiscountPct : weeklyDiscountPct;
  const priceLines = [
    {
      key: 'rental',
      label: `${formatMoney(pricePerDay)} × ${effectiveTripDays} day${effectiveTripDays === 1 ? '' : 's'}`,
      amount: formatMoney(effectiveTripDiscountSavings > 0 ? effectiveBaseTripSubtotal : effectiveDiscountedTripSubtotal),
    },
  ];
  if (effectiveTripDiscountSavings > 0) {
    priceLines.push({
      key: 'discount',
      label: `${discountName} discount (${discountPct}%)`,
      amount: `−${formatMoney(effectiveTripDiscountSavings)}`,
      emphasis: true,
    });
  }
  if (extraUnlimitedKm) priceLines.push({ key: 'km', label: 'Unlimited kilometres', amount: formatMoney(unlimitedKmFee) });
  if (extraPrepaidFuel) priceLines.push({ key: 'fuel', label: 'Prepaid fuel', amount: formatMoney(prepaidFuelFee) });
  if (extraPrepaidClean) priceLines.push({ key: 'clean', label: 'Prepaid cleaning', amount: formatMoney(prepaidCleanFee) });
  if (selectedDeliveryFee > 0) priceLines.push({ key: 'delivery', label: 'Delivery', amount: formatMoney(selectedDeliveryFee) });
  priceLines.push({ key: 'fee', label: 'Trip fee', amount: formatMoney(effectiveTripFee) });
  const travelCreditCap = Number(quotePricing?.travelCreditCap ?? 0);
  const applicableCredit = Math.max(
    0,
    Math.min(
      creditBalance,
      Number.isFinite(travelCreditCap) && travelCreditCap > 0 ? travelCreditCap : creditBalance,
    ),
  );
  const creditAppliedPreview =
    useTravelCredit && applicableCredit > 0 ? applicableCredit : 0;
  const displayGrandTotal = Math.max(0, effectiveGrandTotal - creditAppliedPreview);
  const kmTotalLabel = extraUnlimitedKm
    ? 'Unlimited'
    : `${(kmPerDayNumber * effectiveTripDays).toLocaleString('en-CA')} km`;
  const kmSub = extraUnlimitedKm
    ? 'Unlimited kilometres added. No overage fees.'
    : `${kmPerDayNumber.toLocaleString('en-CA')} km a day × ${effectiveTripDays} day${effectiveTripDays === 1 ? '' : 's'}. Then $${Number(overageFee.toFixed(2))} for each extra km.`;
  const paymentLabel = selectedPaymentMethod
    ? paymentMethodName(selectedPaymentMethod)
    : 'Add a payment method';
  const extras = [
    { key: 'km', on: extraUnlimitedKm, toggle: () => setExtraUnlimitedKm((v) => !v), name: 'Unlimited kilometres', sub: 'No overage fees', price: 150, icon: require('../assets/icons/road.png') },
    { key: 'fuel', on: extraPrepaidFuel, toggle: () => setExtraPrepaidFuel((v) => !v), name: 'Prepaid fuel', sub: 'Any fuel level', price: 80, icon: require('../assets/icons/fuel.png') },
    { key: 'clean', on: extraPrepaidClean, toggle: () => setExtraPrepaidClean((v) => !v), name: 'Prepaid cleaning', sub: 'Skip cleaning', price: 50, icon: require('../assets/icons/cleanCar.png') },
  ];
  const linkStyle = [styles.legalLink, { color: colors.link }];
  const toggleAgree = () => setAgreedToTerms((value) => !value);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <IconButton icon="back" onPress={() => navigation.goBack()} accessibilityLabel="Back" />
          <Text style={[styles.headerTitle, { color: colors.text }]} pointerEvents="none">
            {extending ? 'Extend your trip' : 'Review and request'}
          </Text>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="always"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.rideRow}>
          {listingThumbUri ? (
            <Image source={{ uri: listingThumbUri }} style={styles.ridePhoto} />
          ) : (
            <View style={[styles.ridePhoto, { backgroundColor: colors.fill }]} />
          )}
          <View style={styles.rideCopy}>
            <Text style={[styles.rideName, { color: colors.text }]} numberOfLines={2}>{vehicleTitle}</Text>
            <Text style={styles.rideHost} numberOfLines={1}>
              {displayRating != null ? <Text style={{ color: palette.yellow }}>★ </Text> : null}
              {displayRating != null ? (
                <Text style={{ color: colors.text, fontFamily: fonts.bold }}>{Number(displayRating).toFixed(1)} </Text>
              ) : null}
              <Text style={{ color: colors.textSecondary, fontFamily: fonts.semibold }}>
                {displayRating != null ? '· ' : ''}Hosted by {hostName}
              </Text>
            </Text>
          </View>
        </View>

        {autoExtend?.message ? (
          <View accessibilityRole="summary" style={[styles.notice, { backgroundColor: colors.tinted }]}>
            <Text style={[styles.noticeText, { color: colors.text }]}>{autoExtend.message}</Text>
          </View>
        ) : null}

        {extending ? null : (
        <View style={styles.group}>
          <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>Your trip</Text>
          <View style={[styles.card, { backgroundColor: colors.surface }, shadow.card]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit dates"
              onPress={openCheckoutCalendar}
              style={styles.listRow}
            >
              <CalendarIcon />
              <View style={styles.listCopy}>
                <Text style={[styles.listTitle, { color: colors.text }]}>{dateRangeText}</Text>
                <Text style={[styles.listSub, { color: colors.textSecondary }]}>
                  {`${pickupTime} pickup · ${effectiveTripDays} day${effectiveTripDays === 1 ? '' : 's'}`}
                </Text>
                {listingTimeNote(listing) ? (
                  <Text style={[styles.listSub, { color: colors.textSecondary }]}>{listingTimeNote(listing)}</Text>
                ) : null}
              </View>
              <Text style={[styles.edit, { color: colors.textSecondary }]}>Edit</Text>
            </Pressable>
            {freeCancelParts ? (
              <>
                <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
                <View style={styles.listRow}>
                  <ShieldIcon />
                  <View style={styles.listCopy}>
                    <Text style={[styles.listTitle, { color: colors.text }]}>
                      {freeCancelParts.ended ? 'Free cancellation has ended' : `Free cancellation until ${freeCancelParts.date}`}
                    </Text>
                    {freeCancelParts.ended ? null : (
                      <Text style={[styles.listSub, { color: colors.textSecondary }]}>
                        {`${freeCancelParts.time} · 24 hours before pickup`}
                      </Text>
                    )}
                  </View>
                </View>
              </>
            ) : null}
          </View>
        </View>
        )}

        {extending ? null : (
        <View style={[styles.group, styles.deliveryGroup]}>
          <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>How you'll get it</Text>
          <View style={[styles.card, styles.deliveryCard, { backgroundColor: colors.surface }, shadow.card]}>
            {canDeliver ? (
              <View
                accessibilityRole="tablist"
                style={[styles.segment, { backgroundColor: colors.fill }]}
                onLayout={(event) => setSegTrack(event.nativeEvent.layout.width)}
              >
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.segmentPill,
                    {
                      width: Math.max((segTrack - 8) / 2, 0),
                      backgroundColor: colors.surface,
                      transform: [{
                        translateX: segmentX.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, Math.max(segTrack / 2 - 4, 0)],
                        }),
                      }],
                    },
                  ]}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: !deliveryEnabled }}
                  onPress={() => setDeliveryEnabled(false)}
                  style={styles.segmentBtn}
                >
                  <Text style={[styles.segmentLabel, { color: colors.text }]}>Pick up</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: deliveryEnabled }}
                  onPress={() => setDeliveryEnabled(true)}
                  style={styles.segmentBtn}
                >
                  <Text maxFontSizeMultiplier={1.15} numberOfLines={1} style={[styles.segmentLabel, { color: colors.text }]}>Delivery · {formatMoney(deliveryFee)}</Text>
                </Pressable>
              </View>
            ) : null}
            {canDeliver && deliveryEnabled ? (
              <View>
                <Text style={[styles.messageLabel, { color: colors.textSecondary, marginBottom: 6, marginLeft: 4 }]}>Delivery address</Text>
                <GooglePlacesAutocompleteField
                  plainRows
                  placeholder="Search for an address"
                  types="address"
                  initialValue={deliveryLocation}
                  onChangeText={setDeliveryLocation}
                  onManualSubmit={setDeliveryLocation}
                  onFocus={() => setAddressFocused(true)}
                  onBlur={() => setAddressFocused(false)}
                  onPlaceSelected={({ selection }) => setDeliveryLocation(selection.query || '')}
                  enablePoweredByContainer
                  placeholderTextColor={colors.textTertiary}
                  containerStyle={[
                    styles.addressBox,
                    { backgroundColor: colors.fill, borderColor: addressFocused ? colors.primary : 'transparent' },
                  ]}
                  inputStyle={[styles.addressInput, { color: colors.text }]}
                  listViewStyle={[styles.suggestList, { backgroundColor: colors.surface, borderColor: colors.separator }]}
                  rowStyle={{ backgroundColor: colors.surface }}
                  renderLeftButton={() => <PinIcon />}
                  renderRightButton={() => <SearchIcon color={colors.textTertiary} />}
                  renderHeaderComponent={() => (
                    <Pressable accessibilityRole="button" onPress={openCurrentLocationPicker} style={styles.suggestRow}>
                      <LocateIcon />
                      <Text style={[styles.suggestCurrent, { color: colors.primary }]}>Use current location</Text>
                    </Pressable>
                  )}
                  renderRow={(data) => {
                    const parts = String(data?.description || '').split(',');
                    const street = (parts[0] || '').trim();
                    const rest = parts.slice(1).join(',').trim();
                    return (
                      <View style={styles.suggestCopy}>
                        <Text style={[styles.suggestStreet, { color: colors.text }]}>{street}</Text>
                        {rest ? <Text style={[styles.suggestRest, { color: colors.textSecondary }]}>{rest}</Text> : null}
                      </View>
                    );
                  }}
                />
                {deliveryAddress && !addressFocused ? (
                  <Text style={[styles.dropNote, { color: colors.textSecondary }]}>
                    {`Dropped off here at ${pickupTime}. The host picks it up here after.`}
                  </Text>
                ) : null}
                {!deliveryAddress && !addressFocused ? (
                  <Pressable accessibilityRole="button" onPress={openCurrentLocationPicker} style={styles.currentLink}>
                    <LocateIcon />
                    <Text style={[styles.suggestCurrent, { color: colors.primary }]}>Use current location</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : (
              <View style={styles.pickupLine}>
                <PinIcon />
                <Text style={[styles.pickupText, { color: colors.textSecondary }]}>
                  {`From the host in ${cityLabel}. Exact spot shared after they accept.`}
                </Text>
              </View>
            )}
          </View>
        </View>
        )}

        {extending ? null : (
        <View style={styles.group}>
          <View style={styles.groupHead}>
            <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>Add extras</Text>
            <Text style={[styles.optional, { color: colors.textTertiary }]}>Optional</Text>
          </View>
          <View style={styles.extraRow}>
            {extras.map((extra) => (
              <Pressable
                key={extra.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: extra.on }}
                onPress={extra.toggle}
                style={[
                  styles.extraTile,
                  {
                    borderColor: extra.on ? colors.primary : colors.separator,
                    backgroundColor: extra.on ? colors.fill : colors.surface,
                  },
                ]}
              >
                <ExtraCheck on={extra.on} />
                <Image source={extra.icon} style={styles.extraIcon} resizeMode="contain" />
                <Text
                  maxFontSizeMultiplier={1.15}
                  numberOfLines={3}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.extraName, { color: colors.text }]}
                >
                  {extra.name}
                </Text>
                <Text style={[styles.extraSub, { color: colors.textSecondary }]}>{extra.sub}</Text>
                <Text style={[styles.extraPrice, { color: extra.on ? colors.success : colors.text }]}>+{formatMoney(extra.price)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        )}

        {extending ? null : (
        <View style={[styles.message, { backgroundColor: colors.fill }]}>
          <Text style={[styles.messageLabel, { color: colors.textSecondary }]}>Say hi to {hostName} (optional)</Text>
          <TextInput
            value={introMessage}
            onChangeText={setIntroMessage}
            placeholder="What's the trip for?"
            placeholderTextColor={colors.textTertiary}
            style={[styles.messageInput, { color: colors.text }]}
          />
        </View>
        )}

        {extending ? (
          <View style={[styles.summary, { backgroundColor: colors.fill }]}>
            <View style={styles.totalRow}>
              <Text style={[styles.totalLabel, { color: colors.text }]}>
                {`Extension · ${autoExtend.days} day${autoExtend.days === 1 ? '' : 's'}`}
              </Text>
              <Text style={[styles.totalLabel, { color: colors.text }]}>{formatMoney(autoExtend.total)}</Text>
            </View>
            <Text style={[styles.kmSub, { color: colors.textSecondary }]}>
              {autoExtend.needsHost
                ? 'Your card is held now and only charged if the host approves.'
                : 'Charged to your card now.'}
            </Text>
          </View>
        ) : (
        <View style={[styles.summary, { backgroundColor: colors.fill }]}>
          {priceLines.map((line) => (
            <PriceLine key={line.key} label={line.label} amount={line.amount} emphasis={line.emphasis} />
          ))}
          {creditBalance > 0 ? (
            <>
              <View style={[styles.summaryRule, { backgroundColor: colors.separator }]} />
              <View style={styles.totalRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={[styles.totalLabel, { color: colors.text }]}>
                    Travel credit{creditAppliedPreview > 0 ? ` −${formatMoney(creditAppliedPreview)}` : ''}
                  </Text>
                  {travelCreditCap > 0 && travelCreditCap < creditBalance ? (
                    <Text style={{ color: colors.textSecondary, fontFamily: fonts.regular, fontSize: 12, marginTop: 2 }}>
                      {`Up to ${formatMoney(travelCreditCap)} of your credit can be used on this trip`}
                    </Text>
                  ) : null}
                </View>
                <Switch
                  value={useTravelCredit}
                  onValueChange={(on) => {
                    setUseTravelCredit(on);
                    void setUseTravelCreditAtCheckout(on);
                  }}
                  trackColor={{ true: colors.primary, false: colors.separator }}
                />
              </View>
            </>
          ) : null}
          <View style={[styles.summaryRule, { backgroundColor: colors.separator }]} />
          <View style={styles.totalRow}>
            <Text style={[styles.totalLabel, { color: colors.text }]}>Total (CAD)</Text>
            <Text style={[styles.totalLabel, { color: colors.text }]}>
              {formatMoney(creditAppliedPreview > 0 ? displayGrandTotal : effectiveGrandTotal)}
            </Text>
          </View>
          <View style={[styles.summaryRule, { backgroundColor: colors.separator }]} />
          <View style={styles.kmRow}>
            <GaugeIcon />
            <View style={styles.listCopy}>
              <Text style={[styles.kmTitle, { color: colors.text }]}>Kilometres included</Text>
              <Text style={[styles.kmSub, { color: colors.textSecondary }]}>{kmSub}</Text>
            </View>
            <Text style={[styles.kmValue, { color: colors.success }]}>{kmTotalLabel}</Text>
          </View>
        </View>
        )}

        <View style={styles.group}>
          <Text style={[styles.groupLabel, { color: colors.textSecondary }]}>Pay with</Text>
          {showApplePayButton ? (
            <View style={{ gap: 8, marginBottom: 12 }}>
              <ApplePayCheckoutButton
                variant="plain"
                loading={applePayLoading}
                disabled={applePayLoading || submitting}
                onPress={handleApplePay}
              />
              {applePayError ? (
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: palette.error }}>
                  {applePayError}
                </Text>
              ) : null}
              <Text style={[styles.listSub, { color: colors.textSecondary, textAlign: 'center' }]}>
                or pay with card
              </Text>
            </View>
          ) : null}
          <View style={[styles.card, { backgroundColor: colors.surface }, shadow.card]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change payment method"
              onPress={() => setPaymentPickerVisible(true)}
              style={styles.listRow}
            >
              <CardIcon />
              <Text style={[styles.listTitle, styles.listCopy, { color: colors.text }]} numberOfLines={1}>{paymentLabel}</Text>
              <Text style={[styles.edit, { color: colors.textSecondary }]}>Change</Text>
            </Pressable>
          </View>
        </View>

        {extending ? (
          <Text style={[styles.replyNote, { color: colors.textSecondary }]}>
            {autoExtend.needsHost ? `${hostName} will be asked to approve the extra days. Until then, your return time stays the same.` : 'Your new return time is confirmed straight away.'}
          </Text>
        ) : (
          <Text style={[styles.replyNote, { color: colors.textSecondary }]}>
            {!isInstantBooking && hostReplyTime ? `${hostName} usually replies within ${hostReplyTime}. ` : ''}
            {!isInstantBooking ? 'Hosts have up to 8 hours to reply, or the request is cancelled. ' : ''}
            First trip? We'll do a quick licence check first.
          </Text>
        )}
      </ScrollView>

      {datesTaken ? (
        <View style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          <DatesTakenNote onChangeDates={() => {
            setDatesTaken(false);
            openCheckoutCalendar();
          }} />
        </View>
      ) : null}
      <BottomActions>
        <TermsCheckbox
          checked={agreedToTerms}
          onChange={setAgreedToTerms}
          accessibilityLabel="I agree to the cancellation policy, the rental agreement and the terms"
        >
          <Text onPress={toggleAgree}>I agree to the </Text>
          <Text accessibilityRole="link" onPress={() => openLegalUrl(CANCELLATION_POLICY_URL)} style={linkStyle}>cancellation policy</Text>
          <Text onPress={toggleAgree}>, the </Text>
          <Text accessibilityRole="link" onPress={() => navigation.navigate('RentalManagerScreen', { screen: 'GuestRentalAgreementScreen', params: { preview: true } })} style={linkStyle}>rental agreement</Text>
          <Text onPress={toggleAgree}> and the </Text>
          <Text accessibilityRole="link" onPress={() => openLegalUrl(TERMS_URL)} style={linkStyle}>terms</Text>
          <Text onPress={toggleAgree}>.</Text>
        </TermsCheckbox>
        <Button
          testID="request-to-book"
          label={extending ? 'Extend trip' : isInstantBooking ? 'Book now' : 'Request to book'}
          disabled={!requestReady}
          loading={submitting || applePayLoading}
          onPress={onStickyCtaPress}
        />
      </BottomActions>

      <Sheet
        visible={paymentPickerVisible}
        onClose={() => setPaymentPickerVisible(false)}
        title="Pay with"
      >
        <View style={styles.paymentPickerBody}>
          {showApplePayButton ? (
            <View style={{ gap: 8, marginBottom: 8 }}>
              <ApplePayCheckoutButton
                variant="plain"
                loading={applePayLoading}
                disabled={applePayLoading || submitting}
                onPress={async () => {
                  await handleApplePay();
                  setPaymentPickerVisible(false);
                }}
              />
              {applePayError ? (
                <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: palette.error }}>
                  {applePayError}
                </Text>
              ) : null}
            </View>
          ) : null}
          {sortedPaymentMethods.map((m) => {
            const active = m.id === selectedPaymentMethod?.id;
            const showDeclined = declinedLast4.has(String(m.last4 || ''));
            return (
              <TouchableOpacity
                key={m.id}
                style={[styles.paymentPickerRow, active && styles.paymentPickerRowActive]}
                onPress={() => {
                  setApplePayMethod(null);
                  setConfirmedPaymentIntentId(null);
                  setSelectedMethodId(m.id);
                  setPaymentPickerVisible(false);
                }}
                activeOpacity={0.85}
              >
                <CheckoutBrandChip method={m} />
                <View style={styles.savedMethodTextCol}>
                  <Text style={[styles.paymentPickerLine, { color: colors.text }]} numberOfLines={1}>
                    {checkoutMethodSubtitle(m)}
                  </Text>
                  {showDeclined ? (
                    <View style={[styles.declinedPill, { backgroundColor: colors.warningTint || palette.yellow }]}>
                      <Text style={styles.declinedPillText}>Last payment declined</Text>
                    </View>
                  ) : null}
                </View>
                {active ? (
                  <Ionicons name="checkmark-circle" size={22} color={palette.teal} />
                ) : null}
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity
            style={styles.paymentPickerAddRow}
            onPress={() => {
              setPaymentPickerVisible(false);
              navigateToAddCard(navigation, { returnAfterPayment: true });
            }}
            activeOpacity={0.85}
          >
            <View style={[styles.paymentPickerAddBox, { borderColor: palette.teal }]}>
              <Ionicons name="add" size={18} color={palette.teal} />
            </View>
            <Text style={[styles.addPaymentText, { color: palette.teal }]}>Add a card</Text>
          </TouchableOpacity>
        </View>
      </Sheet>

      <Modal visible={mapModalVisible} transparent animationType="slide">
        <View style={styles.mapModalBackdrop}>
          <View style={styles.mapModalCard}>
            <Text style={styles.mapModalTitle}>Adjust delivery location</Text>
            <MapView
              provider={MAP_PROVIDER}
              style={styles.mapModal}
              region={mapRegion}
              onRegionChangeComplete={setMapRegion}
            >
              <Marker coordinate={{ latitude: mapRegion.latitude, longitude: mapRegion.longitude }} />
            </MapView>
            <View style={styles.mapActions}>
              <TouchableOpacity style={styles.mapCancelBtn} onPress={() => setMapModalVisible(false)} activeOpacity={0.85}>
                <Text style={styles.mapCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.mapConfirmBtn} onPress={confirmCurrentLocation} activeOpacity={0.85}>
                <Text style={styles.mapConfirmText}>Confirm location</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <VerifyBeforeBookingSheet
        visible={verifyVisible}
        navigation={navigation}
        onClose={() => finishVerify(false)}
        onComplete={() => finishVerify(true)}
        onPending={() => finishVerify(true)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16 },
  headerRow: { height: 44, justifyContent: 'center' },
  headerTitle: {
    position: 'absolute',
    left: 64,
    right: 64,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 200, gap: 22 },
  rideRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  ridePhoto: { width: 96, height: 72, borderRadius: 14 },
  rideCopy: { flex: 1, gap: 3 },
  rideName: { fontFamily: fonts.heavy, fontSize: 17, lineHeight: 22 },
  rideHost: { fontSize: 13, lineHeight: 18 },
  group: { gap: 8 },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  groupLabel: { fontFamily: fonts.heavy, fontSize: 13, paddingHorizontal: 4 },
  optional: { fontFamily: fonts.semibold, fontSize: 13 },
  card: { borderRadius: 20, overflow: 'visible' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 16 },
  listCopy: { flex: 1, gap: 2 },
  listTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  listSub: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  edit: { fontFamily: fonts.semibold, fontSize: 15 },
  hairline: { height: 1, marginLeft: 52 },
  deliveryGroup: { zIndex: 20 },
  deliveryCard: { overflow: 'visible', padding: 14, gap: 12 },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 4 },
  segmentPill: { position: 'absolute', top: 4, left: 4, bottom: 4, borderRadius: 999, ...shadow.card },
  segmentBtn: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  segmentLabel: { fontFamily: fonts.heavy, fontSize: 15 },
  pickupLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pickupText: { flex: 1, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  addressBox: { borderRadius: 18, borderWidth: 2, paddingHorizontal: 12, zIndex: 30 },
  addressInput: { backgroundColor: 'transparent', borderWidth: 0, fontSize: 16, height: 52, paddingHorizontal: 8 },
  dropNote: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, paddingHorizontal: 6, marginTop: 8 },
  currentLink: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 8, minHeight: 44 },
  suggestList: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 10 },
  suggestCopy: { flex: 1 },
  suggestStreet: { fontFamily: fonts.heavy, fontSize: 15 },
  suggestRest: { fontFamily: fonts.semibold, fontSize: 13 },
  suggestCurrent: { fontFamily: fonts.heavy, fontSize: 15 },
  extraRow: { flexDirection: 'row', gap: 10 },
  extraTile: { flex: 1, alignItems: 'center', gap: 4, borderWidth: 2, borderRadius: 20, paddingTop: 16, paddingBottom: 12, paddingHorizontal: 6 },
  extraIcon: { height: 44, width: 62, marginBottom: 4 },
  extraName: { fontFamily: fonts.heavy, fontSize: 14, lineHeight: 17, textAlign: 'center' },
  extraSub: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  extraPrice: { fontFamily: fonts.heavy, fontSize: 14, marginTop: 6 },
  notice: { borderRadius: 18, paddingHorizontal: 16, paddingVertical: 14 },
  noticeText: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 22 },
  message: { borderRadius: 18, minHeight: 62, paddingHorizontal: 16, paddingVertical: 8, justifyContent: 'center' },
  messageLabel: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16 },
  messageInput: { fontFamily: fonts.semibold, fontSize: 17, padding: 0, margin: 0 },
  summary: { borderRadius: 20, padding: 18, gap: 10 },
  summaryRule: { height: 1 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between' },
  totalLabel: { fontFamily: fonts.heavy, fontSize: 17 },
  kmRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kmTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  kmSub: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  kmValue: { fontFamily: fonts.heavy, fontSize: 15 },
  replyNote: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 19, paddingHorizontal: 4, marginTop: -10 },
  legalLink: { fontFamily: fonts.heavy, fontSize: 14 },
  paymentPickerBody: {
    paddingBottom: 8 * scale,
  },
  paymentPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14 * scale,
    gap: 12 * scale,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E8E8E8',
  },
  paymentPickerRowActive: {
    backgroundColor: 'rgba(76, 182, 177, 0.08)',
  },
  paymentPickerLine: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15 * scale,
    letterSpacing: 0.2,
  },
  savedMethodTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4 * scale,
  },
  declinedPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8 * scale,
    paddingVertical: 2 * scale,
  },
  declinedPillText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11 * scale,
    color: palette.nightRoad,
  },
  addPaymentText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15 * scale,
  },
  paymentPickerAddRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12 * scale,
    paddingVertical: 16 * scale,
  },
  paymentPickerAddBox: {
    width: 36 * scale,
    height: 28 * scale,
    borderRadius: 6 * scale,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  mapModalCard: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 16 * scale,
    borderTopRightRadius: 16 * scale,
    padding: 14 * scale,
    paddingBottom: 20 * scale,
  },
  mapModalTitle: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15 * scale,
    color: '#4A4A4A',
    textAlign: 'center',
    marginBottom: 10 * scale,
  },
  mapModal: {
    width: '100%',
    height: 260 * scale,
    borderRadius: 8 * scale,
  },
  mapActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12 * scale,
    gap: 10 * scale,
  },
  mapCancelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#DADADA',
    borderRadius: 24 * scale,
    height: 44 * scale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapConfirmBtn: {
    flex: 1,
    backgroundColor: COLORS.GREENY_BLUE_TWO,
    borderRadius: 24 * scale,
    height: 44 * scale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCancelText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14 * scale,
    color: '#777',
  },
  mapConfirmText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14 * scale,
    color: '#fff',
  },
});
