import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';
import { fonts, palette, useThemeColors } from '../constants/theme';
import useTripBooking from '../components/trips/useTripBooking';
import { tripEndMs } from '../utils/tripsList';
import { formatReturnClock } from '../utils/tripLocalDate';
import { formatAddressLine } from '../utils/formatAddress';

const RADIUS = 94;
const CIRC = 2 * Math.PI * RADIUS;
const TWO_HOURS = 2 * 60 * 60 * 1000;

/** The late-return reminder. The ring is the time left in the last two hours. */
export default function TripEndingSoonScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const booking = useTripBooking(route.params?.bookingId);
  const [now, setNow] = useState(Date.now());
  const when = booking ? formatReturnClock(booking.bookingDates, booking.listingSnapshot) : 'the return time';
  const where = formatAddressLine(booking?.dropoffAddress || booking?.pickupAddress) || 'the return spot';
  const left = Math.max(0, (tripEndMs(booking) || now) - now);
  const fill = Math.min(1, left / TWO_HOURS);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Pressable
        accessibilityLabel="Close"
        onPress={() => navigation.goBack()}
        style={[styles.close, { top: insets.top + 8, backgroundColor: colors.fill }]}
      >
        <Ionicons name="close" size={20} color={colors.text} />
      </Pressable>
      <View style={styles.body}>
        <View style={styles.ring}>
          <Svg width={210} height={210}>
            <Circle cx={105} cy={105} r={RADIUS} stroke={colors.fill} strokeWidth={12} fill="none" />
            <Circle
              cx={105}
              cy={105}
              r={RADIUS}
              stroke={palette.yellow}
              strokeWidth={12}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${CIRC} ${CIRC}`}
              strokeDashoffset={CIRC * (1 - fill)}
              transform="rotate(-90 105 105)"
            />
          </Svg>
          <View style={styles.ringCopy}>
            <Text
              style={[styles.ringTime, { color: colors.text, fontSize: left < 3600000 ? 46 : 34 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {leftLabel(left)}
            </Text>
            <Text style={[styles.ringLabel, { color: colors.textSecondary }]}>until return</Text>
          </View>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>Heading back soon?</Text>
        <Text style={[styles.sub, { color: colors.textSecondary }]}>Return by {when} at {where}.</Text>
        <Text style={[styles.sub, styles.grace, { color: colors.textSecondary }]}>{`${POLICY_COPY.graceNote} Need more time? Extend before the return time to avoid late fees.`}</Text>
      </View>
      <BottomActions>
        <Button
          label="Start return"
          onPress={() => navigation.navigate('PhotoShootScreen', { bookingId: route.params?.bookingId, flow: 'guestCheckout' })}
        />
        <Button
          label="Ask for more time"
          variant="secondary"
          onPress={() => navigation.replace('ExtendTripScreen', { bookingId: route.params?.bookingId })}
        />
      </BottomActions>
    </View>
  );
}

function leftLabel(ms) {
  const left = Math.max(0, ms);
  if (left >= 24 * 60 * 60 * 1000) {
    const days = Math.floor(left / (24 * 60 * 60 * 1000));
    const hours = Math.floor((left % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
    return `${days} ${days === 1 ? 'day' : 'days'} ${hours} h`;
  }
  if (left >= 60 * 60 * 1000) {
    const hours = Math.floor(left / (60 * 60 * 1000));
    const minutes = Math.floor((left % (60 * 60 * 1000)) / 60000);
    return `${hours} h ${minutes} min`;
  }
  const seconds = Math.floor(left / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  close: {
    position: 'absolute',
    left: 16,
    zIndex: 2,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 20 },
  ring: { width: 210, height: 210, alignItems: 'center', justifyContent: 'center' },
  ringCopy: { position: 'absolute', alignItems: 'center', width: 150 },
  ringTime: { fontFamily: fonts.display, fontSize: 46, lineHeight: 50 },
  ringLabel: { fontFamily: fonts.bold, fontSize: 14 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, textAlign: 'center' },
  grace: { marginTop: -8, fontSize: 14, lineHeight: 20 },
  sub: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, textAlign: 'center', marginTop: -12 },
});
