import React, { useEffect } from 'react';
import { Linking, useColorScheme, View } from 'react-native';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { navigationRef } from './navigationRef';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import WelcomeScreen from '../screens/WelcomeScreen';
import GuestAccountSheet from '../components/GuestAccountSheet';
import TabBar from '../components/ui/TabBar';
import VerifyPhoneScreen from '../screens/VerifyPhoneScreen';
import { signupRoute } from './signupRoute';
import { dark } from '../constants/theme';

const SPLASH_MINT = '#DFF2F1';
import RedesignUiKitScreen from '../screens/RedesignUiKitScreen';
import AuthScreen from '../screens/AuthScreen';
import TermsAndConditionsScreen from '../screens/TermsAndConditionsScreen';
import CommunityGuidelinesScreen from '../screens/CommunityGuidelinesScreen';
import EmailVerificationScreen from '../screens/EmailVerificationScreen';
import ExtendTripScreen from '../screens/ExtendTripScreen';
import ExtensionResultScreen from '../screens/ExtensionResultScreen';
import TripEndingSoonScreen from '../screens/TripEndingSoonScreen';
import CancelTripScreen from '../screens/CancelTripScreen';
import TripCancelledScreen from '../screens/TripCancelledScreen';
import HostCancelledScreen from '../screens/HostCancelledScreen';
import ForgotPasswordScreen from '../screens/ForgotPasswordScreen';
import ResetLinkSentScreen from '../screens/ResetLinkSentScreen';
import ResetLinkExpiredScreen from '../screens/ResetLinkExpiredScreen';
import ResetPasswordScreen from '../screens/ResetPasswordScreen';
import EmailChangeSuccessScreen from '../screens/EmailChangeSuccessScreen';
import HomeScreen from '../screens/HomeScreen';
import WhereToScreen from '../screens/WhereToScreen';
import RentalManagerScreen from '../screens/RentalManagerScreen';
import AccountManagementScreen from '../screens/AccountManagementScreen';
import DeleteAccountScreen from '../screens/DeleteAccountScreen';
import ContactInformationScreen from '../screens/ContactInformationScreen';
import ChangeEmailScreen from '../screens/ChangeEmailScreen';
import ChangeAddressScreen from '../screens/ChangeAddressScreen';
import ChangePasswordScreen from '../screens/ChangePasswordScreen';
import PasswordChangeSuccessScreen from '../screens/PasswordChangeSuccessScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import NotificationInboxScreen from '../screens/NotificationInboxScreen';
import PaymentInformationScreen from '../screens/PaymentInformationScreen';
import MessagesScreen, { MessagesArchivedScreen } from '../screens/MessagesScreen';
import MessageSearchScreen from '../screens/MessageSearchScreen';
import AutomaticMessagesScreen from '../screens/AutomaticMessagesScreen';
import FavouritesScreen from '../screens/FavouritesScreen';
import RentalRequestScreen from '../screens/RentalRequestScreen';
import ActiveRentalsScreen from '../screens/ActiveRentalsScreen';
import GuestBookingDetailsScreen from '../screens/GuestBookingDetailsScreen';
import GuestCheckInScreen from '../screens/GuestCheckInScreen';
import GuestCheckoutScreen from '../screens/GuestCheckoutScreen';
import HostCheckoutScreen from '../screens/HostCheckoutScreen';
import CheckInGuidelinesScreen from '../screens/CheckInGuidelinesScreen';
import GuestRentalAgreementScreen from '../screens/GuestRentalAgreementScreen';
import TripStartedScreen from '../screens/TripStartedScreen';
import GuestRentalAgreementSignScreen from '../screens/GuestRentalAgreementSignScreen';
import GuestCheckoutTripCompleteScreen from '../screens/GuestCheckoutTripCompleteScreen';
import HostCheckoutTripCompleteScreen from '../screens/HostCheckoutTripCompleteScreen';
import GuestHostReviewScreen from '../screens/GuestHostReviewScreen';
import LegacyReviewSentScreen from '../screens/ReviewSentScreen';
import HostGuestReviewScreen from '../screens/HostGuestReviewScreen';
import GuestCheckInReminderScreen from '../screens/GuestCheckInReminderScreen';
import HostCheckInScreen from '../screens/HostCheckInScreen';
import HostRentalAgreementScreen from '../screens/HostRentalAgreementScreen';
import HostRentalAgreementSignScreen from '../screens/HostRentalAgreementSignScreen';
import HostCheckInReminderScreen from '../screens/HostCheckInReminderScreen';
import GuestVehicleConditionPhotosScreen from '../screens/GuestVehicleConditionPhotosScreen';
import HostVehicleConditionPhotosScreen from '../screens/HostVehicleConditionPhotosScreen';
import HostConditionPhotoReviewScreen from '../screens/HostConditionPhotoReviewScreen';
import GuestConditionPhotoReviewScreen from '../screens/GuestConditionPhotoReviewScreen';
import PhotoShootScreen from '../screens/PhotoShootScreen';
import HostBookingDetailsScreen from '../screens/HostBookingDetailsScreen';
import HostReturnInspectionScreen from '../screens/HostReturnInspectionScreen';
import HostTripClosedScreen from '../screens/HostTripClosedScreen';
import HostReportIssueScreen from '../screens/HostReportIssueScreen';
import ReportSentScreen from '../screens/ReportSentScreen';
import GuestAfterTripChargesScreen from '../screens/GuestAfterTripChargesScreen';
import RentalAgreementsScreen from '../screens/RentalAgreementsScreen';
import CompletedRentalAgreementScreen from '../screens/CompletedRentalAgreementScreen';
import RentalHistoryScreen from '../screens/RentalHistoryScreen';
import PayoutsHomeScreen from '../screens/hosting/PayoutsHomeScreen';
import PayoutDetailScreen from '../screens/hosting/PayoutDetailScreen';
import PayoutSettingsScreen from '../screens/hosting/PayoutSettingsScreen';
import PayoutTaxScreen from '../screens/hosting/PayoutTaxScreen';
import PayoutEmptyStateScreen from '../screens/PayoutEmptyStateScreen';
import GetPaidStack from './GetPaidStack';
import HostPayoutBankScreen from '../screens/hosting/HostPayoutBankScreen';
import HostPayoutDetailsScreen from '../screens/hosting/HostPayoutDetailsScreen';
import HostPayoutMoreScreen from '../screens/hosting/HostPayoutMoreScreen';
import HostPayoutReadyScreen from '../screens/hosting/HostPayoutReadyScreen';
import HostPayoutStartScreen from '../screens/hosting/HostPayoutStartScreen';
import EmptyVehicleSearchScreen from '../screens/EmptyVehicleSearchScreen';
import SearchResultsScreen from '../screens/SearchResultsScreen';
import ListRideStack from './ListRideStack';
import { SharedBrowseScreens } from './SharedBrowseScreens';
import ListingsScreen from '../screens/ListingsScreen';
import YourRidesScreen from '../screens/hosting/YourRidesScreen';
import HostRequestScreen from '../screens/hosting/HostRequestScreen';
import HostExtensionScreen from '../screens/hosting/HostExtensionScreen';
import HostReviewGuestScreen from '../screens/hosting/HostReviewGuestScreen';
import { ExtensionApprovedScreen, RequestAcceptedScreen, RequestDeclinedScreen, ReviewSentScreen } from '../screens/hosting/RequestResultScreens';
import ReferralsCreditsScreen from '../screens/ReferralsCreditsScreen';
import ReferHostScreen from '../screens/ReferHostScreen';
import TravelCreditScreen from '../screens/TravelCreditScreen';
import YourInvitesScreen from '../screens/YourInvitesScreen';
import CreditEarnedScreen from '../screens/CreditEarnedScreen';
import HelpScreen from '../screens/HelpScreen';
import HelpTopicScreen from '../screens/HelpTopicScreen';
import HelpArticleScreen from '../screens/HelpArticleScreen';
import HelpThisTripScreen from '../screens/HelpThisTripScreen';
import AccidentBreakdownScreen from '../screens/AccidentBreakdownScreen';
import MessageUsScreen from '../screens/MessageUsScreen';
import MessageSentScreen from '../screens/MessageSentScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const ProfileStackNav = createNativeStackNavigator();
const HomeStackNav = createNativeStackNavigator();

