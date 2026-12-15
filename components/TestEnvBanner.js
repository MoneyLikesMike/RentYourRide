import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { fonts, palette } from '../constants/theme';
import { getApiBaseUrl } from '../constants/api';
import { isApplePayConfigured } from '../constants/stripe';

/** Visible on bedev / Apple Pay test builds so they are never mistaken for production. */
export function shouldShowTestEnvBanner() {
  // Screenshots only: EXPO_PUBLIC_HIDE_QA_CHROME=true hides the bedev banner.
  if (/^(1|true|yes)$/i.test(String(process.env.EXPO_PUBLIC_HIDE_QA_CHROME || '').trim())) return false;
  const base = getApiBaseUrl().replace(/\/$/, '');
  if (base === 'https://bedev.rentyourride.ca') return true;
  const extra = Constants.expoConfig?.extra || {};
  if (extra.useDevApi) return true;
  return isApplePayConfigured() && /bedev/.test(base);
}

export default function TestEnvBanner() {
  const insets = useSafeAreaInsets();
  if (!shouldShowTestEnvBanner()) return null;
  const apple = isApplePayConfigured() ? ' · Apple Pay' : '';
  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, { marginTop: insets.top ? 0 : 0 }]}
      accessibilityRole="text"
      accessibilityLabel="TEST bedev"
    >
      <Text style={styles.label}>{`TEST · bedev${apple}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: palette.yellow,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    paddingHorizontal: 10,
    zIndex: 100,
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 11,
    letterSpacing: 0.4,
    color: palette.nightRoad,
  },
});
