import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import LicenceUnderReviewArt from '../components/illustrations/LicenceUnderReviewArt';
import Button from '../components/ui/Button';
import IconButton from '../components/ui/IconButton';
import { useReduceMotion } from '../components/ui/useRiseIn';
import { fonts, palette, shadow, useThemeColors } from '../constants/theme';
import { beginLicenceCheck } from '../services/diditLicenseFlow';
import { openCrispChat } from '../services/crispChat';
import { getMe } from '../services/usersApi';
import { getDevVerificationMode } from '../utils/devVerification';

function submittedWhen(iso) {
  if (!iso) return 'Submitted';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Submitted';
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const daysAgo = Math.round((today.getTime() - day.getTime()) / (24 * 60 * 60 * 1000));
  if (daysAgo === 0) return `Today at ${time}`;
  if (daysAgo === 1) return `Yesterday at ${time}`;
  const when = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `${when} at ${time}`;
}

function needsNewPhotos(status) {
  return status === 'declined' || status === 'expired';
}

export default function LicenseVerificationPendingScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const night = colors.background !== palette.white;
  const [me, setMe] = useState(null);
  const retakeStarted = useRef(false);
  const pulse = useSharedValue(1);

  const refresh = useCallback(async () => {
    try {
      const next = await getMe();
      setMe(next);
      return next;
    } catch (_) {
      return null;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      let timer;
      const tick = async () => {
        const next = await refresh();
        if (!next || next.licenseVerified) return;
        const status = (next.licenseVerificationStatus || '').trim();
        const preview = typeof __DEV__ !== 'undefined' && __DEV__ && getDevVerificationMode() === 'pending';
        if (!preview && needsNewPhotos(status) && !retakeStarted.current) {
          retakeStarted.current = true;
          beginLicenceCheck(navigation).catch((error) => {
            retakeStarted.current = false;
            Alert.alert('Could not start verification', error?.message || 'Please try again later.');
          });
        }
      };
      tick();
      timer = setInterval(tick, 4000);
      return () => clearInterval(timer);
    }, [navigation, refresh]),
  );

  const approved = !!me?.licenseVerified;

  useEffect(() => {
    if (reduce || approved) {
      pulse.value = 1;
      return undefined;
    }
    pulse.value = withRepeat(withTiming(1.35, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    return undefined;
  }, [approved, pulse, reduce]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
    opacity: 1.4 - pulse.value,
  }));

  const goBack = () => {
    if (navigation.canGoBack?.()) navigation.goBack();
    else navigation.popToTop?.();
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Svg style={styles.wash} pointerEvents="none">
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={night ? '#1F3A3D' : colors.fill} />
            <Stop offset="1" stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="340" fill="url(#wash)" />
      </Svg>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16 }}>
        <IconButton icon="close" onPress={goBack} accessibilityLabel="Close" />
      </View>
      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        <LicenceUnderReviewArt approved={approved} />
        <Text style={[styles.title, { color: colors.text }]}>{approved ? "You're verified" : 'Checking your licence'}</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {approved
            ? 'You can book any ride in one tap.'
            : "We'll send you a notification and an email as soon as it's done."}
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surface }, shadow.card]}>
          <Step
            state="done"
            title="Licence submitted"
            detail={submittedWhen(me?.updatedAt)}
            colors={colors}
          />
          <View style={[styles.connector, { backgroundColor: palette.teal }]} />
          <Step
            state={approved ? 'done' : 'current'}
            title="Under review"
            detail={approved ? 'Approved' : 'Usually a few minutes. Sometimes up to a day.'}
            colors={colors}
            ringStyle={ringStyle}
          />
          <View style={[styles.connector, { backgroundColor: approved ? palette.teal : colors.separator }]} />
          <Step
            state={approved ? 'current' : 'waiting'}
            title="Ready to book"
            detail="Book any ride in one tap."
            colors={colors}
            ringStyle={approved ? ringStyle : null}
          />
        </View>
        <View style={[styles.tip, { backgroundColor: colors.fill }]}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Rect x="4" y="5" width="16" height="15" rx="3" stroke={palette.deepTeal} strokeWidth={2} />
            <Path d="M4 10h16M9 3v4M15 3v4" stroke={palette.deepTeal} strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <View style={styles.tipText}>
            <Text style={[styles.tipTitle, { color: colors.text }]}>You can still request rides</Text>
            <Text style={[styles.tipBody, { color: colors.textSecondary }]}>
              We'll save your request and send it to the host the moment you're approved.
            </Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.actions, { paddingBottom: Math.max(16, insets.bottom) }]}>
        <Button label={approved ? 'Continue' : 'Keep browsing'} onPress={goBack} />
        {approved ? null : (
          <Text style={[styles.support, { color: colors.textSecondary }]}>
            Taking longer than a day?{' '}
            <Text
              style={[styles.supportLink, { color: colors.link }]}
              onPress={() => openCrispChat({ topic: 'licence' })}
            >
              Contact support
            </Text>
          </Text>
        )}
      </View>
    </View>
  );
}

function Step({ state, title, detail, colors, ringStyle }) {
  const done = state === 'done';
  const current = state === 'current';
  const titleColor = state === 'waiting' ? colors.textSecondary : colors.text;
  return (
    <View style={styles.step}>
      <View style={styles.dotWrap}>
        {current && ringStyle ? <Animated.View style={[styles.ring, ringStyle]} /> : null}
        <View
          style={[
            styles.dot,
            done
              ? { backgroundColor: palette.teal, borderColor: palette.teal }
              : current
                ? { backgroundColor: colors.surface, borderColor: palette.teal }
                : { backgroundColor: colors.surface, borderColor: colors.separator },
          ]}
        >
          {done ? <Text style={styles.check}>✓</Text> : current ? <View style={styles.core} /> : null}
        </View>
      </View>
      <View style={styles.stepText}>
        <Text style={[styles.stepTitle, { color: titleColor }]}>{title}</Text>
        <Text style={[styles.stepDetail, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wash: { position: 'absolute', left: 0, right: 0, top: 0, height: 340 },
  body: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
    marginTop: 8,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  card: {
    borderRadius: 22,
    padding: 18,
    gap: 4,
  },
  step: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  stepText: { flex: 1, gap: 2, paddingTop: 2 },
  stepTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  stepDetail: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  dotWrap: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: palette.teal,
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  core: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.teal },
  check: { color: palette.white, fontSize: 14, fontFamily: fonts.heavy },
  connector: { width: 2, height: 16, marginLeft: 13 },
  tip: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 18,
  },
  tipText: { flex: 1, gap: 2 },
  tipTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  tipBody: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  actions: { paddingHorizontal: 20, gap: 10 },
  support: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 14 },
  supportLink: { fontFamily: fonts.heavy, fontSize: 15 },
});
