import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, useColorScheme, View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StripeProvider } from '@stripe/stripe-react-native';
import * as SplashScreen from 'expo-splash-screen';
import AppNavigator from './navigation/AppNavigator';
import LaunchSplashVideo from './components/LaunchSplashVideo';
import AppErrorBoundary from './components/AppErrorBoundary';
import { NetworkProvider } from './context/NetworkContext';
import {
  NotificationPromptGate,
  OfflineBanner,
  SessionExpiredGate,
  UpdateRequiredGate,
} from './components/states/AppGates';
import DismissKeyboard from './components/DismissKeyboard';
import NumberPadAccessory from './components/ui/NumberPadAccessory';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { ListingsProvider } from './context/ListingsContext';
import { UserProfileProvider } from './context/UserProfileContext';
import { PaymentMethodsProvider } from './context/PaymentMethodsContext';
import { GuestBookingsProvider } from './context/GuestBookingsContext';
import { MessagingProvider } from './context/MessagingContext';
import CrispSession from './components/CrispSession';
import { getStripePublishableKey, getStripeMerchantIdentifier, isApplePayConfigured } from './constants/stripe';
import {
  useFonts,
  Nunito_300Light,
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
} from '@expo-google-fonts/nunito';
import { CarterOne_400Regular } from '@expo-google-fonts/carter-one';
import { useReduceMotion } from './components/ui/useRiseIn';
import { subscribeFirstScreenReady } from './utils/launchReady';
import { startHomeDiscovery } from './utils/homeDiscoveryLoad';

function QaDevTools() {
  // Self-gates via qaToolsEnabled() (bedev + __DEV__ or EXPO_PUBLIC_QA_TOOLS).
  const Menu = require('./components/dev/QaDevMenu').default;
  return <Menu />;
}

function TestEnvBannerMount() {
  const Banner = require('./components/TestEnvBanner').default;
  return <Banner />;
}
import { dark } from './constants/theme';

const SPLASH_BG = '#DFF2F1';
const HOME_RISE = 8;
const EXIT_MS = 300;
const REDUCE_EXIT_MS = 200;
const EXIT_CAP_MS = 3000;

/** Cold start only. A return from the background does not replay the intro. */
let coldStartSplashDone = false;

SplashScreen.preventAutoHideAsync().catch(() => {});

function PushRegistration() {
  const { isAuthenticated, isReady } = useAuth();

  useEffect(() => {
    if (!isAuthenticated || !isReady) return undefined;
    let sub;
    (async () => {
      const push = await import('./services/pushNotifications');
      push.registerForPushNotificationsAsync().catch(() => {});
      sub = push.addNotificationResponseListener((response) => {
        const data = response?.notification?.request?.content?.data || {};
        Promise.all([
          import('./utils/bookingPushRoute'),
          import('./navigation/navigationRef'),
        ]).then(([{ bookingPushRoute }, { openBookingPush }]) => {
          if (bookingPushRoute(data)) openBookingPush(data);
        });
      });
    })();
    return () => sub?.remove();
  }, [isAuthenticated, isReady]);

  return null;
}

function AppProviders() {
  return (
    <NetworkProvider>
    <ListingsProvider>
      <UserProfileProvider>
        <PaymentMethodsProvider>
          <GuestBookingsProvider>
            <FavoritesProvider>
              <MessagingProvider>
                <CrispSession />
                <PushRegistration />
                <AppNavigator />
                <NumberPadAccessory />
                <OfflineBanner />
                <NotificationPromptGate />
                <SessionExpiredGate />
                <UpdateRequiredGate />
                <TestEnvBannerMount />
                <QaDevTools />
              </MessagingProvider>
            </FavoritesProvider>
          </GuestBookingsProvider>
        </PaymentMethodsProvider>
      </UserProfileProvider>
    </ListingsProvider>
    </NetworkProvider>
  );
}

