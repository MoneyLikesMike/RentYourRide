import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ACCESS_KEY = 'ryr_access_token';
const REFRESH_KEY = 'ryr_refresh_token';

async function read(key) {
  try {
    const secure = await SecureStore.getItemAsync(key);
    if (secure != null) return secure;
  } catch {
    /* simulator keychain / missing entitlement */
  }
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
  } catch {
    /* fall through */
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
