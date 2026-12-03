import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Share } from 'react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { getReferralsSummary } from '../services/referralsApi';
import { referralInviteUrl } from '../constants/publicWeb';
import { useUserProfile } from '../context/UserProfileContext';

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function initialFor(name) {
  const ch = String(name || '?').trim().charAt(0);
  return ch.toUpperCase() || '?';
}

function StatusBadge({ status, earned }) {
  const colors = useThemeColors();
  const earnedStyle = { backgroundColor: colors.tinted, color: palette.deepTeal };
  const pendingStyle = { backgroundColor: colors.warningTint, color: palette.nightRoad };
  const invitedStyle = { backgroundColor: colors.surface2, color: colors.textSecondary };
  const style =
    status === 'earned' ? earnedStyle : status === 'pending' ? pendingStyle : invitedStyle;
  const label =
    status === 'earned'
      ? `✓ You got $${earned || 25}`
      : status === 'pending'
        ? `⏱ $${earned || 25} coming`
        : 'Invited';
  return (
    <View style={[styles.badge, { backgroundColor: style.backgroundColor }]}>
      <Text style={[type.linkSmall, { color: style.color }]}>{label}</Text>
    </View>
  );
}

export default function YourInvitesScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const { firstName } = useUserProfile();
  const [summary, setSummary] = useState(route.params?.summary || null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const row = await getReferralsSummary();
          if (!cancelled && row) setSummary(row);
        } catch {
          // keep prior
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const stats = summary?.stats || {};
  const invites = summary?.invites || [];
  const code = summary?.referralCode || '';
  const link = referralInviteUrl(code);

  const onRemind = async () => {
    const name = (firstName || 'A friend').trim();
    try {
      await Share.share({
        message: `${name} gave you $25 off your first trip\nRent cars from people in Winnipeg.\n${link}`,
        url: link,
      });
    } catch {
      // dismissed
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Your invites" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.summary, { backgroundColor: colors.dark }]}>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryVal, { color: colors.onDark }]}>
              ${Number(stats.earnedDollars || 0).toFixed(0)}
            </Text>
            <Text style={[type.helper, { color: colors.heroTextSecondary }]}>Earned</Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryVal, { color: colors.onDark }]}>
              ${Number((stats.pendingCount || 0) * 25).toFixed(0)}
            </Text>
            <Text style={[type.helper, { color: colors.heroTextSecondary }]}>Coming</Text>
          </View>
          <View style={styles.summaryCol}>
            <Text style={[styles.summaryVal, { color: colors.onDark }]}>
              {stats.invitedCount ?? invites.length}
            </Text>
            <Text style={[type.helper, { color: colors.heroTextSecondary }]}>Joined</Text>
          </View>
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Text style={[type.screenTitleCompact, styles.friendsTitle, { color: colors.text }]}>
            Friends
          </Text>
          {invites.length === 0 ? (
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Friends you invite will show up here.
            </Text>
          ) : (
            invites.map((row, index) => (
              <View
                key={row.userId || row.name || index}
                style={[styles.friendRow, index > 0 && { borderTopColor: colors.separator, borderTopWidth: 1 }]}
              >
                <View style={[styles.avatar, { backgroundColor: colors.tinted }]}>
                  <Text style={[type.buttonSmall, { color: colors.text }]}>{initialFor(row.name)}</Text>
                </View>
                <View style={styles.friendBody}>
                  <Text style={[type.buttonSmall, { color: colors.text }]}>{row.name}</Text>
                  <Text style={[type.helper, { color: colors.textSecondary }]}>
                    {row.status === 'earned'
                      ? `Took their first trip · ${formatDate(row.appliedAt)}`
                      : row.status === 'pending'
                        ? `Signed up · first trip soon`
                        : `Hasn't joined yet · sent ${formatDate(row.appliedAt)}`}
                  </Text>
                  {row.status === 'invited' ? (
                    <Button label="Remind" variant="outline" onPress={onRemind} style={styles.remindBtn} />
                  ) : null}
                </View>
                <StatusBadge status={row.status} />
              </View>
            ))
          )}
        </View>

        <View style={[styles.info, { backgroundColor: colors.tinted }]}>
          <Ionicons name="information-circle-outline" size={20} color={palette.teal} />
          <Text style={[type.helper, styles.infoText, { color: colors.textMuted }]}>
            You get $25 when a friend&apos;s first trip ends. If they cancel before the trip,
            there&apos;s no credit yet, but their welcome credit stays for their next try.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8, gap: spacing.sectionGap },
  summary: {
    borderRadius: radius.card,
    flexDirection: 'row',
    paddingVertical: 20,
    paddingHorizontal: 12,
  },
  summaryCol: { flex: 1, alignItems: 'center', gap: 4 },
  summaryVal: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 30,
  },
  card: { borderRadius: radius.card, padding: 18, gap: 12 },
  friendsTitle: { fontSize: 22, marginBottom: 4 },
  friendRow: { flexDirection: 'row', gap: 12, paddingVertical: 14, alignItems: 'flex-start' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  friendBody: { flex: 1, gap: 4 },
  remindBtn: { marginTop: 6, alignSelf: 'flex-start' },
  badge: {
    borderRadius: radius.button,
    paddingHorizontal: 10,
    paddingVertical: 6,
    maxWidth: 110,
  },
  info: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: radius.card,
    padding: 14,
    alignItems: 'flex-start',
  },
  infoText: { flex: 1 },
});