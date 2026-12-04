import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { palette, radius, shadow, spacing, type, useThemeColors } from '../../constants/theme';
import { payoutStatement, payoutsSummary, savePayoutGst, setPayoutSchedule } from '../../services/payoutsApi';

export default function PayoutSettingsScreen({ navigation }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const [summary, setSummary] = useState(null);
  const [ready, setReady] = useState(false);
  const [schedule, setSchedule] = useState('daily');
  const [busy, setBusy] = useState(false);
  const [gstOpen, setGstOpen] = useState(false);
  const [gst, setGst] = useState('');
  const [gstNote, setGstNote] = useState('');

  useFocusEffect(useCallback(() => {
    let cancelled = false;
    payoutsSummary().then((body) => {
      if (cancelled || !body) return;
      setSummary(body);
      setSchedule(body.schedule === 'weekly' ? 'weekly' : 'daily');
    }).catch(() => {}).finally(() => {
      if (!cancelled) setReady(true);
    });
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
  const statements = summary?.statements;
  const details = summary?.details;
  const saveGst = async () => {
    setBusy(true);
    setGstNote('');
    try {
      const saved = await savePayoutGst(gst);
      setSummary((prev) => ({ ...(prev || {}), gstLast3: saved?.gstLast3 || prev?.gstLast3 }));
      setGst('');
      setGstOpen(false);
    } catch (err) {
      setGstNote(err?.message || 'Enter the full GST/HST number.');
    } finally {
      setBusy(false);
    }
  };
  const downloadMonth = async (row) => {
    try {
      const file = await payoutStatement(row.year, row.month);
      await Share.share({ title: file?.filename || 'Statement', message: file?.text || '' });
    } catch (err) {
      setGstNote(err?.message || 'Could not download that statement.');
    }
  };

  if (!ready) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader title="Payout settings" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={palette.teal} style={{ marginTop: 48 }} />
      </View>
    );
  }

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
          <Text style={[type.link, { color: colors.link }]}>Add your SIN or business number</Text>
        </Pressable>

        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <View style={styles.row}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>GST/HST number</Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>Only if you're registered</Text>
          </View>
          <Text style={[type.helper, { color: colors.textSecondary }]}>Optional.</Text>
          {gstOpen ? (
            <TextInput
              accessibilityLabel="GST/HST number"
              value={gst}
              onChangeText={setGst}
              keyboardType="number-pad"
              placeholder="123456789RT0001"
              placeholderTextColor={colors.textTertiary}
              style={[styles.gst, { color: colors.text, borderColor: colors.separator }]}
            />
          ) : null}
          {gstNote ? <Text style={[type.helper, { color: colors.error }]}>{gstNote}</Text> : null}
          <Pressable
            accessibilityRole="button"
            onPress={gstOpen ? saveGst : () => setGstOpen(true)}
            style={[styles.soft, { backgroundColor: colors.tinted }]}
          >
            <Text style={[type.buttonSmall, { color: colors.text }]}>
              {gstOpen ? 'Save' : summary?.gstLast3 ? 'Change' : 'Add'}
            </Text>
          </Pressable>
          {summary?.gstLast3 && !gstOpen ? (
            <Text style={[type.helper, { color: colors.textSecondary }]}>{`Ending ${summary.gstLast3}`}</Text>
          ) : null}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>Statements</Text>
          <View style={styles.row}>
            <Text style={[type.body, { color: colors.text }]}>{statements?.yearlyLabel || 'Earnings summary'}</Text>
            <Text style={[type.helper, { color: palette.yellow }]}>{statements?.yearlyDetail || 'Ready by Jan 31'}</Text>
          </View>
          {(statements?.months || []).map((row) => (
            <Pressable
              key={`${row.year}-${row.month}`}
              accessibilityRole="button"
              onPress={() => downloadMonth(row)}
              style={styles.row}
            >
              <View style={styles.flex}>
                <Text style={[type.buttonSmall, { color: colors.text }]}>{row.label}</Text>
                <Text style={[type.helper, { color: colors.textSecondary }]}>
                  {`${row.trips} trip${row.trips === 1 ? '' : 's'} · $${Number(row.amount).toFixed(2)}`}
                </Text>
              </View>
              <Text style={[type.link, { color: colors.link }]}>Download</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('HostPayoutDetailsScreen', { edit: true })}
          style={[styles.card, { backgroundColor: colors.surface }, night ? null : shadow.card]}
        >
          <View style={styles.row}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>Your details</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </View>
          <Text style={[type.helper, { color: colors.textSecondary }]}>
            {`${details?.kind === 'company' ? 'Business' : 'Individual'} · ${details?.name || 'Add your name'}`}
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
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  gst: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
});
