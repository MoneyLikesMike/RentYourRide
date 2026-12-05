import { Linking, NativeModules, Platform } from 'react-native';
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

async function storePushToken() {
  if (!isPhysicalDevice()) return null;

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

/** Register only when iOS already allowed notifications. Never shows the system prompt. */
export async function registerForPushNotificationsAsync() {
  configurePushNotifications();
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return null;
  return storePushToken();
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('push token timed out')), ms);
    Promise.resolve(promise).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** Fire-and-forget token register. Simulator / network failures must never block UI. */
export function registerPushTokenInBackground() {
  withTimeout(storePushToken(), 8000).catch((e) => {
    console.warn('[push] background token register failed', e?.message || e);
  });
}

/**
 * Called only from the in-app pre-prompt. Asks iOS once, or opens Settings when already denied.
 * Returns as soon as the permission result is known — token registration runs in the background.
 */
export async function turnOnNotifications() {
  configurePushNotifications();
  const existing = await Notifications.getPermissionsAsync();
  if (existing.status === 'denied') {
    await Linking.openSettings();
    return 'settings';
  }
  let status = existing.status;
  if (status !== 'granted') {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== 'granted') return 'denied';
  registerPushTokenInBackground();
  return 'granted';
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
