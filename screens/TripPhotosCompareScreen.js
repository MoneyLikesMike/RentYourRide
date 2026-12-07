import { useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { fonts, palette, radius, shadow, useThemeColors } from '../constants/theme';
import { photoPairs, readingsFor } from '../utils/hostTripPhotos';
import { personName } from '../utils/tripsList';

const FUEL = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'Full' };

function km(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? `${Math.round(n).toLocaleString('en-CA')} km` : '—';
}

export default function TripPhotosCompareScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId } = route.params || {};
  const booking = useTripBooking(bookingId);
  const guest = personName(booking, 'guest');
  const guestPairs = useMemo(() => photoPairs(booking, 'guest'), [booking]);
  const hostPairs = useMemo(() => photoPairs(booking, 'host'), [booking]);
  const [picked, setPicked] = useState(null);
  const [open, setOpen] = useState(null);
  const person = picked || (!guestPairs.length && hostPairs.length ? 'host' : 'guest');
  const pairs = person === 'host' ? hostPairs : guestPairs;
  const readings = readingsFor(booking, person);
  const startKm = Number(readings.checkIn?.odometerKm);
  const endKm = Number(readings.back?.odometerKm);
  const driven = startKm > 0 && endKm > 0 ? Math.max(0, Math.round(endKm - startKm)) : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} title="Compare photos" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        {hostPairs.length ? (
          <View style={styles.chips} accessibilityRole="tablist">
            {[['guest', `${guest}’s photos`], ['host', 'Your photos']].map(([key, label]) => {
              const on = person === key;
              return (
                <Pressable
                  key={key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  onPress={() => setPicked(key)}
                  style={[styles.chip, { backgroundColor: on ? palette.teal : colors.fill }]}
                >
                  <Text style={[styles.chipLabel, { color: on ? palette.white : colors.text }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Reading label="Odometer" checkIn={km(startKm)} back={km(endKm)} note={driven == null ? '' : `${driven.toLocaleString('en-CA')} km driven`} />
          <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
          <Reading label="Fuel" checkIn={FUEL[readings.checkIn?.fuel] || '—'} back={FUEL[readings.back?.fuel] || '—'} />
        </View>

        {pairs.length ? (
          <>
            <View style={styles.columns}>
              <Text style={[styles.columnLabel, { color: colors.textSecondary }]}>Check-in</Text>
              <Text style={[styles.columnLabel, { color: colors.textSecondary }]}>Return</Text>
            </View>
            {pairs.map((pair) => (
              <View key={pair.key} style={styles.pair}>
                <Text style={[styles.stepLabel, { color: colors.text }]}>{pair.label}</Text>
                <View style={styles.row}>
                  <Shot uri={pair.checkIn} label={`${pair.label}, check-in`} onOpen={setOpen} />
                  <Shot uri={pair.back} label={`${pair.label}, return`} onOpen={setOpen} />
                </View>
              </View>
            ))}
          </>
        ) : (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>No photos for this trip yet.</Text>
        )}
      </ScrollView>

      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={styles.viewer} onPress={() => setOpen(null)} accessibilityLabel="Close photo">
          {open ? <Image source={{ uri: open }} style={styles.viewerImage} resizeMode="contain" /> : null}
          <View style={[styles.viewerClose, { top: insets.top + 12 }]}>
            <Ionicons name="close" size={22} color={palette.white} />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

function Reading({ label, checkIn, back, note }) {
  const colors = useThemeColors();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.kicker, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.readingRow}>
        <View style={[styles.pill, { backgroundColor: colors.fill }]}>
          <Text style={[styles.kicker, { color: colors.textSecondary }]}>Check-in</Text>
          <Text style={[styles.value, { color: colors.text }]}>{checkIn}</Text>
        </View>
        <Ionicons name="arrow-forward" size={16} color={colors.textTertiary} />
        <View style={[styles.pill, { backgroundColor: colors.fill }]}>
          <Text style={[styles.kicker, { color: colors.textSecondary }]}>Return</Text>
          <Text style={[styles.value, { color: colors.text }]}>{back}</Text>
        </View>
      </View>
      {note ? <Text style={[styles.kicker, { color: colors.textSecondary }]}>{note}</Text> : null}
    </View>
  );
}

function Shot({ uri, label, onOpen }) {
  const colors = useThemeColors();
  if (!uri) {
    return (
      <View style={[styles.shot, styles.missing, { backgroundColor: colors.fill }]} accessible accessibilityLabel={`${label}: no photo`}>
        <Text style={[styles.missingLabel, { color: colors.textTertiary }]}>No photo</Text>
      </View>
    );
  }
  return (
    <Pressable onPress={() => onOpen(uri)} accessibilityRole="imagebutton" accessibilityLabel={label} style={styles.shot}>
      <Image source={{ uri }} style={styles.image} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 14 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { borderRadius: radius.button, paddingHorizontal: 16, paddingVertical: 9 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  card: { borderRadius: 22, padding: 16, gap: 12 },
  hairline: { height: 1 },
  kicker: { fontFamily: fonts.bold, fontSize: 12 },
  value: { fontFamily: fonts.heavy, fontSize: 16 },
  readingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: { flex: 1, borderRadius: 14, padding: 10 },
  columns: { flexDirection: 'row', gap: 8 },
  columnLabel: { flex: 1, fontFamily: fonts.heavy, fontSize: 13 },
  pair: { gap: 6 },
  stepLabel: { fontFamily: fonts.heavy, fontSize: 15 },
  row: { flexDirection: 'row', gap: 8 },
  shot: { flex: 1, aspectRatio: 4 / 3, borderRadius: 14, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  missing: { alignItems: 'center', justifyContent: 'center' },
  missingLabel: { fontFamily: fonts.semibold, fontSize: 13 },
  empty: { fontFamily: fonts.semibold, fontSize: 15, textAlign: 'center', paddingVertical: 24 },
  viewer: { flex: 1, backgroundColor: palette.nightRoad, justifyContent: 'center' },
  viewerImage: { width: '100%', height: '100%' },
  viewerClose: { position: 'absolute', right: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(254,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
});
