import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';

const ACCESS_KEY = 'ryr_access_token';
const REFRESH_KEY = 'ryr_refresh_token';

/** Simulator only — never treat a real device as eligible for the AsyncStorage token fallback. */
function allowAsyncStorageFallback() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return false;
  const expoDevice = NativeModules.ExpoDevice;
  if (expoDevice && typeof expoDevice.isDevice === 'boolean') {
    return !expoDevice.isDevice;
  }
  // No ExpoDevice module (common on some sim builds) → treat as simulator in __DEV__.
  return true;
}

async function read(key) {
  try {
    const secure = await SecureStore.getItemAsync(key);
    if (secure != null) return secure;
  } catch (err) {
    if (!allowAsyncStorageFallback()) throw err;
  }
  if (!allowAsyncStorageFallback()) return null;
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function write(key, value) {
  try {
    await SecureStore.setItemAsync(key, value);
    return;
  } catch (err) {
    if (!allowAsyncStorageFallback()) throw err;
  }
  await AsyncStorage.setItem(key, value);
}

async function remove(key) {
  await SecureStore.deleteItemAsync(key).catch(() => {});
  await AsyncStorage.removeItem(key).catch(() => {});
}

export async function getAccessToken() {
  return read(ACCESS_KEY);
}

export async function getRefreshToken() {
  return read(REFRESH_KEY);
}

export async function setTokenPair(accessToken, refreshToken) {
  await write(ACCESS_KEY, accessToken);
  await write(REFRESH_KEY, refreshToken);
}

export async function clearTokens() {
  await remove(ACCESS_KEY);
  await remove(REFRESH_KEY);
}
