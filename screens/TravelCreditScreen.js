import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Switch } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { getReferralsSummary } from '../services/referralsApi';
const CREDIT_REASON = {
  REFERRAL_SIGNUP: 'referral_signup',
  REFERRAL_FRIEND_TRIP: 'referral_friend_trip_completed',
  CHECKOUT_APPLIED: 'checkout_applied',
  CHECKOUT_REFUND: 'checkout_refund',
};
import {
  getUseTravelCreditAtCheckout,
  setUseTravelCreditAtCheckout,
} from '../constants/travelCreditPrefs';

function ledgerLine(row, friendNames) {
  const amount = Number(row.amount || 0);
  const sign = amount >= 0 ? '+' : '-';
  const abs = Math.abs(amount).toFixed(2);
  const date = row.createdAt ? new Date(row.createdAt) : null;
  const dateLabel =
    date && !Number.isNaN(date.getTime())
      ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
      : '';
  let title = 'Travel credit';
  let meta = dateLabel;
  if (row.reason === CREDIT_REASON.REFERRAL_FRIEND_TRIP) {
    const name = friendNames[row.friendUserId] || 'Friend';
    title = `${name}'s first trip`;
    meta = `${dateLabel} · invite`.trim();
  } else if (row.reason === CREDIT_REASON.CHECKOUT_APPLIED) {
    title = 'Used on a trip';
    meta = `${dateLabel} · used`.trim();
  } else if (row.reason === CREDIT_REASON.REFERRAL_SIGNUP) {
    title = 'Welcome credit';
    meta = `${dateLabel} · invite`.trim();
  } else if (row.reason === CREDIT_REASON.CHECKOUT_REFUND) {
    title = 'Credit returned';
    meta = `${dateLabel} · refund`.trim();
  }
  return { title, meta, amountLabel: `${sign}$${abs}` };
}

export default function TravelCreditScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState(null);
  const [useCredit, setUseCredit] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const [row, pref] = await Promise.all([
            getReferralsSummary(),
            getUseTravelCreditAtCheckout(),
          ]);
          if (!cancelled) {
            setSummary(row);
            setUseCredit(pref);
          }
        } catch {
          if (!cancelled) setSummary(null);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const balance = Number(summary?.creditsBalance || 0);
  const friendNames = useMemo(() => {
    const map = {};
    (summary?.invites || []).forEach((inv) => {
      if (inv.userId) map[inv.userId] = inv.name;
    });
    return map;
  }, [summary?.invites]);

  const onToggle = async (next) => {
    setUseCredit(next);
    await setUseTravelCreditAtCheckout(next);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Travel credit" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.balanceCard, { backgroundColor: palette.teal }]}>
          <Text style={[type.helper, { color: palette.white, opacity: 0.9 }]}>Available</Text>
          <Text style={styles.balanceAmount}>${balance.toFixed(2)}</Text>
          <Text style={[type.helper, { color: palette.white, opacity: 0.9 }]}>
            Comes off your next trip automatically
          </Text>
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Use credit at checkout</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>Turn off to save it for later</Text>
            </View>
            <Switch
              accessibilityLabel="Use credit at checkout"
              value={useCredit}
              onValueChange={onToggle}
              trackColor={{ true: palette.teal, false: colors.separator }}
            />
          </View>
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Text style={[type.screenTitleCompact, styles.historyTitle, { color: colors.text }]}>
            History
          </Text>
          {(summary?.ledger || []).length === 0 ? (
            <Text style={[type.body, { color: colors.textSecondary }]}>
              Credit you earn from invites will show up here.
            </Text>
          ) : (
            summary.ledger.map((row) => {
              const line = ledgerLine(row, friendNames);
              return (
                <View key={row.id} style={[styles.ledgerRow, { borderTopColor: colors.separator }]}>
                  <View style={styles.ledgerText}>
                    <Text style={[type.buttonSmall, { color: colors.text }]}>{line.title}</Text>
                    <Text style={[type.helper, { color: colors.textSecondary }]}>{line.meta}</Text>
                  </View>
                  <Text style={[type.buttonSmall, { color: colors.text }]}>{line.amountLabel}</Text>
                </View>
              );
            })
          )}
        </View>

        <View style={[styles.info, { backgroundColor: colors.tinted }]}>
          <Ionicons name="information-circle-outline" size={20} color={palette.teal} />
          <Text style={[type.helper, { color: colors.textMuted, flex: 1 }]}>
            Credit pays for the trip price, not deposits or after-trip charges. It doesn&apos;t expire
            while your account is open. Credit can&apos;t be cashed out.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('ReferralsCreditsScreen')}
          style={[styles.card, shadow.card, styles.inviteRow, { backgroundColor: colors.surface }]}
        >
          <View style={[styles.inviteIcon, { backgroundColor: colors.tinted }]}>
            <Ionicons name="gift-outline" size={22} color={palette.teal} />
          </View>
          <View style={styles.inviteText}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>Invite friends</Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>Give $25, get $25</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8, gap: spacing.sectionGap },
  balanceCard: {
    borderRadius: radius.card,
    padding: 22,
    gap: 6,
  },
  balanceAmount: {
    fontFamily: fonts.display,
    fontSize: 36,
    lineHeight: 40,
    color: palette.white,
  },
  card: { borderRadius: radius.card, padding: 18, gap: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchText: { flex: 1, gap: 2 },
  historyTitle: { fontSize: 22 },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  ledgerText: { flex: 1, gap: 2 },
  info: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: radius.card,
    padding: 14,
    alignItems: 'flex-start',
  },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inviteIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteText: { flex: 1, gap: 2 },
});