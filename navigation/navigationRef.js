import { Linking } from 'react-native';
import { createNavigationContainerRef } from '@react-navigation/native';
import { consumeGuestIntent } from '../utils/guestIntent';
import { bookingPushRoute } from '../utils/bookingPushRoute';

export const navigationRef = createNavigationContainerRef();

export function resetToWelcome() {
  if (navigationRef.isReady()) {
    navigationRef.reset({ index: 0, routes: [{ name: 'Welcome' }] });
  }
}

function homeReset() {
  return { index: 0, routes: [{ name: 'MainTabs' }] };
}

function replayGuestIntent(intent) {
  if (!intent) {
    navigationRef.reset(homeReset());
    return;
  }
  if (intent.kind === 'tab') {
    const names = ['HomeTab', 'RentalManagerScreen', 'ChatScreen', 'ProfileScreen'];
    const index = Math.max(0, names.indexOf(intent.tab));
    navigationRef.reset({
      index: 0,
      routes: [{
        name: 'MainTabs',
        state: { index, routes: names.map((name) => ({ name })) },
      }],
    });
    return;
  }
  navigationRef.reset(homeReset());
  if (intent.kind === 'listing') {
    setTimeout(() => {
      if (!navigationRef.isReady()) return;
      navigationRef.navigate('MainTabs', {
        screen: 'HomeTab',
        params: {
          screen: 'VehicleDetailScreen',
          params: {
            listing: intent.listing,
            bookingDates: intent.bookingDates,
            guestAction: intent.action,
          },
        },
      });
    }, 50);
  }
  if (intent.kind === 'list') {
    setTimeout(() => {
      if (!navigationRef.isReady()) return;
      navigationRef.navigate('ListRideStack');
    }, 50);
  }
  if (intent.kind === 'hostStep' && intent.screen) {
    setTimeout(() => {
      if (!navigationRef.isReady()) return;
      navigationRef.navigate('ListRideStack', { screen: intent.screen });
    }, 50);
  }
}

export function resetToMainTabs() {
  const go = () => {
    if (!navigationRef.isReady()) return false;
    replayGuestIntent(consumeGuestIntent());
    return true;
  };
  if (go()) return;
  // Auth may finish before NavigationContainer is ready (common on cold start).
  let attempts = 0;
  const timer = setInterval(() => {
    attempts += 1;
    if (go() || attempts >= 20) clearInterval(timer);
  }, 50);
}

/** A booking push opens the trip, or the matching result screen. */
export function openBookingPush(data) {
  const route = bookingPushRoute(data);
  if (!route) return;
  if (route.kind === 'link') {
    Linking.openURL(route.url).catch(() => {});
    return;
  }
  if (!navigationRef.isReady()) return;
  if (route.kind === 'overlay' || route.kind === 'root') {
    navigationRef.navigate(route.name, route.params);
    return;
  }
  if (route.kind === 'tab') {
    const params = route.params?.screen
      ? { ...route.params, initial: false }
      : route.params;
    navigationRef.navigate('MainTabs', { screen: route.name, params });
    return;
  }
  navigationRef.navigate('MainTabs', {
    screen: 'RentalManagerScreen',
    params: { screen: route.name, params: route.params, initial: false },
  });
}
