import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { submitPayoutDocument, submitPayoutSin } from '../../services/payoutsApi';

function deadlineLabel(unix) {
  if (!unix) return '';
  const date = new Date(unix * 1000);
  return date.toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
}

export default function HostPayoutMoreScreen({ navigation, route }) {
  const colors = useThemeColors();
  const rows = route.params?.rows || [];
  const express = route.params?.express === true;
  const updateUrl = route.params?.updateUrl;
  const paused = route.params?.payoutsPaused === true;
  const due = deadlineLabel(route.params?.deadline);
  const [sin, setSin] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const upload = async (side) => {
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setBusy(true);
    try {
      await submitPayoutDocument({ uri: asset.uri, name: 'id.jpg', type: asset.mimeType || 'image/jpeg' }, side);
      setNote('Sent to Stripe.');
    } catch (err) {
      setNote(err?.message || 'That photo did not send.');
    } finally {
      setBusy(false);
    }
  };

  const sendSin = async () => {
    setBusy(true);
    try {
      await submitPayoutSin(sin);
      setSin('');
      setNote('Sent to Stripe.');
    } catch (err) {
      setNote(err?.message || 'That number did not send.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Stripe needs one more thing" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        {paused ? <Text style={[styles.body, { color: colors.text }]}>Payouts are paused until this is done.</Text> : null}
        {due ? <Text style={[styles.body, { color: colors.textSecondary }]}>{`Due by ${due}. After that, payouts pause until it's done.`}</Text> : null}
        {express ? (
          <Text style={[styles.body, { color: colors.textSecondary }]}>Stripe hosts the rest of this update. Rent Your Ride cannot collect it here.</Text>
        ) : rows.map((row) => (
          <View key={row.key} style={[styles.card, { backgroundColor: colors.fill }]}>
            <Text style={[styles.label, { color: colors.text }]}>{row.label}</Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>Needed</Text>
            {row.kind === 'document' ? (
              <View style={styles.row}>
                <Button label="Front" variant="secondary" onPress={() => upload('front')} loading={busy} />
                <Button label="Back" variant="secondary" onPress={() => upload('back')} />
              </View>
            ) : null}
            {row.kind === 'address' ? <Button label="Upload proof of address" variant="secondary" onPress={() => upload('address')} /> : null}
            {row.kind === 'sin' ? (
              <>
                <TextField label="Social Insurance Number" value={sin} onChangeText={setSin} secureTextEntry keyboardType="number-pad" />
                <Button label="Send to Stripe" variant="secondary" onPress={sendSin} />
              </>
            ) : null}
            {row.kind === 'other' ? (
              <Pressable onPress={() => Linking.openURL('mailto:support@rentyourride.ca?subject=Payout%20requirement')}>
                <Text style={styles.link}>Contact support</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        {note ? <Text style={[styles.body, { color: colors.textSecondary }]}>{note}</Text> : null}
      </HostingScroll>
      {express && updateUrl ? (
        <View style={styles.footer}>
          <Button label="Update on Stripe" onPress={() => Linking.openURL(updateUrl)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  footer: { padding: 20 },
  card: { borderRadius: 16, padding: 14, gap: 8 },
  label: { fontFamily: fonts.heavy, fontSize: 16 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  row: { flexDirection: 'row', gap: 8 },
  link: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
});
