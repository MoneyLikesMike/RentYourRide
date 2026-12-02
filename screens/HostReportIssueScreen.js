import { useState } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { fonts, palette, radius, shadow, useThemeColors } from '../constants/theme';
import * as bookingsApi from '../services/bookingsApi';

const ISSUES = ['New damage', 'Low fuel', 'Needs cleaning', 'Late return', 'Other'];

function photoUri(photo) {
  return typeof photo === 'string' ? photo : photo?.uri;
}

export default function HostReportIssueScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const [picked, setPicked] = useState([]);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const guestPhotos = Array.isArray(booking?.guestCheckInPhotos) ? booking.guestCheckInPhotos : [];
  const hostPhotos = Array.isArray(booking?.hostCheckInPhotos) ? booking.hostCheckInPhotos : [];
  const checkIn = guestPhotos.length ? guestPhotos : hostPhotos;

  const toggle = (issue) => {
    setPicked((current) => (current.includes(issue) ? current.filter((item) => item !== issue) : [...current, issue]));
  };

  const addPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!result.canceled && result.assets?.[0]?.uri) setPhoto(result.assets[0].uri);
  };

  const submit = async () => {
    if (preview) {
      navigation.replace('ReportSentScreen', { bookingId });
      return;
    }
    setBusy(true);
    try {
      let photoUris = [];
      if (photo) {
        const saved = await bookingsApi.uploadConditionPhoto(bookingId, { uri: photo });
        photoUris = [saved?.uri || photo];
      }
      await bookingsApi.submitReport(bookingId, { issues: picked, note, photoUris });
      navigation.replace('ReportSentScreen', { bookingId });
    } catch (error) {
      Alert.alert('Could not send the report', error?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 120 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Report an issue</Text>
        <Text style={[styles.lead, { color: colors.textSecondary }]}>Compare with check-in photos and tell us what happened.</Text>
        <View style={styles.tiles}>
          <View style={[styles.tile, { backgroundColor: palette.mint }]}>
            {checkIn.length ? (
              <Image source={{ uri: photoUri(checkIn[checkIn.length - 1]) }} style={styles.tileImage} />
            ) : (
              <Text style={[styles.tileLabel, { color: palette.deepTeal }]}>No check-in photo</Text>
            )}
            {checkIn.length ? <Text style={styles.tileCaption}>Check-in</Text> : null}
          </View>
          <Pressable onPress={addPhoto} style={[styles.tile, styles.dashed, { borderColor: palette.teal }]}>
            {photo ? <Image source={{ uri: photo }} style={styles.tileImage} /> : null}
            <Text style={[styles.tileLabel, { color: palette.deepTeal }]}>{photo ? 'After photo' : 'Add after photo'}</Text>
          </Pressable>
        </View>
        <View style={styles.chips}>
          {ISSUES.map((issue) => {
            const selected = picked.includes(issue);
            return (
              <Pressable key={issue} onPress={() => toggle(issue)} style={[styles.chip, { backgroundColor: selected ? palette.teal : colors.fill }]}>
                <Text style={[styles.chipLabel, { color: selected ? palette.white : colors.text }]}>{issue}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="What happened?"
          placeholderTextColor={colors.textTertiary}
          multiline
          style={[styles.field, shadow.card, { backgroundColor: colors.fill, color: colors.text }]}
        />
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.background }]}>
        <Button label="Submit report" loading={busy} onPress={submit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { paddingHorizontal: 20, gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  lead: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  section: { fontFamily: fonts.heavy, fontSize: 17 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    aspectRatio: 4 / 3,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: palette.mint,
  },
  dashed: { borderWidth: 2, borderStyle: 'dashed', backgroundColor: 'transparent' },
  tileImage: { ...StyleSheet.absoluteFillObject },
  tileLabel: { fontFamily: fonts.heavy, fontSize: 12, textAlign: 'center', paddingHorizontal: 8 },
  tileCaption: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    fontFamily: fonts.heavy,
    fontSize: 12,
    color: palette.white,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: radius.button, paddingHorizontal: 14, paddingVertical: 10 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  field: { minHeight: 96, borderRadius: 16, padding: 14, fontFamily: fonts.semibold, fontSize: 15, textAlignVertical: 'top' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12 },
});
