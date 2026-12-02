import { useEffect, useRef, useState } from 'react';
import { Animated, Appearance, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import TextField from '../components/ui/TextField';
import IconButton from '../components/ui/IconButton';
import TitleBlock from '../components/ui/TitleBlock';
import BottomActions from '../components/ui/BottomActions';
import ResultScreen from '../components/ui/ResultScreen';
import Chip from '../components/ui/Chip';
import InstantBolt from '../components/ui/InstantBolt';
import RideCard from '../components/ui/RideCard';
import Sheet from '../components/ui/Sheet';
import TabBar from '../components/ui/TabBar';
import { setDevReduceMotion, useRiseIn } from '../components/ui/useRiseIn';
import Segmented from '../components/ui/Segmented';
import TripCard from '../components/ui/TripCard';
import ProgressBar4 from '../components/ui/ProgressBar4';
import ChargeSwitchRow from '../components/ui/ChargeSwitchRow';
import ReceiptLines from '../components/ui/ReceiptLines';
import StatChips from '../components/ui/StatChips';
import Celebration from '../components/ui/Celebration';
import TripCompleteArt from '../components/illustrations/TripCompleteArt';
import TripStartedArt from '../components/illustrations/TripStartedArt';
import ExtensionRequestedArt from '../components/illustrations/ExtensionRequestedArt';
import ExtensionApprovedArt from '../components/illustrations/ExtensionApprovedArt';
import ExtensionDeclinedArt from '../components/illustrations/ExtensionDeclinedArt';
import RefundArt from '../components/illustrations/RefundArt';
import ReportSentArt from '../components/illustrations/ReportSentArt';
import ReviewSentArt from '../components/illustrations/ReviewSentArt';
import HostTripClosedArt from '../components/illustrations/HostTripClosedArt';
import EarnArt from '../components/illustrations/EarnArt';
import VinScanArt from '../components/illustrations/VinScanArt';
import SmartPriceArt from '../components/illustrations/SmartPriceArt';
import RequestAcceptedArt from '../components/illustrations/RequestAcceptedArt';
import RequestDeclinedArt from '../components/illustrations/RequestDeclinedArt';
import PayoutsReadyArt from '../components/illustrations/PayoutsReadyArt';
import ListingLiveArt from '../components/illustrations/ListingLiveArt';
import HostStepHeader from '../components/ui/HostStepHeader';
import SwitchRow from '../components/ui/SwitchRow';
import MoneyField from '../components/ui/MoneyField';
import ChoiceChips from '../components/ui/ChoiceChips';
import ExplainBox from '../components/ui/ExplainBox';
import EarnLine from '../components/ui/EarnLine';
import GuestCard from '../components/ui/GuestCard';
import MonthCalendar from '../components/ui/MonthCalendar';
import { fonts, radius, spacing, type as typeScale, useThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { openBookingPush } from '../navigation/navigationRef';
import {
  getDevVerificationMode,
  setDevVerificationMode,
  subscribeDevVerificationMode,
} from '../utils/devVerification';

const SAMPLE_PHOTO = Image.resolveAssetSource(require('../assets/icons/yellowCar.png'))?.uri;
const SAMPLE_DATES = { start: Date.now(), end: Date.now() + 2 * 24 * 60 * 60 * 1000 };
const SAMPLE_RIDE = {
  id: 'kit-escape',
  title: '2017 Ford Escape',
  pricePerDay: 58,
  instantBooking: true,
  vehicleType: 'SUV',
  hostTrips: 23,
  guestReviews: [{ rating: 4.9 }, { rating: 4.9 }],
  photos: SAMPLE_PHOTO ? [SAMPLE_PHOTO] : [],
};
const SAMPLE_NEW = {
  id: 'kit-new',
  title: '2020 Honda Civic',
  pricePerDay: 42,
  instantBooking: false,
  vehicleType: 'CARS',
  hostTrips: 0,
  guestReviews: [],
  photos: SAMPLE_PHOTO ? [SAMPLE_PHOTO] : [],
};
const TRIP_SCENES = [
  { key: 'complete', title: 'You\'re all done', subtitle: '438 km with the Escape.', Art: TripCompleteArt, artProps: { km: '438 km' }, chips: [{ label: '438 km' }, { label: 'Dec 26 – 27' }] },
  { key: 'started', title: 'Trip started', subtitle: 'The keys are yours.', Art: TripStartedArt },
  { key: 'requested', title: 'Extension requested', subtitle: 'Waiting on the host.', Art: ExtensionRequestedArt, artProps: { fromDay: '29', toDay: '30' } },
  { key: 'approved', title: 'Extension approved', subtitle: 'Return is now Dec 30.', Art: ExtensionApprovedArt, artProps: { fromDay: '29', toDay: '30' } },
  { key: 'declined', title: 'Extension declined', subtitle: 'Return stays Dec 29.', Art: ExtensionDeclinedArt, artProps: { fromDay: '29', toDay: '30' } },
  { key: 'refund', title: 'Refund on the way', subtitle: 'It goes back to the card you paid with.', Art: RefundArt, artProps: { amount: '$120' } },
  { key: 'report', title: 'Report sent', subtitle: 'Support has the photo.', Art: ReportSentArt },
  { key: 'review', title: 'Review sent', subtitle: 'Thanks for sharing it.', Art: ReviewSentArt },
  { key: 'closed', title: 'Trip closed', subtitle: 'This is what you receive.', Art: HostTripClosedArt, artProps: { amount: '$186' }, chips: [{ label: '$186' }] },
];

const PUSH_TRIPS = {
  current: 'RYR-8F76',
  past: 'RYR-55A9',
};
const PUSH_TRIP_IDS = {
  current: '8f767fe3-df38-4cac-8f2b-53c41985d5ab',
  past: '55a9ae0d-60a7-41c2-8242-fdd8b471502c',
};

const NOTIFICATION_TAPS = [
  { type: 'after_trip_charges', trip: 'current', label: 'Section added $33.00 in after-trip charges' },
  { type: 'extension_approved', trip: 'current', label: 'Section approved: your trip now ends Sat, Dec 5, 10:30 PM' },
  { type: 'extension_declined', trip: 'current', label: "Section can't extend this time. Return by Sat, Dec 5, 10:30 PM" },
  { type: 'booking_cancelled_by_host', trip: 'past', label: "Section had to cancel your Section 3 QA Ride trip. You'll get a full refund" },
  { type: 'return_soon', trip: 'current', label: "Your trip ends at 10:30 PM. Start your return when you're there" },
  { type: 'inspection_ready', trip: 'current', label: 'Michael returned your Section 3 QA Ride. Anything to charge?', role: 'host' },
];

const HOST_SCENES = [
  { key: 'earn', title: 'Earn estimate', subtitle: 'Hosts with an SUV like yours.', Art: EarnArt, artProps: { amount: '$1,240 a month' } },
  { key: 'vinScan', title: 'VIN found', subtitle: '2017 Ford Escape.', Art: VinScanArt },
  { key: 'smartPrice', title: 'Smart price', subtitle: 'Below the big rental agencies.', Art: SmartPriceArt, artProps: { agencies: [{ label: 'Agency A', price: 72 }, { label: 'Agency B', price: 69 }, { label: 'Agency C', price: 66 }], you: 59 } },
  { key: 'requestAccepted', title: 'Trip confirmed', subtitle: 'Dec 4 – 6 is blocked.', Art: RequestAcceptedArt, chips: [{ label: 'Dec 4 – 6 blocked' }, { label: 'You earn $347.00' }] },
  { key: 'requestDeclined', title: 'Request declined', subtitle: 'Amara isn\'t charged.', Art: RequestDeclinedArt },
  { key: 'payouts', title: 'Payouts are set up', subtitle: 'Earnings go to your bank.', Art: PayoutsReadyArt, chips: [{ label: 'Verified by Stripe' }] },
  { key: 'listingLive', title: 'You\'re live', subtitle: 'Guests in Winnipeg can see it.', Art: ListingLiveArt, chips: [{ label: 'Instant book on' }] },
];
const HOST_TRIPS = [
  { id: 'jordan', guestFirstName: 'Jordan', start: '2026-12-12', end: '2026-12-14' },
  { id: 'priya', guestFirstName: 'Priya', start: '2026-12-14', end: '2026-12-16' },
];
const HOST_BLOCKED = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
const HOST_PRICES = Object.fromEntries(
  Array.from({ length: 31 }, (_, index) => [`2026-12-${String(index + 1).padStart(2, '0')}`, 54 + ((index + 1) % 4) * 4]),
);

const PREVIEW_TABS = [
  { key: 'home', name: 'HomeTab' },
  { key: 'trips', name: 'RentalManagerScreen' },
  { key: 'chat', name: 'ChatScreen' },
  { key: 'profile', name: 'ProfileScreen' },
];

/**
 * Dev-only gallery for the redesign building blocks, in light and dark.
 */
export default function RedesignUiKitScreen({ navigation, route }) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    setDevReduceMotion(route?.params?.reduceMotion === '1');
  }
  const colors = useThemeColors();
  const { isAuthenticated } = useAuth();
  const insets = useSafeAreaInsets();
  const [scheme, setScheme] = useState(Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');
  const [name, setName] = useState('Michael');
  const [secret, setSecret] = useState('password');
  const [hidden, setHidden] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [chip, setChip] = useState('Cars');
  const [tabIndex, setTabIndex] = useState(0);
  const [verifyMode, setVerifyMode] = useState(getDevVerificationMode());
  const [role, setRole] = useState('guest');
  const [when, setWhen] = useState('upcoming');
  const [fuelOn, setFuelOn] = useState(true);
  const [smartOn, setSmartOn] = useState(true);
  const [dailyPrice, setDailyPrice] = useState('58');
  const [notice, setNotice] = useState('30');
  const [sceneKey, setSceneKey] = useState(route?.params?.scene || null);
  const [playId, setPlayId] = useState(0);
  const scrollRef = useRef(null);
  const hostingY = useRef(0);

  useEffect(() => {
    if (route?.params?.scene) {
      setSceneKey(route.params.scene);
      setPlayId((id) => id + 1);
    } else if (route?.params?.tick) {
      setSceneKey(null);
    }
  }, [route?.params?.scene, route?.params?.tick, route?.params?.reduceMotion]);

  useEffect(() => () => {
    if (typeof __DEV__ !== 'undefined' && __DEV__) setDevReduceMotion(false);
  }, []);

  useEffect(() => {
    if (route?.params?.section !== 'hosting' || route?.params?.scene) return undefined;
    const extra = Number(route.params.from) || 0;
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, hostingY.current + extra - (insets.top + 16)),
        animated: false,
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [insets.top, route?.params?.section, route?.params?.from, route?.params?.scene, route?.params?.tick]);
  const titleRise = useRiseIn(0);
  const fieldsRise = useRiseIn(1);
  const buttonsRise = useRiseIn(2);

  useEffect(() => subscribeDevVerificationMode(setVerifyMode), []);

  const chooseScheme = (next) => {
    setScheme(next);
    Appearance.setColorScheme(next);
  };

  const leave = () => {
    Appearance.setColorScheme('unspecified');
    navigation.replace(isAuthenticated ? 'MainTabs' : 'Welcome');
  };

  const scene = [...TRIP_SCENES, ...HOST_SCENES].find((item) => item.key === sceneKey);
  const openScene = (key) => {
    setSceneKey(key);
    if (key === 'complete' || key === 'approved' || key === 'review' || key === 'requestAccepted' || key === 'listingLive') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  };

  if (scene) {
    const Art = scene.Art;
    return (
      <Celebration
        title={scene.title}
        subtitle={scene.subtitle}
        scene={<Art key={`${scene.key}-${playId}`} {...(scene.artProps || {})} />}
        chips={scene.chips}
        onClose={() => setSceneKey(null)}
      >
        <Button label="Done" onPress={() => setSceneKey(null)} />
      </Celebration>
    );
  }

  if (showResult) {
    return (
      <ResultScreen
        title="Password changed"
        subtitle="Use it next time you log in."
        onBack={() => setShowResult(false)}
        illustration={
          <View style={[styles.artPlate, { backgroundColor: colors.fill }]}>
            <Ionicons name="lock-closed" size={48} color={colors.primary} />
          </View>
        }
      >
        <Button label="Done" onPress={() => setShowResult(false)} />
        <Button label="Back to log in" variant="secondary" onPress={() => setShowResult(false)} />
      </ResultScreen>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: spacing.screen,
          paddingBottom: 220,
          gap: spacing.sectionGap,
        }}
      >
        <Animated.View style={titleRise}>
          <TitleBlock
            title="UI kit"
            subtitle="Every shared piece, in the scheme you pick."
          />
          <View style={styles.schemeRow}>
            <SchemeChip label="Light" active={scheme === 'light'} onPress={() => chooseScheme('light')} />
            <SchemeChip label="Dark" active={scheme === 'dark'} onPress={() => chooseScheme('dark')} />
          </View>
        </Animated.View>

        {__DEV__ ? (
          <View style={styles.stack}>
            <TitleBlock title="Notification taps" size="compact" subtitle="Same handler a real notification tap uses." />
            {NOTIFICATION_TAPS.map((item) => (
              <Pressable
                key={item.type}
                testID={`push-${item.type}`}
                accessibilityLabel={item.label}
                onPress={() => openBookingPush({
                  type: item.type,
                  bookingId: item.trip === 'past' ? PUSH_TRIP_IDS.past : PUSH_TRIP_IDS.current,
                  role: item.role,
                })}
                style={[styles.tapRow, { backgroundColor: colors.surface, borderColor: colors.separator }]}
              >
                <Text style={[styles.tapTitle, { color: colors.text }]}>{PUSH_TRIPS[item.trip]}</Text>
                <Text style={[styles.tapBody, { color: colors.textSecondary }]}>{item.label}</Text>
              </Pressable>
            ))}
            <Button
              label="Hold to end"
              testID="hold-to-end"
              variant="secondary"
              onPress={() => navigation.navigate('MainTabs', {
                screen: 'RentalManagerScreen',
                params: { screen: 'GuestCheckoutScreen', params: { preview: true, bookingId: PUSH_TRIP_IDS.current } },
              })}
            />
            <Button
              label="Trip closed, no charges"
              testID="trip-closed-empty"
              variant="secondary"
              onPress={() => navigation.navigate('MainTabs', {
                screen: 'RentalManagerScreen',
                params: { screen: 'HostTripClosedScreen', params: { bookingId: PUSH_TRIP_IDS.current, noCharges: true, hostCents: 0, items: [] } },
              })}
            />
            <Button
              label="Trip closed"
              testID="trip-closed"
              variant="secondary"
              onPress={() => navigation.navigate('MainTabs', {
                screen: 'RentalManagerScreen',
                params: { screen: 'HostTripClosedScreen', params: { bookingId: PUSH_TRIP_IDS.current, hostCents: 3000, items: [{ label: 'Fuel' }] } },
              })}
            />
          </View>
        ) : null}

        <Animated.View style={[fieldsRise, styles.stack]}>
          <TitleBlock title="Fields" size="compact" subtitle="Label inside the box." />
          <TextField label="First name" value={name} onChangeText={setName} placeholder="As on your licence" />
          <TextField
            label="Password"
            value={secret}
            onChangeText={setSecret}
            secureTextEntry={hidden}
            helper="8+ characters"
            trailing={
              <Pressable accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden((v) => !v)}>
                <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.textTertiary} />
              </Pressable>
            }
          />
          <TextField label="Email" value="" placeholder="name@email.com" error="Enter your email" />
          <View style={styles.iconRow}>
            <IconButton icon="back" onPress={leave} />
            <IconButton icon="close" onPress={leave} />
          </View>
        </Animated.View>

        <Animated.View style={[buttonsRise, styles.stack]}>
          <TitleBlock title="Find and book" subtitle="Chips, bolt, cards, sheet and tab bar." />
          <View style={styles.wrapRow}>
            <Chip label="Cars" selected={chip === 'Cars'} onPress={() => setChip('Cars')} />
            <Chip label="SUVs" selected={chip === 'SUVs'} onPress={() => setChip('SUVs')} />
            <Chip
              label="Instant book"
              selected={chip === 'Instant'}
              onPress={() => setChip('Instant')}
              icon={<InstantBolt size={16} />}
            />
          </View>
          <View style={styles.boltRow}>
            <InstantBolt size={16} />
            <InstantBolt size={22} />
            <InstantBolt size={32} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardRow}>
            <RideCard
              listing={SAMPLE_RIDE}
              size="strip"
              bookingDates={SAMPLE_DATES}
              distanceKm={5}
              isFavorited={saved}
              onToggleFavorite={() => setSaved((v) => !v)}
            />
            <RideCard listing={SAMPLE_NEW} size="strip" distanceKm={12} />
          </ScrollView>
          <RideCard
            listing={SAMPLE_RIDE}
            bookingDates={SAMPLE_DATES}
            distanceKm={5}
            isFavorited={saved}
            onToggleFavorite={() => setSaved((v) => !v)}
          />
          <Button label="Open a sheet" variant="secondary" onPress={() => setSheetOpen(true)} />
          <View style={styles.tabPreview}>
            <TabBar
              preview
              state={{ index: tabIndex, routes: PREVIEW_TABS }}
              navigation={{
                emit: () => ({ defaultPrevented: false }),
                navigate: (name) => setTabIndex(PREVIEW_TABS.findIndex((tab) => tab.name === name)),
              }}
            />
          </View>
          <TitleBlock
            title="Verification preview"
            size="compact"
            subtitle="Dev only. Release builds keep the real licence check."
          />
          {typeof __DEV__ !== 'undefined' && __DEV__ ? (
            <View style={styles.wrapRow}>
              <Chip label="Skip checks" selected={verifyMode === 'skip'} onPress={() => setDevVerificationMode('skip')} />
              <Chip label="Not verified" selected={verifyMode === 'unverified'} onPress={() => setDevVerificationMode('unverified')} />
              <Chip label="Licence under review" selected={verifyMode === 'pending'} onPress={() => setDevVerificationMode('pending')} />
            </View>
          ) : null}
        </Animated.View>

        <Animated.View style={[buttonsRise, styles.stack]}>
          <TitleBlock title="Your trips" subtitle="Shared pieces and the nine scenes." />
          <Segmented
            options={[
              { key: 'guest', label: 'Guest' },
              { key: 'host', label: 'Host' },
            ]}
            value={role}
            onChange={setRole}
          />
          <Segmented
            options={[
              { key: 'upcoming', label: 'Upcoming', count: 4 },
              { key: 'past', label: 'Past', count: 2 },
            ]}
            value={when}
            onChange={setWhen}
          />
          <TripCard
            size="big"
            photo={SAMPLE_PHOTO}
            title="2017 Ford Escape"
            detail="Dec 26, 9:30 PM – Dec 27, 10:30 PM"
            status="Happening now"
            progress={2}
            primary={{ label: 'End trip', onPress: () => openScene('complete') }}
            secondary={{ label: 'Trip details', onPress: () => {} }}
          />
          <TripCard
            photo={SAMPLE_PHOTO}
            title="2017 Ford Escape"
            detail="Dec 26 – Dec 27"
            status="Booked"
            onPress={() => {}}
          />
          <TripCard
            photo={SAMPLE_PHOTO}
            title="2017 Ford Escape"
            detail="Dec 20 – Dec 21"
            amount="$120"
            faded
            fadedReason="You cancelled"
            onPress={() => {}}
          />
          <ProgressBar4 current={1} />
          <ChargeSwitchRow
            title="Fuel"
            detail="1 quarter missing · $40 + $10"
            amount="$50"
            value={fuelOn}
            onValueChange={setFuelOn}
          />
          <ReceiptLines
            lines={[
              { label: 'Extra kilometres', amount: '$9.50', detail: '38 km × $0.25' },
              { label: 'Fuel', amount: '$50.00' },
            ]}
            total={{ label: 'You pay', amount: '$59.50' }}
          />
          <StatChips chips={[{ label: '438 km' }, { label: 'Dec 26 – 27' }, { label: '$186' }]} />
          {TRIP_SCENES.map((item) => (
            <Button key={item.key} label={item.title} variant="secondary" onPress={() => openScene(item.key)} />
          ))}
        </Animated.View>

        <Animated.View
          style={[buttonsRise, styles.stack]}
          onLayout={(event) => {
            hostingY.current = event.nativeEvent.layout.y;
          }}
        >
          <TitleBlock title="Hosting" subtitle="Shared pieces and the seven scenes, in light and dark." />
          <HostStepHeader step={4} total={8} label="Price" onBack={() => {}} onSaveExit={() => {}} />
          <SwitchRow
            title="Smart pricing"
            detail="Stays below the big rental agencies in Winnipeg"
            value={smartOn}
            onValueChange={setSmartOn}
            icon={<Ionicons name="trending-up" size={22} color={colors.text} />}
          >
            <MoneyField label="Never below" value={dailyPrice} onChangeText={setDailyPrice} suffix="/day" />
          </SwitchRow>
          <SwitchRow
            title="Delivery"
            detail="You bring it to the guest and pick it up after"
            value={false}
            onValueChange={() => {}}
            icon={<Ionicons name="car" size={22} color={colors.text} />}
          />
          <ChoiceChips
            options={[
              { key: '0', label: 'Right away' },
              { key: '30', label: '30 min' },
              { key: '60', label: '1 hour' },
              { key: '180', label: '3 hours' },
            ]}
            value={notice}
            onChange={setNotice}
          />
          <ExplainBox
            title="Why go 24 hours?"
            points={['Early flights and late arrivals can book', 'Shows up in more searches']}
          />
          <EarnLine
            guests="$54 – $66 / day"
            guestsDetail="Plus the 10% trip fee"
            earn="$40.50 – $49.50 / day"
            earnDetail="After the 25% Rent Your Ride fee"
          />
          <GuestCard
            name="Amara"
            rating="4.9"
            trips={6}
            joinedYear={2024}
            verified={['Licence verified', 'Phone', 'Email']}
            message="I'll be there at 10."
            quote="Returned the ride clean and on time."
            onMessage={() => {}}
            onProfile={() => {}}
          />
          <MonthCalendar
            month="2026-12"
            today="2026-12-02"
            trips={HOST_TRIPS}
            blocked={HOST_BLOCKED}
            prices={HOST_PRICES}
          />
          <MonthCalendar
            size="small"
            month="2026-12"
            today="2026-12-02"
            trips={HOST_TRIPS}
            blocked={HOST_BLOCKED}
          />
          {HOST_SCENES.map((item) => (
            <Button key={item.key} label={item.title} variant="secondary" onPress={() => openScene(item.key)} />
          ))}
        </Animated.View>

        <Animated.View style={[buttonsRise, styles.stack]}>
          <TitleBlock title="Buttons" subtitle="Capsules. Disabled is 40%." />
          <Button label="Continue" />
          <Button label="Continue with Apple" variant="dark" icon={<Ionicons name="logo-apple" size={20} color={colors.onDark} />} />
          <Button label="Continue with Google" variant="outline" />
          <Button label="Secondary" variant="secondary" />
          <Button label="Disabled" disabled />
          <Button label="Sending" loading={loading} onPress={() => setLoading(true)} />
          <Button label="See a result screen" variant="secondary" onPress={() => setShowResult(true)} />
        </Animated.View>
      </ScrollView>
      <Sheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters">
        <Text style={[typeScale.subtitle, { color: colors.textSecondary }]}>
          Sheets close from the button, the scrim, or a downward swipe.
        </Text>
      </Sheet>
      <BottomActions>
        <Button label="Open the app" onPress={leave} />
      </BottomActions>
    </View>
  );
}

function SchemeChip({ label, active, onPress }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.primary : colors.fill,
        },
      ]}
    >
      <Text style={[typeScale.buttonSmall, { color: active ? colors.onPrimary : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  schemeRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  tapRow: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 4 },
  tapTitle: { fontFamily: fonts.bold, fontSize: 13 },
  tapBody: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  chip: {
    height: 40,
    paddingHorizontal: 18,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stack: {
    gap: spacing.fieldGap,
  },
  iconRow: {
    flexDirection: 'row',
    gap: 10,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  boltRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  cardRow: {
    gap: 14,
    paddingVertical: 4,
  },
  tabPreview: {
    height: 150,
    position: 'relative',
  },
  artPlate: {
    width: 168,
    height: 168,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
