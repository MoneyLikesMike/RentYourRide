import { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Svg, Circle, Path, Rect, G, Ellipse, Defs, RadialGradient, Stop } from 'react-native-svg';
import { fonts, palette, radius, size, useThemeColors } from '../constants/theme';
import IconButton from '../components/ui/IconButton';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../services/apiClient';
import { startListRideFlow } from '../utils/verificationGates';
import { formatLocationLabel } from '../utils/searchLocation';

function placeParts(location, provinceParam) {
  const label = formatLocationLabel(location, '');
  const parts = label.split(',').map((part) => part.trim()).filter(Boolean);
  const city = parts[0] || 'your city';
  const fromLabel = parts[1] && !/canada|united states|usa/i.test(parts[1]) ? parts[1] : '';
  const province = (typeof provinceParam === 'string' && provinceParam.trim()) || fromLabel;
  return { city, province };
}

function CityArt() {
  return (
    <Svg width={168} height={168} viewBox="0 0 160 160">
      <Defs>
        <RadialGradient id="cityGlow" cx="50%" cy="40%" r="62%">
          <Stop offset="0" stopColor={palette.white} />
          <Stop offset="0.72" stopColor={palette.mint} />
          <Stop offset="1" stopColor={palette.mint} />
        </RadialGradient>
      </Defs>
      <Circle cx="80" cy="80" r="70" fill="url(#cityGlow)" />
      <Circle cx="80" cy="80" r="70" fill="none" stroke={palette.teal} strokeOpacity={0.1} />
      <Path d="M22 44l4 1.2-1.2 4-1.2-4-4-1.2 4-1.2 1.2-4z" fill={palette.yellow} />
      <Path d="M136 36l3 1-1 3-1-3-3-1 3-1 1-3z" fill={palette.teal} />
      <Path d="M140 94l2.4.8-.8 2.4-.8-2.4-2.4-.8 2.4-.8.8-2.4z" fill={palette.yellow} />
      <Path d="M28 116l2.2.7-.7 2.2-.7-2.2-2.2-.7 2.2-.7.7-2.2z" fill={palette.teal} />
      <Ellipse cx="80" cy="128" rx="30" ry="4.5" fill={palette.nightRoad} opacity={0.1} />
      <G>
        <Rect x="38" y="50" width="84" height="68" rx="16" fill={palette.white} stroke="#C9EAE8" strokeWidth={1.5} />
        <Rect x="92" y="58" width="20" height="14" rx="4" fill={palette.mint} />
        <Rect x="46" y="60" width="12" height="18" rx="4" fill={palette.mint} />
        <Rect x="98" y="98" width="16" height="12" rx="4" fill={palette.mint} />
        <Rect x="46" y="104" width="12" height="8" rx="3" fill={palette.mint} />
        <Path d="M39 96 C58 90 70 102 90 92 S112 80 121 84" stroke="#BFE5E2" strokeWidth={7} fill="none" strokeLinecap="round" />
        <Path d="M66 51 C64 70 76 84 70 117" stroke="#BFE5E2" strokeWidth={5} fill="none" />
        <Ellipse cx="80" cy="92" rx="26" ry="9" fill="none" stroke={palette.teal} strokeWidth={2} />
        <Path d="M80 92 c-11 -13 -16 -21 -16 -29 a16 16 0 0 1 32 0 c0 8 -5 16 -16 29 Z" fill={palette.teal} />
        <Circle cx="80" cy="63" r="6.5" fill={palette.white} />
        <Path d="M77.5 60.5 a3 3 0 1 1 4 2.8 c-1 .4 -1.5 1 -1.5 2" stroke={palette.teal} strokeWidth={2.2} fill="none" strokeLinecap="round" />
        <Circle cx="80" cy="68.5" r="1.3" fill={palette.teal} />
      </G>
    </Svg>
  );
}

