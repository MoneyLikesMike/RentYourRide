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
import RequestSentArt from '../components/illustrations/RequestSentArt';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { useReduceMotion } from '../components/ui/useRiseIn';
import { openBookingChat } from '../utils/openBookingChat';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { isRemoteBookingId } from '../utils/bookingId';
import { hostReplyPhrase } from '../utils/hostReplyTime';
import { formatTripRangeShort } from '../utils/tripLocalDate';
import { rideLabel } from '../utils/rideLabel';

function hostFirstName(listing) {
  const name = listing?.hostName || 'Your host';
  return name.split(' ')[0] || name;
}

function openTrip(navigation, bookingId) {
  navigation.navigate('MainTabs', {
    screen: 'RentalManagerScreen',
    params: { screen: 'GuestBookingDetailsScreen', params: { bookingId }, initial: false },
  });
}

export default function RequestSentScreen({ navigation, route }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const { listing = {}, bookingId = null, bookingDates = null } = route.params || {};
  const { refreshBookingsFromApi, pendingRequests, activeRentals } = useGuestBookings();
  const host = hostFirstName(listing);
  const ride = rideLabel(listing);
  const usual = hostReplyPhrase(listing);
  const dates = formatTripRangeShort(bookingDates, listing);
  const pulse = useSharedValue(1);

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
    let id = bookingId;
    if (!isRemoteBookingId(id)) {
      await refreshBookingsFromApi();
      const listingId = listing?.id != null ? String(listing.id) : '';
      const match = [...pendingRequests, ...activeRentals].find((booking) => {
        const snapId = booking.listingSnapshot?.id != null ? String(booking.listingSnapshot.id) : '';
        return listingId && snapId === listingId && isRemoteBookingId(booking.id);
      });
      if (match?.id) id = match.id;
    }
    return id;
  };

  return (
    <OutcomeFrame
      title="Request sent!"
      subtitle={`We've sent your request for the ${ride} to ${listing.hostName || host}${String(listing.hostName || host).endsWith('.') ? '' : '.'}`}
      art={<RequestSentArt />}
      onClose={() => navigation.popToTop()}
      primary={{ label: 'View my trip', onPress: async () => openTrip(navigation, await resolveId()) }}
      secondary={{
        label: 'Message host',
        onPress: async () => openBookingChat(navigation, await resolveId()),
      }}
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
        <Step
          state="done"
          title="Request sent"
          detail={dates || 'Just now'}
          colors={colors}
        />
        <View style={[styles.line, { backgroundColor: palette.teal }]} />
        <View style={styles.step}>
          <View style={styles.dotWrap}>
            <Animated.View style={[styles.ring, ringStyle]} />
            <View style={[styles.dot, { backgroundColor: colors.surface, borderColor: palette.teal }]} />
          </View>
          <View style={styles.stepText}>
            <Text style={[styles.stepTitle, { color: colors.text }]}>{host} is reviewing it</Text>
            <Text style={[styles.stepDetail, { color: colors.textSecondary }]}>
              {usual ? `Usually replies within ${usual}. They have up to 8 hours.` : 'They have up to 8 hours.'}
            </Text>
          </View>
        </View>
        <View style={[styles.line, { backgroundColor: colors.separator }]} />
        <Step
          state="waiting"
          title="You're booked"
          detail="We'll notify you the moment they accept."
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
