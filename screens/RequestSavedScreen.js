import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import OutcomeFrame from '../components/booking/OutcomeFrame';
import RequestSavedArt from '../components/illustrations/RequestSavedArt';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { useReduceMotion } from '../components/ui/useRiseIn';
import { formatTripRangeShort } from '../utils/tripLocalDate';
import { isRemoteBookingId } from '../utils/bookingId';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { rideLabel } from '../utils/rideLabel';

function openTrip(navigation, bookingId) {
  if (!isRemoteBookingId(bookingId)) {
    navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' });
    return;
  }
  navigation.navigate('MainTabs', {
    screen: 'RentalManagerScreen',
    params: { screen: 'GuestBookingDetailsScreen', params: { bookingId }, initial: false },
  });
}

export default function RequestSavedScreen({ navigation, route }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const { listing = {}, bookingDates = null, bookingId = null } = route.params || {};
  const { refreshBookingsFromApi, pendingRequests } = useGuestBookings();
  const host = listing.hostName || 'your host';
  const ride = rideLabel(listing);
  const dates = formatTripRangeShort(bookingDates, listing);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (isRemoteBookingId(bookingId)) refreshBookingsFromApi();
  }, [bookingId, refreshBookingsFromApi]);

  useEffect(() => {
    if (reduce) return undefined;
    pulse.value = withRepeat(withTiming(1.35, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    return undefined;
  }, [pulse, reduce]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
    opacity: 1.4 - pulse.value,
  }));

  const resolveId = async () => {
    if (isRemoteBookingId(bookingId)) return bookingId;
    await refreshBookingsFromApi();
    const listingId = listing?.id != null ? String(listing.id) : '';
    const match = pendingRequests.find((booking) => {
      const snapId = booking.listingSnapshot?.id != null ? String(booking.listingSnapshot.id) : '';
      return listingId && snapId === listingId && booking.status === 'awaiting_verification';
    });
    return match?.id || null;
  };

  return (
    <OutcomeFrame
      title="Request saved"
      subtitle={`Your request goes to ${host} as soon as your licence is approved. Nothing else to do.`}
      art={<RequestSavedArt />}
      onClose={() => navigation.popToTop()}
      primary={{ label: 'View my trip', onPress: async () => openTrip(navigation, await resolveId()) }}
      secondary={{ label: 'Keep browsing', onPress: () => navigation.popToTop() }}
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
        <Step state="done" title="Request saved" detail={`${ride}${dates ? ` · ${dates}` : ''}`} colors={colors} />
        <View style={[styles.line, { backgroundColor: palette.teal }]} />
        <View style={styles.step}>
          <View style={styles.dotWrap}>
            <Animated.View style={[styles.ring, ringStyle]} />
            <View style={[styles.dot, { backgroundColor: colors.surface, borderColor: palette.teal }]} />
          </View>
          <View style={styles.stepText}>
            <Text style={[styles.stepTitle, { color: colors.text }]}>Checking your licence</Text>
            <Text style={[styles.stepDetail, { color: colors.textSecondary }]}>We'll notify you when it's done.</Text>
          </View>
        </View>
        <View style={[styles.line, { backgroundColor: colors.separator }]} />
        <Step
          state="waiting"
          title={`Sent to ${host}`}
          detail="Automatically, the moment you're approved."
          colors={colors}
        />
      </View>
    </OutcomeFrame>
  );
}

function Step({ state, title, detail, colors }) {
  const done = state === 'done';
  return (
    <View style={styles.step}>
      <View
        style={[
          styles.dot,
          done
            ? { backgroundColor: palette.teal, borderColor: palette.teal }
            : { backgroundColor: colors.surface, borderColor: colors.separator },
        ]}
      >
        {done ? <Text style={styles.check}>✓</Text> : null}
      </View>
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.stepDetail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 18,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepText: { flex: 1, gap: 2 },
  stepTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  stepDetail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  dotWrap: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: palette.teal,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { width: 2, height: 16, marginLeft: 10, marginVertical: 4 },
  check: { color: palette.white, fontSize: 12, fontFamily: fonts.heavy },
});
