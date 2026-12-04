import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getFocusedRouteNameFromRoute, StackActions } from '@react-navigation/native';
import { Svg, Path, Rect, Circle } from 'react-native-svg';
import { fonts, palette, shadow, useThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useMessaging } from '../../context/MessagingContext';
import { askForAccount } from '../../utils/guestIntent';
import { SHARED_BROWSE_ROUTE_NAMES } from '../../navigation/SharedBrowseScreens';

const TABS = {
  HomeTab: { label: 'Explore', Icon: ExploreIcon, root: 'HomeScreen' },
  RentalManagerScreen: { label: 'Trips', Icon: TripsIcon, root: 'RentalManagerScreen' },
  ChatScreen: { label: 'Messages', Icon: MessagesIcon, root: 'MessagesScreen' },
  ProfileScreen: { label: 'Profile', Icon: ProfileIcon, root: 'AccountManagementScreen' },
};

function nestedRouteName(route) {
  const named = getFocusedRouteNameFromRoute(route);
  if (named) return named;
  const routes = route?.state?.routes;
  if (!routes?.length) return undefined;
  const index = route.state.index ?? routes.length - 1;
  return routes[index]?.name;
}

function popSelectedTab(navigation, route, root) {
  if (!root) return;
  const child = route.state;
  const atRoot = !child?.routes?.length
    || (child.index === 0 && child.routes.length === 1 && child.routes[0].name === root);
  if (atRoot) return;
  if (child?.key && child.routes?.[0]?.name === root) {
    navigation.dispatch({
      ...StackActions.popToTop(),
      target: child.key,
    });
    return;
  }
  navigation.navigate(route.name, { screen: root });
}

const HIDDEN_ROUTES = new Set([
  ...SHARED_BROWSE_ROUTE_NAMES,
  'WhereToScreen',
  'NotificationsScreen',
  'NotificationInboxScreen',
  'ChatThreadScreen',
  'InviteFriendScreen',
  'ReferHostScreen',
  'ReferralsCreditsScreen',
  'TravelCreditScreen',
  'YourInvitesScreen',
  'CreditEarnedScreen',
  'AddCardScreen',
  'AutomaticMessagesScreen',
  'MessageSearchScreen',
  'MessagesArchivedScreen',
  'HelpScreen',
  'HelpTopicScreen',
  'HelpArticleScreen',
  'HelpThisTripScreen',
  'AccidentBreakdownScreen',
  'MessageUsScreen',
  'MessageSentScreen',
  'PaymentInformationScreen',
  'ContactInformationScreen',
  'ChangeEmailScreen',
  'ChangeAddressScreen',
  'ChangePasswordScreen',
  'PasswordChangeSuccessScreen',
  'DeleteAccountScreen',
  'PayoutsDashboardScreen',
  'FavouritesScreen',
  'YourRidesScreen',
  'PayoutDetailScreen',
  'PayoutSettingsScreen',
  'PayoutTaxScreen',
  'GuestBookingDetailsScreen',
  'GuestCheckInScreen',
  'GuestCheckoutScreen',
  'HostCheckoutScreen',
  'CheckInGuidelinesScreen',
  'GuestRentalAgreementScreen',
  'GuestRentalAgreementSignScreen',
  'GuestCheckoutTripCompleteScreen',
  'HostCheckoutTripCompleteScreen',
  'GuestHostReviewScreen',
  'HostGuestReviewScreen',
  'GuestCheckInReminderScreen',
  'GuestVehicleConditionPhotosScreen',
  'PhotoShootScreen',
  'GuestConditionPhotoReviewScreen',
  'HostBookingDetailsScreen',
  'HostReturnInspectionScreen',
  'HostTripClosedScreen',
  'HostReportIssueScreen',
  'ReportSentScreen',
  'GuestAfterTripChargesScreen',
  'HostCheckInScreen',
  'HostRentalAgreementScreen',
  'HostRentalAgreementSignScreen',
  'HostCheckInReminderScreen',
  'HostVehicleConditionPhotosScreen',
  'HostConditionPhotoReviewScreen',
  'CompletedRentalAgreementScreen',
  'TripStartedScreen',
]);

/**
 * Floating tab bar for Explore, Trips, Messages and Profile.
 * `preview` is for the dev UI kit: it does not open the account sheet.
 */
export default function TabBar({ state, navigation, preview = false }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { unreadTotal } = useMessaging();
  const night = colors.background === palette.nightRoad;

  if (!preview) {
    const focused = state.routes[state.index];
    const nested = nestedRouteName(focused);
    const root = TABS[focused?.name]?.root;
    const tripDetail = focused?.name === 'RentalManagerScreen' && nested && nested !== root;
    if (tripDetail || HIDDEN_ROUTES.has(nested)) return null;
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom, 10) }]}>
      <View
        style={[
          styles.bar,
          shadow.pill,
          { backgroundColor: colors.surface },
        ]}
      >
        {state.routes.map((route, index) => {
          const tab = TABS[route.name] || { label: route.name, Icon: ExploreIcon };
          const selected = state.index === index;
          const onPress = () => {
            if (!preview && !user && route.name !== 'HomeTab') {
              askForAccount('account', { kind: 'tab', tab: route.name });
              return;
            }
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (event.defaultPrevented) return;
            if (!selected) navigation.navigate(route.name);
            else if (!preview) popSelectedTab(navigation, route, tab.root);
          };
          const iconColor = selected
            ? palette.deepTeal
            : night
              ? colors.textSecondary
              : '#687175';
          const showBadge = route.name === 'ChatScreen' && unreadTotal > 0;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected }}
              onPress={onPress}
              style={[styles.tab, selected ? styles.tabOn : styles.tabIdle]}
            >
              <View>
                <tab.Icon color={iconColor} size={selected ? 20 : 22} />
                {showBadge ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {unreadTotal > 99 ? '99+' : String(unreadTotal)}
                    </Text>
                  </View>
                ) : null}
              </View>
              {selected ? (
                <Text style={[styles.label, { color: palette.deepTeal }]} numberOfLines={1}>
                  {tab.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ExploreIcon({ color, size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M4 10.5 12 4l8 6.5V20h-5v-6h-6v6H4z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </Svg>
  );
}

function TripsIcon({ color, size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Rect x="4" y="5" width="16" height="15" rx="3" stroke={color} strokeWidth={1.9} />
      <Path d="M4 10h16M8 14h4" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
    </Svg>
  );
}

function MessagesIcon({ color, size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M5 18l-1 3 4-2h9a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v7"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ProfileIcon({ color, size }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8" r="4" stroke={color} strokeWidth={1.9} />
      <Path
        d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"
        stroke={color}
        strokeWidth={1.9}
        strokeLinecap="round"
      />
    </Svg>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
  },
  bar: {
    height: 64,
    borderRadius: 32,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tab: {
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tabIdle: {
    width: 48,
  },
  tabOn: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(58,175,169,0.16)',
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 14,
    lineHeight: 18,
    flexShrink: 0,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: palette.yellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: fonts.heavy,
    fontSize: 9,
    lineHeight: 12,
    color: palette.nightRoad,
  },
});
