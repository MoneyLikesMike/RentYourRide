import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import TextField from '../../components/ui/TextField';
import { fonts, palette, radius, shadow, useThemeColors } from '../../constants/theme';
import { deviceTimeZone, formatZoneDate } from '../../utils/guestPickupTimes';
import { payoutRequirements, payoutsSummary, submitPayoutDocument, submitPayoutSin } from '../../services/payoutsApi';
import { hostPreviewListing } from '../../services/listingsApi';
import { navigateToListingPreview } from '../../utils/navigateRootStack';

function deadlineLabel(unix) {
  if (!unix) return '';
  return formatZoneDate(unix * 1000, deviceTimeZone());
}

function money(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return '';
  return `$${value.toFixed(2)}`;
}

export const DEV_PAYOUT_ROWS = [
  { key: 'id', label: 'Photo of your ID', detail: "Driver's licence, passport or provincial ID. Front and back.", status: 'needed', kind: 'document' },
  { key: 'address', label: 'Proof of address', detail: 'A bill or statement with your name and home address.', status: 'needed', kind: 'address' },
  { key: 'sin', label: 'Social Insurance Number', status: 'needed', kind: 'sin' },
  { key: 'liveness', label: 'A quick identity check', detail: 'Stripe confirms it is you.', status: 'needed', kind: 'stripe', field: 'individual.verification.proof_of_liveness' },
];

const ICONS = {
  document: 'card-outline',
  address: 'home-outline',
  sin: 'lock-closed-outline',
  stripe: 'person-outline',
};

