import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import TextField from '../../components/ui/TextField';
import { spacing, type, useThemeColors } from '../../constants/theme';
import { savePayoutGst, submitPayoutSin } from '../../services/payoutsApi';

export default function PayoutTaxScreen({ navigation, route }) {
  const colors = useThemeColors();
  const [sin, setSin] = useState('');
  const [gst, setGst] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const gstLast3 = route.params?.gstLast3;

  const save = async () => {
    setBusy(true);
    setNote('');
    try {
      if (sin.replace(/\D/g, '').length >= 9) await submitPayoutSin(sin);
      if (gst.replace(/\D/g, '').length >= 9) await savePayoutGst(gst);
      navigation.goBack();
    } catch (err) {
      setNote(err?.message || 'Could not save that number.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Tax number" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Text style={[type.body, { color: colors.textSecondary }]}>
          Stripe sends this to the CRA with your yearly earnings summary. Rent Your Ride only keeps the last digits.
        </Text>
        <TextField label="SIN or business number" value={sin} onChangeText={setSin} keyboardType="number-pad" secureTextEntry />
        <TextField
          label="GST/HST number"
          value={gst}
          onChangeText={setGst}
          keyboardType="number-pad"
          helper={gstLast3 ? `On file, ending ${gstLast3}. Optional.` : 'Optional. Only if you are registered.'}
        />
        {note ? <Text style={[type.helper, { color: colors.error }]}>{note}</Text> : null}
        <Button label="Save" loading={busy} onPress={save} />
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingBottom: 40, gap: 14 },
});