function HomeStack() {
  return (
    <HomeStackNav.Navigator screenOptions={{ headerShown: false }}>
      <HomeStackNav.Screen name="HomeScreen" component={HomeScreen} />
      <HomeStackNav.Screen
        name="WhereToScreen"
        component={WhereToScreen}
        options={{ animation: 'slide_from_bottom' }}
      />
      <HomeStackNav.Screen name="NotificationsScreen" component={NotificationsScreen} />
      <HomeStackNav.Screen name="NotificationInboxScreen" component={NotificationInboxScreen} />
      <HomeStackNav.Screen name="SearchResultsScreen" component={SearchResultsScreen} />
      <HomeStackNav.Screen name="EmptyVehicleSearchScreen" component={EmptyVehicleSearchScreen} />
      {SharedBrowseScreens({ Stack: HomeStackNav, includeChatThread: true })}
    </HomeStackNav.Navigator>
  );
}

function ProfileStack() {
  return (
    <ProfileStackNav.Navigator screenOptions={{ headerShown: false }}>
      <ProfileStackNav.Screen name="AccountManagementScreen" component={AccountManagementScreen} />
      <ProfileStackNav.Screen name="DeleteAccountScreen" component={DeleteAccountScreen} />
      <ProfileStackNav.Screen name="ContactInformationScreen" component={ContactInformationScreen} />
      <ProfileStackNav.Screen name="ChangeEmailScreen" component={ChangeEmailScreen} options={{ presentation: 'modal' }} />
      <ProfileStackNav.Screen name="ChangeAddressScreen" component={ChangeAddressScreen} />
      <ProfileStackNav.Screen name="ChangePasswordScreen" component={ChangePasswordScreen} />
      <ProfileStackNav.Screen name="PasswordChangeSuccessScreen" component={PasswordChangeSuccessScreen} />
      <ProfileStackNav.Screen name="NotificationsScreen" component={NotificationsScreen} />
      <ProfileStackNav.Screen name="NotificationInboxScreen" component={NotificationInboxScreen} />
      <ProfileStackNav.Screen name="PaymentInformationScreen" component={PaymentInformationScreen} />
      <ProfileStackNav.Screen name="FavouritesScreen" component={FavouritesScreen} />
      <ProfileStackNav.Screen name="ListingsScreen" component={ListingsScreen} />
      <ProfileStackNav.Screen name="YourRidesScreen" component={YourRidesScreen} />
      <ProfileStackNav.Screen name="PayoutsDashboardScreen" component={PayoutsHomeScreen} />
      <ProfileStackNav.Screen name="PayoutDetailScreen" component={PayoutDetailScreen} />
      <ProfileStackNav.Screen name="PayoutSettingsScreen" component={PayoutSettingsScreen} />
      <ProfileStackNav.Screen name="PayoutTaxScreen" component={PayoutTaxScreen} />
      <ProfileStackNav.Screen name="GetPaidLandingScreen" component={HostPayoutStartScreen} />
      <ProfileStackNav.Screen name="HostPayoutDetailsScreen" component={HostPayoutDetailsScreen} />
      <ProfileStackNav.Screen name="HostPayoutBankScreen" component={HostPayoutBankScreen} />
      <ProfileStackNav.Screen name="HostPayoutReadyScreen" component={HostPayoutReadyScreen} />
      <ProfileStackNav.Screen name="HostPayoutMoreScreen" component={HostPayoutMoreScreen} />
      <ProfileStackNav.Screen name="ReferralsCreditsScreen" component={ReferralsCreditsScreen} />
      <ProfileStackNav.Screen name="YourInvitesScreen" component={YourInvitesScreen} />
      <ProfileStackNav.Screen name="CreditEarnedScreen" component={CreditEarnedScreen} />
      <ProfileStackNav.Screen name="ReferHostScreen" component={ReferHostScreen} />
      <ProfileStackNav.Screen name="TravelCreditScreen" component={TravelCreditScreen} />
      <ProfileStackNav.Screen name="HelpScreen" component={HelpScreen} />
      <ProfileStackNav.Screen name="HelpTopicScreen" component={HelpTopicScreen} />
      <ProfileStackNav.Screen name="HelpArticleScreen" component={HelpArticleScreen} />
      <ProfileStackNav.Screen name="HelpThisTripScreen" component={HelpThisTripScreen} />
      <ProfileStackNav.Screen name="AccidentBreakdownScreen" component={AccidentBreakdownScreen} />
      <ProfileStackNav.Screen name="MessageUsScreen" component={MessageUsScreen} />
      <ProfileStackNav.Screen name="MessageSentScreen" component={MessageSentScreen} />
      <ProfileStackNav.Screen name="TermsAndConditionsScreen" component={TermsAndConditionsScreen} />
      <ProfileStackNav.Screen name="CommunityGuidelinesScreen" component={CommunityGuidelinesScreen} />
      {/* Nested flows stay on this stack so Back returns here */}
      {SharedBrowseScreens({ Stack: ProfileStackNav, includeChatThread: true })}
    </ProfileStackNav.Navigator>
  );
}

