import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../../constants/theme';
import { payoutDetail, payoutRequirements } from '../../services/payoutsApi';
import { serviceFeeOfDailyRateDetail } from '../../utils/serviceFeeRateLabel';

function money(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '$0.00';
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function dayLabel(ms) {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}


function endedLabel(trip) {
  const match = /^Week (\d+)/.exec(String(trip?.partLabel || ''));
  return match ? `Week ${match[1]} ended` : 'Trips ended';
}

function tripFromPayout(tripPayout) {
  const trip = tripPayout.trip || {};
  return {
    id: trip.id || tripPayout.id || 'trip',
    title: trip.title || tripPayout.label,
    guest: trip.guest || tripPayout.guest || 'Guest',
    partLabel: trip.partLabel || tripPayout.label,
    start: trip.start,
    end: trip.end,
    days: trip.days,
    daily: trip.daily,
    fee: trip.fee,
    serviceFeeRate: trip.serviceFeeRate,
    extras: trip.extras || 0,
    delivery: trip.delivery || 0,
    afterTrip: trip.afterTrip || 0,
    breakdown: trip.breakdown !== false,
    earned: trip.earned ?? tripPayout.amount,
  };
}

export default function PayoutDetailScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const tripPayout = route.params?.tripPayout || null;
  const [detail, setDetail] = useState(tripPayout ? {
    id: tripPayout.id,
    amount: tripPayout.amount,
    status: tripPayout.status || 'pending',
    bankName: tripPayout.bankName || '',
    bankLast4: tripPayout.bankLast4 || '',
    endedAt: tripPayout.endedAt,
    sentAt: tripPayout.sentAt,
    arrivedAt: tripPayout.arrivedAt,
    trips: [tripFromPayout(tripPayout)],
  } : null);
  const [error, setError] = useState('');
  const [requirementsDue, setRequirementsDue] = useState(Boolean(route.params?.requirementsDue));

  useEffect(() => {
    let cancelled = false;
    if (!tripPayout) {
      payoutDetail(route.params?.payoutId)
        .then((body) => {
          if (!cancelled) setDetail(body);
        })
        .catch((err) => {
          if (!cancelled) setError(err?.message || 'Could not load this payout.');
        });
    }
    payoutRequirements()
      .then((body) => {
        if (cancelled) return;
        const due = !body?.express || !body?.payoutsEnabled || !!(body?.rows || []).length || !!body?.payoutsPaused;
        setRequirementsDue(due);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [route.params?.payoutId, tripPayout]);

  const heldInBalance = detail?.status === 'balance' && requirementsDue;
  const status = detail?.status === 'paid'
    ? 'In your bank'
    : detail?.status === 'failed'
      ? 'Returned'
      : heldInBalance
        ? 'Held until you finish setup'
        : detail?.status === 'balance'
          ? 'Sent to your balance'
          : 'On the way';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Payout" onBack={() => navigation.goBack()} />
      {!detail ? (
        <View style={styles.center}>
          {error ? <Text style={[type.body, { color: colors.textSecondary }]}>{error}</Text> : <ActivityIndicator color={palette.teal} />}
        </View>
      ) : (
        <HostingScroll contentContainerStyle={styles.scroll}>
          <View style={styles.hero}>
            <View style={[styles.icon, { backgroundColor: colors.tinted }]}>
              <Ionicons name="business-outline" size={22} color={palette.teal} />
            </View>
            <Text style={[styles.amount, { color: colors.text }]}>{money(detail.amount)}</Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>{status}</Text>
            {detail.bankName || detail.bankLast4 ? (
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                {[detail.bankName, detail.bankLast4 ? `ending ${detail.bankLast4}` : ''].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </View>
          <View style={styles.timeline}>
            {[
              [endedLabel(detail.trips?.[0]), detail.endedAt || detail.trips?.[0]?.end],
              ['Sent by Rent Your Ride', detail.sentAt],
              [heldInBalance ? 'Held until you finish setup' : status, heldInBalance ? detail.sentAt : detail.arrivedAt],
            ].map(([label, at]) => (
              <View key={label} style={styles.line}>
                <Text style={[type.body, { color: colors.text }]}>{label}</Text>
                <Text style={[type.body, { color: colors.textSecondary }]}>{dayLabel(at)}</Text>
              </View>
            ))}
          </View>
          <Text style={[type.buttonSmall, { color: colors.text }]}>Trips in this payout</Text>
          {(detail.trips || []).map((trip) => (
            <View key={trip.id} style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>{trip.title}</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                {trip.partLabel
                  ? `${trip.guest} · ${trip.partLabel}`
                  : `${trip.guest} · ${dayLabel(trip.start)} – ${dayLabel(trip.end)}`}
              </Text>
              {trip.breakdown !== false ? (
                <>
                  <Line label={`${money(trip.daily)} × ${trip.days} day${trip.days === 1 ? '' : 's'}`} value={money(trip.daily * trip.days)} colors={colors} />
                  <Line label={`Service fee · ${serviceFeeOfDailyRateDetail(trip.serviceFeeRate)}`} value={money(-trip.fee)} colors={colors} />
                  {trip.delivery > 0 ? <Line label="Delivery" value={money(trip.delivery)} colors={colors} /> : null}
                  {trip.extras > 0 ? <Line label="Extras" value={money(trip.extras)} colors={colors} /> : null}
                </>
              ) : null}
              {trip.afterTrip ? <Line label="After-trip charges" value={money(trip.afterTrip)} colors={colors} /> : null}
              <Line label="You earned" value={money(trip.earned)} colors={colors} strong />
            </View>
          ))}
          {(detail.trips || []).length === 0 ? (
            <Text style={[type.helper, { color: colors.textSecondary }]}>
              Trip details appear here once the payout's transfers include a booking.
            </Text>
          ) : null}
          {detail.otherAdjustments ? (
            <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
              <Line label="Other adjustments" value={money(detail.otherAdjustments)} colors={colors} strong />
            </View>
          ) : null}
          <View style={[styles.total, { backgroundColor: colors.tinted }]}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>Payout total</Text>
            <Text style={[type.buttonSmall, { color: colors.text }]}>{money(detail.amount)}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('HelpScreen')}
            style={[styles.card, { backgroundColor: colors.surface }]}
          >
            <Text style={[type.buttonSmall, { color: colors.text }]}>{heldInBalance ? 'Finish setup to send it to your bank' : "Payout didn't arrive?"}</Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>{heldInBalance ? 'Stripe still needs a few details before this transfer can leave your balance.' : 'Most banks show it within 2 business days.'}</Text>
          </Pressable>
          {detail.id && !String(detail.id).startsWith('week-') ? (
            <Text style={[type.helper, { color: colors.textTertiary, textAlign: 'center' }]}>
              {`Payout ID ${detail.id}`}
            </Text>
          ) : null}
        </HostingScroll>
      )}
    </View>
  );
}

function Line({ label, value, colors, strong }) {
  return (
    <View style={styles.line}>
      <Text style={[strong ? type.buttonSmall : type.helper, { color: colors.text, flex: 1 }]}>{label}</Text>
      <Text style={[strong ? type.buttonSmall : type.helper, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: spacing.screen, paddingBottom: 40, gap: 12 },
  hero: { alignItems: 'center', gap: 4, paddingVertical: 8 },
  icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  amount: { fontFamily: fonts.display, fontSize: 36 },
  timeline: { gap: 8, paddingVertical: 8 },
  card: { borderRadius: radius.card, padding: 14, gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  total: { borderRadius: radius.card, padding: 14, flexDirection: 'row', justifyContent: 'space-between' },
});
