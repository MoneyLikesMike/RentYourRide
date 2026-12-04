import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { registerPushToken as registerPushTokenApi, removePushToken as removePushTokenApi } from './usersApi';

const PUSH_TOKEN_STORAGE_KEY = '@ryr_expo_push_token_v1';

let lastRegisteredPushToken = null;

/**
 * Prefer ExpoDevice when the native module is linked. Never `require('expo-device')`
 * here — a stale binary throws "Cannot find native module 'ExpoDevice'" at import time.
 */
function isPhysicalDevice() {
  const expoDevice = NativeModules.ExpoDevice;
  if (expoDevice && typeof expoDevice.isDevice === 'boolean') {
    return expoDevice.isDevice;
  }
  return true;
}

let pushConfigured = false;

export function configurePushNotifications() {
  if (pushConfigured) return;
  pushConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

function getExpoProjectId() {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId ??
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ??
    null
  );
}

export async function registerForPushNotificationsAsync() {
  configurePushNotifications();
  if (!isPhysicalDevice()) {
    return null;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Rent Your Ride',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const projectId = getExpoProjectId();
  const tokenResponse = projectId
    ? await Notifications.getExpoPushTokenAsync({ projectId })
    : await Notifications.getExpoPushTokenAsync();
  const token = tokenResponse?.data;
  if (!token) return null;

  lastRegisteredPushToken = token;
  await AsyncStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token).catch(() => {});

  try {
    await registerPushTokenApi(token, Platform.OS);
  } catch (e) {
    console.warn('[push] token registration failed', e?.message || e);
  }

  return token;
}

export function getLastRegisteredPushToken() {
  return lastRegisteredPushToken;
}

export async function readCachedPushToken() {
  if (lastRegisteredPushToken) return lastRegisteredPushToken;
  try {
    const cached = await AsyncStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
    if (cached) lastRegisteredPushToken = cached;
    return cached;
  } catch {
    return null;
  }
}

export async function unregisterPushToken(token) {
  if (!token) return;
  try {
    await removePushTokenApi(token);
  } catch (_) {
    /* ignore */
  }
  if (lastRegisteredPushToken === token) {
    lastRegisteredPushToken = null;
  }
  await AsyncStorage.removeItem(PUSH_TOKEN_STORAGE_KEY).catch(() => {});
}

export function addNotificationResponseListener(handler) {
  return Notifications.addNotificationResponseReceivedListener(handler);
}

export function addNotificationReceivedListener(handler) {
  return Notifications.addNotificationReceivedListener(handler);
}