const RentalManagerStackNav = createNativeStackNavigator();

function RentalManagerStack() {
  return (
    <RentalManagerStackNav.Navigator screenOptions={{ headerShown: false }}>
      <RentalManagerStackNav.Screen name="RentalManagerScreen" component={RentalManagerScreen} />
      <RentalManagerStackNav.Screen name="RentalRequestScreen" component={RentalRequestScreen} />
      <RentalManagerStackNav.Screen name="HostRequestScreen" component={HostRequestScreen} />
      <RentalManagerStackNav.Screen name="RequestAcceptedScreen" component={RequestAcceptedScreen} />
      <RentalManagerStackNav.Screen name="RequestDeclinedScreen" component={RequestDeclinedScreen} />
      <RentalManagerStackNav.Screen name="HostExtensionScreen" component={HostExtensionScreen} />
      <RentalManagerStackNav.Screen name="ExtensionApprovedScreen" component={ExtensionApprovedScreen} />
      <RentalManagerStackNav.Screen name="HostReviewGuestScreen" component={HostReviewGuestScreen} />
      <RentalManagerStackNav.Screen name="ReviewSentScreen" component={ReviewSentScreen} />
      <RentalManagerStackNav.Screen name="ActiveRentalsScreen" component={ActiveRentalsScreen} />
      <RentalManagerStackNav.Screen name="GuestBookingDetailsScreen" component={GuestBookingDetailsScreen} />
      <RentalManagerStackNav.Screen name="MessageUsScreen" component={MessageUsScreen} />
      <RentalManagerStackNav.Screen name="MessageSentScreen" component={MessageSentScreen} />
      <RentalManagerStackNav.Screen name="GuestCheckInScreen" component={GuestCheckInScreen} />
      <RentalManagerStackNav.Screen name="GuestCheckoutScreen" component={GuestCheckoutScreen} />
      <RentalManagerStackNav.Screen name="HostCheckoutScreen" component={HostCheckoutScreen} />
      <RentalManagerStackNav.Screen name="CheckInGuidelinesScreen" component={CheckInGuidelinesScreen} />
      <RentalManagerStackNav.Screen name="GuestRentalAgreementScreen" component={GuestRentalAgreementScreen} />
      <RentalManagerStackNav.Screen name="TripStartedScreen" component={TripStartedScreen} options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      <RentalManagerStackNav.Screen name="GuestRentalAgreementSignScreen" component={GuestRentalAgreementSignScreen} />
      <RentalManagerStackNav.Screen name="GuestCheckoutTripCompleteScreen" component={GuestCheckoutTripCompleteScreen} />
      <RentalManagerStackNav.Screen name="HostCheckoutTripCompleteScreen" component={HostCheckoutTripCompleteScreen} />
      <RentalManagerStackNav.Screen name="GuestHostReviewScreen" component={GuestHostReviewScreen} />
      <RentalManagerStackNav.Screen name="HostGuestReviewScreen" component={HostGuestReviewScreen} />
      <RentalManagerStackNav.Screen name="GuestCheckInReminderScreen" component={GuestCheckInReminderScreen} />
      <RentalManagerStackNav.Screen name="HostCheckInScreen" component={HostCheckInScreen} />
      <RentalManagerStackNav.Screen name="HostRentalAgreementScreen" component={HostRentalAgreementScreen} />
      <RentalManagerStackNav.Screen name="HostRentalAgreementSignScreen" component={HostRentalAgreementSignScreen} />
      <RentalManagerStackNav.Screen name="HostCheckInReminderScreen" component={HostCheckInReminderScreen} />
      <RentalManagerStackNav.Screen name="GuestVehicleConditionPhotosScreen" component={GuestVehicleConditionPhotosScreen} />
      <RentalManagerStackNav.Screen name="HostVehicleConditionPhotosScreen" component={HostVehicleConditionPhotosScreen} />
      <RentalManagerStackNav.Screen name="PhotoShootScreen" component={PhotoShootScreen} />
      <RentalManagerStackNav.Screen name="GuestConditionPhotoReviewScreen" component={GuestConditionPhotoReviewScreen} />
      <RentalManagerStackNav.Screen name="HostConditionPhotoReviewScreen" component={HostConditionPhotoReviewScreen} />
      <RentalManagerStackNav.Screen name="HostBookingDetailsScreen" component={HostBookingDetailsScreen} />
      <RentalManagerStackNav.Screen name="HostReturnInspectionScreen" component={HostReturnInspectionScreen} />
      <RentalManagerStackNav.Screen name="HostTripClosedScreen" component={HostTripClosedScreen} />
      <RentalManagerStackNav.Screen name="HostReportIssueScreen" component={HostReportIssueScreen} />
      <RentalManagerStackNav.Screen name="ReportSentScreen" component={ReportSentScreen} />
      <RentalManagerStackNav.Screen name="GuestAfterTripChargesScreen" component={GuestAfterTripChargesScreen} />
      <RentalManagerStackNav.Screen name="RentalAgreementsScreen" component={RentalAgreementsScreen} />
      <RentalManagerStackNav.Screen name="CompletedRentalAgreementScreen" component={CompletedRentalAgreementScreen} />
      <RentalManagerStackNav.Screen name="RentalHistoryScreen" component={RentalHistoryScreen} />
      <RentalManagerStackNav.Screen name="PayoutsDashboardScreen" component={PayoutsHomeScreen} />
      <RentalManagerStackNav.Screen name="PayoutDetailScreen" component={PayoutDetailScreen} />
      <RentalManagerStackNav.Screen name="PayoutSettingsScreen" component={PayoutSettingsScreen} />
      <RentalManagerStackNav.Screen name="HostPayoutDetailsScreen" component={HostPayoutDetailsScreen} />
      <RentalManagerStackNav.Screen name="PayoutTaxScreen" component={PayoutTaxScreen} />
      <RentalManagerStackNav.Screen name="HostPayoutBankScreen" component={HostPayoutBankScreen} />
      <RentalManagerStackNav.Screen name="HostPayoutMoreScreen" component={HostPayoutMoreScreen} />
      {SharedBrowseScreens({ Stack: RentalManagerStackNav, includeChatThread: true })}
    </RentalManagerStackNav.Navigator>
  );
}