export default function HostPayoutMoreScreen({ navigation, route }) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const preview = route.params?.preview === true || route.params?.preview === '1';
  const inListing = route.params?.inListing === true && !preview;
  const [loaded, setLoaded] = useState(preview ? {
    rows: DEV_PAYOUT_ROWS,
    updateUrl: 'https://connect.stripe.com',
    deadline: Math.floor(Date.UTC(2026, 11, 16, 18) / 1000),
    pendingAmount: 160.5,
  } : (route.params || {}));
  const rows = loaded.rows || [];
  const updateUrl = loaded.updateUrl;
  const due = deadlineLabel(loaded.deadline);
  const waiting = money(loaded.pendingAmount);
  useFocusEffect(useCallback(() => {
    if (preview) return undefined;
    payoutRequirements().then((body) => {
      if (body) setLoaded((current) => ({ ...current, ...body }));
    }).catch(() => {});
    payoutsSummary().then((body) => {
      if (body) setLoaded((current) => ({ ...current, pendingAmount: body.pendingAmount }));
    }).catch(() => {});
    return undefined;
  }, [preview]));
  const [sin, setSin] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [doneKeys, setDoneKeys] = useState({});

  const sendFile = async (side, asset) => {
    setBusy(true);
    try {
      await submitPayoutDocument({ uri: asset.uri, name: asset.fileName || 'id.jpg', type: asset.mimeType || 'image/jpeg' }, side);
      setDoneKeys((current) => ({ ...current, [side]: true }));
      setNote('Sent to Stripe.');
    } catch (err) {
      setNote(err?.message || 'That photo did not send.');
    } finally {
      setBusy(false);
    }
  };

  const choosePhoto = (side) => {
    const pick = async (fromCamera) => {
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, mediaTypes: ['images'] })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.7, mediaTypes: ['images'] });
      if (result.canceled || !result.assets?.[0]) return;
      await sendFile(side, result.assets[0]);
    };
    Alert.alert('Add a photo', '', [
      { text: 'Take photo', onPress: () => pick(true) },
      { text: 'Choose from library', onPress: () => pick(false) },
      { text: 'Files', onPress: () => pick(false) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const sendSin = async () => {
    setBusy(true);
    try {
      await submitPayoutSin(sin);
      setSin('');
      setDoneKeys((current) => ({ ...current, sin: true }));
      setNote('Sent to Stripe.');
    } catch (err) {
      setNote(err?.message || 'That number did not send.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Payout setup" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.text }]}>Stripe needs one more thing</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          To keep sending your payouts, Stripe needs to confirm your identity. It takes about 2 minutes.
        </Text>
        <View style={[styles.card, { backgroundColor: colors.surface }, night ? null : { ...shadow.card, borderWidth: 1, borderColor: colors.separator }]}>
          {rows.map((row) => {
            const done = row.status === 'done' || doneKeys[row.key];
            return (
              <View key={row.key} style={styles.item}>
                <View style={styles.itemRow}>
                  <View style={[styles.icon, { backgroundColor: colors.tinted }]}>
                    <Ionicons name={ICONS[row.kind] || 'ellipse-outline'} size={18} color={palette.teal} />
                  </View>
                  <View style={styles.copy}>
                    <Text style={[styles.label, { color: colors.text }]}>{row.label}</Text>
                    {row.detail && row.kind !== 'sin' ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{row.detail}</Text> : null}
                  </View>
                  <View style={[styles.pill, { backgroundColor: done ? colors.tinted : colors.warningTint }]}>
                    <Text style={[styles.pillText, { color: done ? palette.deepTeal : palette.yellow }]}>
                      {done ? '✓ Done' : 'Needed'}
                    </Text>
                  </View>
                </View>
                {row.kind === 'document' && !done ? (
                  <View style={styles.tiles}>
                    <UploadTile label="Front" done={doneKeys.front} onPress={() => choosePhoto('front')} colors={colors} />
                    <UploadTile label="Back" done={doneKeys.back} onPress={() => choosePhoto('back')} colors={colors} />
                  </View>
                ) : null}
                {row.kind === 'address' && !done ? (
                  <UploadTile label="Upload" done={doneKeys.address} onPress={() => choosePhoto('address')} colors={colors} />
                ) : null}
                {row.kind === 'sin' && !done ? (
                  <View style={styles.sin}>
                    <TextField label="Social Insurance Number" value={sin} onChangeText={setSin} secureTextEntry keyboardType="number-pad" />
                    <Text style={[styles.detail, { color: colors.textSecondary }]}>Sent straight to Stripe. Rent Your Ride never stores it.</Text>
                    <Button label="Send to Stripe" variant="secondary" onPress={sendSin} loading={busy} />
                  </View>
                ) : null}
                {row.kind === 'stripe' && updateUrl ? (
                  <Button label="Continue with Stripe" onPress={() => Linking.openURL(updateUrl)} />
                ) : null}
              </View>
            );
          })}
        </View>
        {inListing ? (
          <Button label="Preview your listing" variant="secondary" onPress={async () => {
            const id = route.params?.listingId;
            if (!id) return;
            const body = await hostPreviewListing(id);
            navigateToListingPreview(navigation, body, id);
          }} />
        ) : null}
        {waiting ? (
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {`Your ${waiting} is safe and waiting. It's sent as soon as Stripe confirms you.`}
          </Text>
        ) : null}
        {due ? (
          <Text style={[styles.due, { color: palette.yellow }]}>{`Due by ${due} · after that, payouts pause until it's done.`}</Text>
        ) : null}
        {note ? <Text style={[styles.body, { color: colors.textSecondary }]}>{note}</Text> : null}
      </HostingScroll>
    </View>
  );
}

function UploadTile({ label, done, onPress, colors }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.tile, { backgroundColor: colors.tinted, borderColor: palette.teal }]}>
      <Ionicons name="camera-outline" size={22} color={palette.teal} />
      <Text style={[styles.tileLabel, { color: colors.text }]}>{done ? 'Sent' : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38 },
  subtitle: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  card: { borderRadius: radius.card, padding: 14, gap: 16 },
  item: { gap: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.heavy, fontSize: 16 },
  detail: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  pill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontFamily: fonts.heavy, fontSize: 12 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, minHeight: 96, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', gap: 6 },
  tileLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  sin: { gap: 8 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  due: { fontFamily: fonts.heavy, fontSize: 14, lineHeight: 20 },
});
