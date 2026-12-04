import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { palette, radius, shadow, spacing, type, useThemeColors } from '../../constants/theme';
import { payoutsSummary, setPayoutSchedule } from '../../services/payoutsApi';

export default function PayoutSettingsScreen({ navigation }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const [summary, setSummary] = useState(null);
  const [schedule, setSchedule] = useState('daily');
  const [busy, setBusy] = useState(false);

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    payoutsSummary().then((body) => {
      if (cancelled || !body) return;
      setSummary(body);
      setSchedule(body.schedule === 'weekly' ? 'weekly' : 'daily');
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []));

  const choose = async (interval) => {
    if (busy || interval === schedule) return;
    setSchedule(interval);
    setBusy(true);
    try {
      await setPayoutSchedule(interval);
    } catch {
      setSchedule(schedule);
    } finally {
      setBusy(false);
    }
  };

  const bank = summary?.bank;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Payout settings" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>Bank account</Text>
          <Text style={[type.body, { color: colors.text }]}>
            {bank ? `${bank.name} · ending ${bank.last4}` : 'No bank account yet'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('HostPayoutBankScreen', { changeBank: true })}
            style={[styles.soft, { backgroundColor: colors.tinted }]}
          >
            <Text style={[type.buttonSmall, { color: colors.text }]}>Change bank account</Text>
          </Pressable>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>When Stripe moves your earnings to your bank.</Text>
          <Choice
            selected={schedule === 'daily'}
            title="Daily"
            detail="Recommended. Money arrives fastest."
            onPress={() => choose('daily')}
            colors={colors}
          />
          <Choice
            selected={schedule === 'weekly'}
            title="Weekly on Mondays"
            detail="One payout a week for everything that ended."
            onPress={() => choose('weekly')}
            colors={colors}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('PayoutTaxScreen', { gstLast3: summary?.gstLast3 })}
          style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}
        >
          <View style={styles.row}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>Tax number</Text>
            <Text style={[type.helper, { color: palette.yellow }]}>Needed by Jan 31</Text>
          </View>
          <Text style={[type.helper, { color: colors.textSecondary }]}>
            Canada asks apps like Rent Your Ride to send the CRA a yearly summary of what each host earns.
          </Text>
          <Text style={[type.link, { color: colors.link }]}>
            {summary?.gstLast3 ? `GST/HST ending ${summary.gstLast3}` : 'Add your SIN or business number'}
          </Text>
        </Pressable>

        <Text style={[type.helper, { color: colors.textTertiary }]}>
          Payouts are handled by Stripe. Your bank details and tax number are encrypted, and Rent Your Ride only shows the last digits.
        </Text>
      </HostingScroll>
    </View>
  );
}

function Choice({ selected, title, detail, onPress, colors }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, { borderColor: selected ? palette.teal : colors.separator }]}
    >
      <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={20} color={selected ? palette.teal : colors.textTertiary} />
      <View style={styles.flex}>
        <Text style={[type.buttonSmall, { color: colors.text }]}>{title}</Text>
        <Text style={[type.helper, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingBottom: 40, gap: 14 },
  card: { borderRadius: radius.card, padding: 16, gap: 10 },
  soft: { borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  choice: { borderWidth: 1.5, borderRadius: radius.card, padding: 12, flexDirection: 'row', gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  flex: { flex: 1 },
});