const MessagingStackNav = createNativeStackNavigator();

function MessagingStack() {
  return (
    <MessagingStackNav.Navigator screenOptions={{ headerShown: false }}>
      <MessagingStackNav.Screen name="MessagesScreen" component={MessagesScreen} />
      <MessagingStackNav.Screen name="MessagesArchivedScreen" component={MessagesArchivedScreen} />
      <MessagingStackNav.Screen name="MessageSearchScreen" component={MessageSearchScreen} />
      <MessagingStackNav.Screen name="AutomaticMessagesScreen" component={AutomaticMessagesScreen} />
      <MessagingStackNav.Screen
        name="ChatThreadScreen"
        getComponent={() => require('../screens/ChatThreadScreen').default}
      />
      {/* ChatThread already registered above — don't duplicate */}
      {SharedBrowseScreens({ Stack: MessagingStackNav, includeChatThread: false })}
    </MessagingStackNav.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{ headerShown: false, lazy: true }}
      tabBar={props => <TabBar {...props} />}
    >
      <Tab.Screen name="HomeTab" component={HomeStack} />
      <Tab.Screen name="RentalManagerScreen" component={RentalManagerStack} />
      <Tab.Screen name="ChatScreen" component={MessagingStack} />
      <Tab.Screen name="ProfileScreen" component={ProfileStack} />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { isReady, user } = useAuth();
  const scheme = useColorScheme();
  const pageColor = scheme === 'dark' ? dark.background : SPLASH_MINT;
  const navTheme = {
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, background: pageColor },
  };

  useEffect(() => {
    if (!isReady) return undefined;

    const openFromUrl = (url) => {
      if (!url || !navigationRef.isReady()) return;
      try {
        // Custom scheme: com.rentyourride.ios://confirm-email-change?token=
        // HTTPS (if universal links / paste): …/confirm-email-change?token=
        const normalized = url.replace(/^com\.rentyourride\.ios:\/*/i, 'https://app.rentyourride.ca/');
        const parsed = new URL(normalized);
        const path = parsed.pathname.replace(/\/$/, '');
        const token = (
          parsed.searchParams.get('token') ||
          parsed.searchParams.get('passwordRecoveryVerificationToken') ||
          parsed.searchParams.get('emailChangeToken') ||
          ''
        ).trim();
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-make-trip')) {
          import('../utils/devMakeTrip').then((mod) => mod.devMakeTrip({
            title: parsed.searchParams.get('title') || undefined,
          })).catch(() => {});
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-list-ride')) {
          const screen = parsed.searchParams.get('screen') || 'ListYourRideScreen';
          navigationRef.navigate('ListRideStack', {
            screen,
            params: {
              days: parsed.searchParams.get('days') || undefined,
              tick: parsed.searchParams.get('tick') || String(Date.now()),
              listingId: parsed.searchParams.get('id') || undefined,
              ...(screen === 'VehicleDetailScreen' && parsed.searchParams.get('id')
                ? { listing: { id: parsed.searchParams.get('id') } }
                : {}),
            },
          });
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-payout-more')) {
          navigationRef.navigate('GetPaidStack', {
            screen: 'HostPayoutMoreScreen',
            params: { preview: '1' },
          });
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-profile')) {
          const screen = parsed.searchParams.get('screen') || 'AccountManagementScreen';
          navigationRef.navigate('MainTabs', {
            screen: 'ProfileScreen',
            params: {
              screen,
              initial: false,
              params: {
                currentEmail: parsed.searchParams.get('email') || undefined,
                mode: parsed.searchParams.get('mode') || undefined,
                phoneNumber: parsed.searchParams.get('phone') || undefined,
                tick: String(Date.now()),
              },
            },
          });
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-your-rides')) {
          navigationRef.navigate('MainTabs', {
            screen: 'ProfileScreen',
            params: {
              screen: 'YourRidesScreen',
              initial: false,
              params: { tick: parsed.searchParams.get('tick') || String(Date.now()) },
            },
          });
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-ui-kit')) {
          navigationRef.navigate('RedesignUiKit', {
            scene: parsed.searchParams.get('scene') || undefined,
            section: parsed.searchParams.get('section') || undefined,
            from: parsed.searchParams.get('from') || undefined,
            reduceMotion: parsed.searchParams.get('reduceMotion') || undefined,
            tick: parsed.searchParams.get('tick') || String(Date.now()),
          });
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-trips')) {
          const role = parsed.searchParams.get('role') === 'host' ? 'host' : 'guest';
          const when = parsed.searchParams.get('when') === 'past' ? 'past' : 'upcoming';
          const screen = parsed.searchParams.get('screen');
          const bookingId = parsed.searchParams.get('bookingId') || undefined;
          const flow = parsed.searchParams.get('flow') || 'guestCheckIn';
          const phase = parsed.searchParams.get('phase');
          const step = parsed.searchParams.get('step');
          const fuel = parsed.searchParams.get('fuel') || undefined;
          const odo = parsed.searchParams.get('odo') || undefined;
          const part = parsed.searchParams.get('part') || undefined;
          const outcome = parsed.searchParams.get('outcome') || undefined;
          const days = parsed.searchParams.get('days') || undefined;
          const amount = parsed.searchParams.get('amount') || undefined;
          const shotParams = {
            bookingId, flow, preview: parsed.searchParams.get('preview') === '1', phase, step, fuel, odo, part, outcome, days, amount,
          };
          const rootTripScreens = ['ExtendTripScreen', 'ExtensionResultScreen', 'TripEndingSoonScreen', 'CancelTripScreen', 'TripCancelledScreen', 'HostCancelledScreen', 'GuestCheckoutScreen', 'GuestCheckoutTripCompleteScreen', 'ReviewSentScreen'];
          if (screen && rootTripScreens.includes(screen)) {
            navigationRef.navigate(screen, shotParams);
            return;
          }
          if (screen) {
            navigationRef.navigate('MainTabs', {
              screen: 'RentalManagerScreen',
              params: {
                screen,
                initial: false,
                params: { bookingId, flow, preview: parsed.searchParams.get('preview') === '1', phase, step, fuel, odo, part, outcome },
              },
            });
            return;
          }
          navigationRef.navigate('MainTabs', {
            screen: 'RentalManagerScreen',
            params: {
              screen: 'RentalManagerScreen',
              params: { role, when },
            },
          });
          return;
        }
        if (typeof __DEV__ !== 'undefined' && __DEV__ && path.endsWith('/dev-chat')) {
          const conversationId = parsed.searchParams.get('id');
          if (conversationId) {
            navigationRef.navigate('MainTabs', {
              screen: 'ChatScreen',
              params: {
                screen: 'ChatThreadScreen',
                initial: false,
                params: { conversationId },
              },
            });
          }
          return;
        }
        if (path === '/payouts' || path.endsWith('/payouts')) {
          // Payouts live on the Profile stack so Back returns to Your rides / Profile.
          const screen = parsed.searchParams.get('screen') || 'GetPaidLandingScreen';
          navigationRef.navigate('MainTabs', {
            screen: 'ProfileScreen',
            params: {
              screen,
              initial: false,
              params: {
                tick: parsed.searchParams.get('tick') || String(Date.now()),
                payoutId: parsed.searchParams.get('payoutId') || undefined,
              },
            },
          });
          return;
        }
        if (!token) return;
        if (path === '/reset-password' || path.endsWith('/reset-password')) {
          navigationRef.navigate('ResetPasswordScreen', { token });
          return;
        }
        if (
          path === '/confirm-email-change' ||
          path.endsWith('/confirm-email-change')
        ) {
          navigationRef.navigate('EmailChangeSuccessScreen', { token });
        }
      } catch {
        // ignore malformed urls
      }
    };

    Linking.getInitialURL().then(openFromUrl).catch(() => {});
    const sub = Linking.addEventListener('url', ({ url }) => openFromUrl(url));
    return () => sub.remove();
  }, [isReady]);

  if (!isReady) {
    return <View style={{ flex: 1, backgroundColor: pageColor }} />;
  }

  const fullScreen = { presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: pageColor } };

  return (
    <NavigationContainer ref={navigationRef} theme={navTheme}>
      <Stack.Navigator
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: pageColor } }}
        initialRouteName={
          __DEV__ && process.env.EXPO_PUBLIC_UI_KIT === '1'
            ? 'RedesignUiKit'
            : signupRoute(user) === 'phone'
              ? 'VerifyPhone'
              : signupRoute(user) === 'home'
                ? 'MainTabs'
                : 'Welcome'
        }
      >
        {__DEV__ ? (
          <Stack.Screen name="RedesignUiKit" component={RedesignUiKitScreen} />
        ) : null}
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="VerifyPhone" component={VerifyPhoneScreen} />
        <Stack.Screen name="AuthScreen" component={AuthScreen} />
        <Stack.Screen name="TermsAndConditionsScreen" component={TermsAndConditionsScreen} />
        <Stack.Screen name="CommunityGuidelinesScreen" component={CommunityGuidelinesScreen} />
        <Stack.Screen name="EmailVerificationScreen" component={EmailVerificationScreen} />
        <Stack.Screen name="CardDeclinedScreen" getComponent={() => require('../screens/CardDeclinedScreen').default} options={fullScreen} />
        <Stack.Screen name="DatesJustBookedScreen" getComponent={() => require('../screens/DatesJustBookedScreen').default} options={fullScreen} />
        <Stack.Screen name="ExtendTripScreen" component={ExtendTripScreen} options={{ presentation: 'transparentModal', animation: 'fade' }} />
        <Stack.Screen name="ExtensionResultScreen" component={ExtensionResultScreen} options={fullScreen} />
        <Stack.Screen name="TripEndingSoonScreen" component={TripEndingSoonScreen} options={fullScreen} />
        <Stack.Screen name="CancelTripScreen" component={CancelTripScreen} options={fullScreen} />
        <Stack.Screen name="TripCancelledScreen" component={TripCancelledScreen} options={fullScreen} />
        <Stack.Screen name="HostCancelledScreen" component={HostCancelledScreen} options={fullScreen} />
        <Stack.Screen name="GuestCheckoutScreen" component={GuestCheckoutScreen} options={fullScreen} />
        <Stack.Screen name="GuestCheckoutTripCompleteScreen" component={GuestCheckoutTripCompleteScreen} options={fullScreen} />
        <Stack.Screen name="ReviewSentScreen" component={LegacyReviewSentScreen} options={fullScreen} />
        <Stack.Screen name="ForgotPasswordScreen" component={ForgotPasswordScreen} />
        <Stack.Screen name="ResetLinkSentScreen" component={ResetLinkSentScreen} />
        <Stack.Screen name="ResetLinkExpiredScreen" component={ResetLinkExpiredScreen} />
        <Stack.Screen name="ResetPasswordScreen" component={ResetPasswordScreen} />
        <Stack.Screen
          name="EmailChangeSuccessScreen"
          component={EmailChangeSuccessScreen}
        />
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="PayoutEmptyStateScreen" component={PayoutEmptyStateScreen} />
        <Stack.Screen name="GetPaidStack" component={GetPaidStack} />
        <Stack.Screen name="ListRideStack" component={ListRideStack} />
      </Stack.Navigator>
      <GuestAccountSheet />
    </NavigationContainer>
  );
}
