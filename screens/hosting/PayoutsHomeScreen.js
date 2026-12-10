import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { WentWrongScreen, OfflineScreen, loadFailureKind } from '../../components/states/ProblemScreens';
import { useNetwork } from '../../context/NetworkContext';
import { HostingScroll } from '../../components/ui/HostingScroll';
import IconButton from '../../components/ui/IconButton';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../../constants/theme';
import { payoutsSummary } from '../../services/payoutsApi';
import PayoutEmptyStateScreen from '../PayoutEmptyStateScreen';

function money(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '$0.00';
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dayLabel(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function pillFor(payout, requirementsDue) {
  if (payout?.status === 'balance') {
    return {
      label: requirementsDue
        ? 'Sent to your balance · held until you finish setup'
        : 'Sent to your balance',
      icon: 'wallet',
      tone: 'wait',
    };
  }
  if (payout?.status === 'paid') {
    return {
      label: `In your bank${payout?.arrivalDate ? ` · ${dayLabel(payout.arrivalDate)}` : ''}`,
      icon: 'checkmark',
      tone: 'ok',
    };
  }
  if (payout?.status === 'failed') return { label: 'Returned', icon: 'warning', tone: 'bad' };
  return { label: 'On the way', icon: 'time', tone: 'wait' };
}

export default function PayoutsHomeScreen({ navigation }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const { online, epoch, refresh } = useNetwork();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    payoutsSummary().then((body) => {
      if (cancelled) return;
      if (body) {
        setData(body);
        setLoadError(null);
      }
    }).catch((err) => {
      if (!cancelled) setLoadError(err);
    });
    return () => {
      cancelled = true;
    };
  }, [epoch]));

  if (!data) {
    const kind = loadFailureKind(loadError, online);
    if (kind === 'offline') return <OfflineScreen onRetry={refresh} />;
    if (kind === 'wrong') return <WentWrongScreen onRetry={refresh} />;
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader
          title="Payouts"
          onBack={() => navigation.goBack()}
        />
        <View style={styles.loading}>
          {loadError
            ? <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center' }]}>{loadError.message || 'Could not load payouts.'}</Text>
            : <ActivityIndicator color={palette.teal} />}
        </View>
      </View>
    );
  }

  const summary = data;
  const months = Array.isArray(summary.months) ? summary.months : [];
  const selected = months.find((month) => month.key === (selectedKey || months.find((m) => m.current)?.key)) || months[months.length - 1];
  const max = Math.max(1, ...months.map((month) => Number(month.amount) || 0));
  const payouts = Array.isArray(summary.payouts) ? summary.payouts : [];
  const failed = summary.failed && summary.failed.id ? summary.failed : null;
  const waitingTrips = Number(summary.pendingTrips);
  const fromTrips = Number.isFinite(waitingTrips)
    ? waitingTrips
    : months.reduce((n, month) => n + (Number(month.trips) || 0), 0);
  const setupRows = Array.isArray(summary.setupRows) ? summary.setupRows : [];
  const earnedNet = Number.isFinite(Number(summary.earnedNet))
    ? Number(summary.earnedNet)
    : months.reduce((sum, month) => sum + (Number(month.amount) || 0), 0);
  const paidOut = Number(summary.paidThisYear) || 0;
  const bookWaiting = Number.isFinite(Number(summary.waitingAmount))
    ? Number(summary.waitingAmount)
    : Math.max(0, Math.round((earnedNet - paidOut) * 100) / 100);
  const requirementsDue = typeof summary.requirementsDue === 'boolean'
    ? summary.requirementsDue
    : setupRows.some((row) => row.done === false);
  const stripeBalance = (Number(summary.pendingAmount) || 0) + (Number(summary.availableAmount) || 0);
  const waiting = requirementsDue;
  const hasPayoutHistory =
    (Array.isArray(summary.payouts) && summary.payouts.length > 0) ||
    [summary.paidThisYear, summary.earnedNet, summary.availableAmount, summary.pendingAmount, summary.waitingAmount]
      .some((value) => Number.isFinite(Number(value)) && Number(value) !== 0);
  // Empty only with no Connect account and no payout history/balance.
  if (summary.hasAccount === false && !hasPayoutHistory) {
    return <PayoutEmptyStateScreen navigation={navigation} />;
  }
  const heroAmount = failed ? failed.amount : waiting ? stripeBalance : (summary.availableAmount || summary.pendingAmount);
  const next = payouts.find((row) => row.status === 'pending' || row.status === 'in_transit');
  const doneCount = setupRows.filter((row) => row.done).length;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="Payouts"
        onBack={() => navigation.goBack()}
        right={(
          <IconButton
            icon="options-outline"
            accessibilityLabel="Payout settings"
            onPress={() => navigation.navigate('PayoutSettingsScreen')}
          />
        )}
      />
      <HostingScroll contentContainerStyle={styles.scroll}>
        {failed ? (
          <View style={[styles.banner, { backgroundColor: colors.errorTint }]}>
            <Ionicons name="warning" size={22} color={palette.error} />
            <View style={styles.bannerCopy}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>
                {`Your bank sent ${money(failed.amount)} back`}
              </Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                {failed.message}
                {failed.last4 ? ` The account ending ${failed.last4} needs replacing.` : ''}
                {failed.sendsOnSchedule
                  ? ' Your next scheduled payout will send this money.'
                  : ' Add a bank account that\'s open and we\'ll send it again right away.'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('HostPayoutBankScreen', { changeBank: true })}
              style={[styles.darkButton, { backgroundColor: palette.nightRoad }]}
            >
              <Ionicons name="business" size={16} color={palette.white} />
              <Text style={styles.darkLabel}>Update bank account</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={[styles.hero, { backgroundColor: palette.nightRoad }]}>
          <Text style={styles.heroKicker}>
            {failed ? '●  Waiting for you' : waiting ? '●  Held until you finish setup' : '●  On the way to your bank'}
          </Text>
          <Text style={styles.heroAmount}>{money(heroAmount)}</Text>
          <Text style={styles.heroNote}>
            {failed
              ? 'Returned. It stays safe here until your new account is added.'
              : waiting
                ? `${money(stripeBalance)} is in your Stripe balance and waits here until setup is done.`
                : summary.bank
                  ? `Arrives ${dayLabel(next?.arrivalDate) || 'soon'} · ${summary.bank.name} ending ${summary.bank.last4}`
                  : 'Add a bank account to get paid.'}
          </Text>
          <View style={styles.heroSplit}>
            <View>
              <Text style={styles.splitLabel}>{waiting ? 'From' : 'Next payout'}</Text>
              <Text style={styles.splitValue}>{waiting ? `${fromTrips} trip${fromTrips === 1 ? '' : 's'}` : money(summary.pendingAmount)}</Text>
            </View>
            <View>
              <Text style={styles.splitLabel}>{waiting ? 'After setup' : 'Paid out in ' + new Date().getFullYear()}</Text>
              <Text style={styles.splitValue}>{waiting ? 'Next day' : money(summary.paidThisYear)}</Text>
            </View>
          </View>
        </View>

        {!summary.payoutsEnabled && !failed ? (
          <View style={[styles.card, { backgroundColor: colors.warningTint }]}>
            <View style={styles.cardHead}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Finish payout setup</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>{`${doneCount} of ${setupRows.length || 3} done`}</Text>
            </View>
            {setupRows.map((row) => (
              <View key={row.key} style={styles.setupRow}>
                <Ionicons
                  name={row.done ? 'checkmark-circle' : 'alert-circle'}
                  size={20}
                  color={row.done ? palette.teal : palette.yellow}
                />
                <View style={styles.flex}>
                  <Text style={[type.buttonSmall, { color: colors.text }]}>{row.label}</Text>
                  <Text style={[type.helper, { color: colors.textSecondary }]}>{row.detail}</Text>
                </View>
              </View>
            ))}
            <Pressable
              accessibilityRole="button"
              onPress={() => navigation.navigate('HostPayoutMoreScreen')}
              style={[styles.darkButton, { backgroundColor: palette.nightRoad }]}
            >
              <Text style={styles.darkLabel}>Finish setup</Text>
            </Pressable>
          </View>
        ) : null}

        {months.length ? (
          <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
            <View style={styles.cardHead}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Earnings</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>After fees</Text>
            </View>
            <Text style={[type.helper, { color: colors.textSecondary }]}>
              {selected ? `${selected.label} · ${selected.trips} trip${selected.trips === 1 ? '' : 's'}` : ''}
            </Text>
            <Text style={[styles.monthAmount, { color: colors.text }]}>{money(selected?.amount)}</Text>
            <View style={styles.bars}>
              {months.map((month) => {
                const height = 12 + Math.round(((Number(month.amount) || 0) / max) * 72);
                const on = month.key === selected?.key;
                return (
                  <Pressable key={month.key} accessibilityRole="button" onPress={() => setSelectedKey(month.key)} style={styles.barCol}>
                    <View style={[styles.bar, { height, backgroundColor: on ? palette.teal : colors.tinted, opacity: month.current && !on ? 0.55 : 1 }]} />
                    <Text style={[type.helper, { color: colors.textSecondary }]}>{month.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[type.helper, { color: colors.textSecondary }]}>
              Each month counts the trips that ended in it. Tap a month to see it.
            </Text>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[type.buttonSmall, { color: colors.text, marginBottom: 8 }]}>Recent payouts</Text>
          {payouts.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="business-outline" size={28} color={colors.textTertiary} />
              <Text style={[type.buttonSmall, { color: colors.text }]}>Your first payout is next</Text>
              <Text style={[type.helper, { color: colors.textSecondary, textAlign: 'center' }]}>
                It's sent as soon as setup is done, usually the same day.
              </Text>
            </View>
          ) : payouts.slice(0, 6).map((payout) => {
            const pill = pillFor(payout, requirementsDue);
            return (
              <Pressable
                key={payout.id}
                accessibilityRole="button"
                onPress={() => {
                  if (String(payout.id).startsWith('week-')) return;
                  navigation.navigate('PayoutDetailScreen', { payoutId: payout.id });
                }}
                style={styles.payoutRow}
              >
                <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
                  <Ionicons name="business-outline" size={18} color={palette.teal} />
                </View>
                <View style={styles.flex}>
                  <Text numberOfLines={1} style={[type.buttonSmall, { color: colors.text }]}>{dayLabel(payout.date)}</Text>
                  <Text numberOfLines={1} style={[type.helper, { color: colors.textSecondary }]}>
                    {payout.label || (payout.bankLast4 ? `Ending ${payout.bankLast4}` : 'Payout')}
                  </Text>
                </View>
                <View style={styles.payoutEnd}>
                  <Text style={[type.buttonSmall, { color: colors.text }]}>{money(payout.amount)}</Text>
                  <Text style={[type.helper, styles.payoutStatus, { color: pill.tone === 'bad' ? palette.error : colors.textSecondary }]}>
                    {pill.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {!waiting ? (
          <View style={[styles.note, { backgroundColor: colors.tinted }]}>
            <Ionicons name="information-circle-outline" size={18} color={palette.teal} />
            <Text style={[type.helper, { color: colors.textSecondary, flex: 1 }]}>
              We send your earnings when each trip ends. Trips longer than a week are paid weekly. Your bank usually shows it 2 business days later.
            </Text>
          </View>
        ) : null}
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.screen },
  scroll: { paddingHorizontal: spacing.screen, paddingBottom: 40, gap: 16 },
  hero: { borderRadius: radius.card, padding: 18, gap: 6 },
  heroKicker: { color: palette.yellow, fontFamily: fonts.bold, fontSize: 13 },
  heroAmount: { color: palette.white, fontFamily: fonts.display, fontSize: 40, lineHeight: 46 },
  heroNote: { color: 'rgba(255,255,255,0.82)', fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  heroSplit: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.2)' },
  splitLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: fonts.semibold, fontSize: 12 },
  splitValue: { color: palette.white, fontFamily: fonts.heavy, fontSize: 16, marginTop: 2 },
  card: { borderRadius: radius.card, padding: 16, gap: 8 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  monthAmount: { fontFamily: fonts.display, fontSize: 28 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', minHeight: 110 },
  barCol: { alignItems: 'center', gap: 6, flex: 1 },
  bar: { width: 18, borderRadius: 9 },
  payoutRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  iconTile: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  payoutEnd: { alignItems: 'flex-end', width: 164, flexShrink: 0 },
  payoutStatus: { textAlign: 'right' },
  flex: { flex: 1, minWidth: 0 },
  note: { flexDirection: 'row', gap: 8, borderRadius: radius.card, padding: 14, alignItems: 'flex-start' },
  banner: { borderRadius: radius.card, padding: 16, gap: 10 },
  bannerCopy: { gap: 4 },
  darkButton: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  darkLabel: { color: palette.white, fontFamily: fonts.heavy, fontSize: 16 },
  setupRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  empty: { alignItems: 'center', gap: 6, paddingVertical: 18 },
});