export default function EmptyVehicleSearchScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { user } = useAuth();
  const { city, province } = placeParts(route?.params?.location, route?.params?.province);
  const accountEmail = typeof user?.email === 'string' ? user.email.trim() : '';
  const [email, setEmail] = useState(accountEmail);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);

  const mailto = () => {
    Linking.openURL(
      `mailto:support@rentyourride.ca?subject=${encodeURIComponent(`We need Rent Your Ride in ${city}`)}`,
    );
  };

  const send = async () => {
    const address = (accountEmail || email).trim();
    if (!address || sending) return;
    setSending(true);
    try {
      await apiFetch('/v1/city-requests', {
        method: 'POST',
        auth: !!user,
        json: { city, province, email: address },
      });
      setSent(true);
    } catch (_) {
      mailto();
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: Math.max(insets.top, 54), paddingBottom: insets.bottom + 80 }]}>
      <View style={styles.topBar}>
        <IconButton icon="back" onPress={() => navigation.goBack()} accessibilityLabel="Back" />
      </View>
      <View style={styles.body}>
        <CityArt />
        <Text style={[styles.title, { color: colors.text }]}>{`Not in ${city} yet`}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          We need hosts here first. Ask us to come, or be the first to list a ride.
        </Text>
        <View style={[styles.card, { backgroundColor: colors.fill }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{`Want us in ${city}?`}</Text>
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
            Tell us and we’ll email you the moment rides arrive.
          </Text>
          {sent ? (
            <View style={[styles.thanks, { backgroundColor: colors.surface }]}>
              <View style={styles.check}>
                <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
                  <Path d="M5 12.5l4.5 4.5L19 7.5" stroke={palette.white} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              </View>
              <View style={styles.thanksCopy}>
                <Text style={[styles.thanksTitle, { color: colors.text }]}>Thanks, we got it</Text>
                <Text style={[styles.thanksBody, { color: colors.textSecondary }]}>
                  {`We’ll email you when Rent Your Ride comes to ${city}.`}
                </Text>
              </View>
            </View>
          ) : (
            <>
              {accountEmail ? null : (
                <View style={[styles.field, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
                  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                    <Rect x="3" y="5" width="18" height="14" rx="3" stroke={colors.textTertiary} strokeWidth={2} />
                    <Path d="M4 7l8 6 8-6" stroke={colors.textTertiary} strokeWidth={2} strokeLinecap="round" />
                  </Svg>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="you@email.com"
                    placeholderTextColor={colors.textTertiary}
                    style={[styles.input, { color: colors.text }]}
                    accessibilityLabel="Email"
                  />
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={send}
                disabled={sending || !(accountEmail || email.trim())}
                style={[styles.primary, sending || !(accountEmail || email.trim()) ? styles.primaryOff : null]}
              >
                {sending ? (
                  <ActivityIndicator color={palette.white} />
                ) : (
                  <Text style={styles.primaryLabel}>{`Bring Rent Your Ride to ${city}`}</Text>
                )}
              </Pressable>
            </>
          )}
        </View>
      </View>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 24) }]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => startListRideFlow(navigation)}
          style={[styles.secondary, { backgroundColor: colors.fill }]}
        >
          <Text style={[styles.secondaryLabel, { color: colors.text }]}>List my ride here</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('WhereToScreen')}>
          <Text style={styles.link}>Search another city</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  body: { paddingHorizontal: 24, alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32, textAlign: 'center', marginTop: 8 },
  subtitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23, textAlign: 'center' },
  card: { alignSelf: 'stretch', borderRadius: 22, padding: 18, gap: 12, marginTop: 10 },
  cardTitle: { fontFamily: fonts.heavy, fontSize: 17 },
  cardBody: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  field: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, paddingVertical: 0 },
  primary: {
    height: size.buttonHeight,
    borderRadius: radius.button,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryOff: { opacity: 0.4 },
  primaryLabel: { fontFamily: fonts.heavy, fontSize: 16, color: palette.white, textAlign: 'center' },
  thanks: { borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  check: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thanksCopy: { flex: 1, gap: 2 },
  thanksTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  thanksBody: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  footer: { marginTop: 'auto', paddingHorizontal: 20, paddingTop: 16, gap: 12 },
  secondary: {
    height: size.buttonHeight,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: { fontFamily: fonts.heavy, fontSize: 17 },
  link: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal, textAlign: 'center' },
});