function MainApp() {
  startHomeDiscovery();
  const stripeKey = getStripePublishableKey();
  const merchantIdentifier = getStripeMerchantIdentifier();
  const tree = (
    <SafeAreaProvider>
      <DismissKeyboard>
        <AppErrorBoundary>
          <AppProviders />
        </AppErrorBoundary>
      </DismissKeyboard>
    </SafeAreaProvider>
  );

  return (
    <AuthProvider>
      {stripeKey ? (
        <StripeProvider
          publishableKey={stripeKey}
          merchantIdentifier={isApplePayConfigured() ? merchantIdentifier : undefined}
        >
          {tree}
        </StripeProvider>
      ) : (
        tree
      )}
    </AuthProvider>
  );
}

export default function App() {
  const scheme = useColorScheme();
  const reduceMotion = useReduceMotion();
  const [splashPhase, setSplashPhase] = useState(coldStartSplashDone ? 'done' : 'playing');
  const [videoEnded, setVideoEnded] = useState(false);
  const [screenReady, setScreenReady] = useState(false);
  const [fontsLoaded] = useFonts({
    Nunito_300Light,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    CarterOne_400Regular,
  });
  const [fontsTimedOut, setFontsTimedOut] = useState(false);
  // Prefer real fonts; only fall through after a long wait so UI never mounts on system fonts.
  const fontsReady = fontsLoaded || fontsTimedOut;
  const homeOpacity = useRef(new Animated.Value(coldStartSplashDone ? 1 : 0)).current;
  const homeShift = useRef(new Animated.Value(coldStartSplashDone ? 0 : HOME_RISE)).current;
  const exitStarted = useRef(coldStartSplashDone);

  useEffect(() => {
    SplashScreen.setOptions?.({ fade: false, duration: 0 });
  }, []);

  useEffect(() => {
    if (!fontsReady) return undefined;
    SplashScreen.hideAsync().catch(() => {});
    return undefined;
  }, [fontsReady]);

  useEffect(() => {
    const timer = setTimeout(() => setFontsTimedOut(true), 12000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => subscribeFirstScreenReady(() => setScreenReady(true)), []);

  const homeReady = fontsReady && screenReady;

  useEffect(() => {
    if (splashPhase !== 'playing' || !videoEnded) return undefined;
    if (homeReady) {
      setSplashPhase('exiting');
      return undefined;
    }
    const cap = setTimeout(() => setSplashPhase('exiting'), EXIT_CAP_MS);
    return () => clearTimeout(cap);
  }, [homeReady, splashPhase, videoEnded]);

  useEffect(() => {
    if (splashPhase !== 'exiting' || exitStarted.current) return undefined;
    exitStarted.current = true;
    const duration = reduceMotion ? REDUCE_EXIT_MS : EXIT_MS;
    if (reduceMotion) homeShift.setValue(0);
    const rise = Animated.timing(homeShift, {
      toValue: 0,
      duration: reduceMotion ? 0 : duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    const fade = Animated.timing(homeOpacity, {
      toValue: 1,
      duration,
      easing: reduceMotion ? Easing.linear : Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    Animated.parallel([fade, rise]).start();
    return undefined;
  }, [homeOpacity, homeShift, reduceMotion, splashPhase]);

  const pageColor = scheme === 'dark' ? dark.background : SPLASH_BG;

  return (
    <View style={[styles.root, { backgroundColor: pageColor }]}>
      {fontsReady ? (
        <Animated.View
          pointerEvents={splashPhase === 'done' ? 'auto' : 'none'}
          style={[
            styles.app,
            { opacity: homeOpacity, transform: [{ translateY: homeShift }] },
          ]}
        >
          <MainApp />
        </Animated.View>
      ) : null}
      {splashPhase === 'done' ? null : (
        <LaunchSplashVideo
          fontsReady={fontsReady}
          exiting={splashPhase === 'exiting'}
          reduceMotion={reduceMotion}
          onVideoEnded={() => setVideoEnded(true)}
          onExitDone={() => {
            coldStartSplashDone = true;
            setSplashPhase('done');
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  app: {
    flex: 1,
  },
});
