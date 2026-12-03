import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Share,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useUserProfile } from '../context/UserProfileContext';
import { getReferralsSummary } from '../services/referralsApi';
import { referralInviteUrl } from '../constants/publicWeb';

const STEPS = [
  { title: 'Share your link', detail: 'Text it, email it, post it.' },
  { title: 'Your friend signs up', detail: 'They get $25 off their first trip.' },
  { title: 'You get $25', detail: 'When their first trip ends.' },
];

function ReferralHero() {
  const colors = useThemeColors();
  return (
    <View style={styles.heroWrap}>
      <View style={[styles.heroRing, { backgroundColor: colors.fill }]}>
        <View style={[styles.heroGift, { backgroundColor: palette.teal }]}>
          <Ionicons name="gift" size={32} color={palette.white} />
        </View>
        <View style={[styles.heroAvatar, styles.heroAvatarLeft, { backgroundColor: palette.yellow }]}>
          <Text style={styles.heroAvatarText}>M</Text>
        </View>
        <View style={[styles.heroAvatar, styles.heroAvatarRight, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.heroAvatarText, { color: colors.text }]}>P</Text>
        </View>
      </View>
    </View>
  );
}

export default function ReferralsCreditsScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady } = useAuth();
  const { firstName } = useUserProfile();
  const [summary, setSummary] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      if (!isAuthenticated || !isReady) {
        setSummary(null);
        return undefined;
      }
      (async () => {
        try {
          const row = await getReferralsSummary();
          if (!cancelled) setSummary(row);
        } catch {
          if (!cancelled) setSummary(null);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [isAuthenticated, isReady]),
  );

  const code = summary?.referralCode?.trim() || '';
  const link = useMemo(() => referralInviteUrl(code), [code]);
  const displayName = (firstName || 'You').trim();

  const shareMessage = useMemo(
    () =>
      `${displayName} gave you $25 off your first trip\nRent cars from people in Winnipeg.\n${link}`,
    [displayName, link],
  );

  const stats = summary?.stats || {};
  const earned = Number(stats.earnedDollars ?? 0);
  const joined = Number(stats.invitedCount ?? summary?.invites?.length ?? 0);
  const pending = Number(stats.pendingCount ?? 0);

  const onCopy = useCallback(async () => {
    if (!link) return;
    await Clipboard.setStringAsync(link);
    Alert.alert('Copied', 'Invite link copied.');
  }, [link]);

  const onShare = useCallback(async () => {
    if (!link) return;
    try {
      await Share.share({ message: shareMessage, url: link });
    } catch {
      // user dismissed
    }
  }, [link, shareMessage]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 100 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <ReferralHero />
        <Text style={[type.screenTitleCompact, styles.title, { color: colors.text }]}>
          Give $25, get $25
        </Text>
        <Text style={[type.subtitle, styles.subtitle, { color: colors.textSecondary }]}>
          Invite a friend to Rent Your Ride. They save on their first trip, and you get credit when they
          take it.
        </Text>

        <View style={[styles.linkCard, { borderColor: palette.teal, backgroundColor: colors.tinted }]}>
          <Text style={[type.fieldLabel, { color: colors.textSecondary }]}>Your link</Text>
          <Text style={[styles.linkText, { color: colors.text }]} numberOfLines={1}>
            {link.replace('https://', '')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onCopy}
            style={[styles.copyBtn, { backgroundColor: colors.surface, borderColor: colors.separator }]}
          >
            <Ionicons name="copy-outline" size={18} color={colors.text} />
            <Text style={[type.linkSmall, { color: colors.text }]}>Copy</Text>
          </Pressable>
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          {STEPS.map((step, i) => (
            <View key={step.title} style={styles.stepRow}>
              <View style={[styles.stepNum, { backgroundColor: palette.teal }]}>
                <Text style={styles.stepNumText}>{i + 1}</Text>
              </View>
              <View style={styles.stepBody}>
                <Text style={[type.buttonSmall, { color: colors.text }]}>{step.title}</Text>
                <Text style={[type.helper, { color: colors.textSecondary }]}>{step.detail}</Text>
              </View>
            </View>
          ))}
        </View>

        {summary ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('YourInvitesScreen', { summary })}
            style={[styles.card, shadow.card, styles.statsCard, { backgroundColor: colors.surface }]}
          >
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.text }]}>${earned.toFixed(0)}</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>Earned</Text>
            </View>
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.text }]}>{joined}</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>Friends joined</Text>
            </View>
            <View style={styles.statCol}>
              <Text style={[styles.statValue, { color: colors.text }]}>{pending}</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>On the way</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
          </Pressable>
        ) : null}

        <Text style={[type.helper, styles.footnote, { color: colors.textSecondary }]}>
          Credit works on trips in the app and can&apos;t be cashed out. One welcome credit per new
          account.
        </Text>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.bottomInset) }]}>
        <Button
          label="Share invite"
          icon={<Ionicons name="share-outline" size={20} color={palette.white} />}
          onPress={onShare}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: {
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
    gap: spacing.sectionGap,
  },
  heroWrap: { alignItems: 'center', marginTop: 4 },
  heroRing: {
    width: 168,
    height: 168,
    borderRadius: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroGift: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatar: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarLeft: { left: 24, top: 52 },
  heroAvatarRight: { right: 24, top: 52 },
  heroAvatarText: {
    fontFamily: fonts.heavy,
    fontSize: 14,
    color: palette.nightRoad,
  },
  title: { textAlign: 'center' },
  subtitle: { textAlign: 'center', marginTop: -8 },
  linkCard: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: radius.card,
    padding: 16,
    gap: 8,
  },
  linkText: {
    fontFamily: fonts.heavy,
    fontSize: 15,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.button,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  card: {
    borderRadius: radius.card,
    padding: 18,
    gap: 14,
  },
  stepRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    fontFamily: fonts.heavy,
    fontSize: 14,
    color: palette.white,
  },
  stepBody: { flex: 1, gap: 2 },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statCol: { flex: 1, alignItems: 'center' },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 22,
    lineHeight: 26,
  },
  footnote: { textAlign: 'center', marginTop: -4 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
    backgroundColor: 'transparent',
  },
});