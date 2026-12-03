import AsyncStorage from '@react-native-async-storage/async-storage';

export const PENDING_REFERRAL_CODE_KEY = '@ryr_pending_referral_code';

export async function storePendingReferralCode(code) {
  const trimmed = code?.trim();
  if (!trimmed) return;
  await AsyncStorage.setItem(PENDING_REFERRAL_CODE_KEY, trimmed.toUpperCase());
}

export async function consumePendingReferralCode() {
  const raw = await AsyncStorage.getItem(PENDING_REFERRAL_CODE_KEY);
  if (!raw?.trim()) return null;
  await AsyncStorage.removeItem(PENDING_REFERRAL_CODE_KEY).catch(() => {});
  return raw.trim();
}