import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = '@ryr_use_travel_credit_checkout';

export async function getUseTravelCreditAtCheckout() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw === null) return true;
    return raw === '1';
  } catch {
    return true;
  }
}

export async function setUseTravelCreditAtCheckout(on) {
  try {
    await AsyncStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // ignore
  }
}