import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import { CAR_FEATURES } from '../DescribeYourRideScreen';
import { fonts, palette, type, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { HostingStep, ScreenTitle } from './hostingSteps';

const MAX = 1000;

const FEATURE_LABELS = {
  navigation: 'Navigation',
  remoteStart: 'Remote start',
  backUpCamera: 'Back-up camera',
  audioInput: 'Audio input',
  usb: 'USB',
  bluetooth: 'Bluetooth',
  petFriendly: 'Pet friendly',
  convertible: 'Convertible',
  sunroof: 'Sunroof',
  heatedSeats: 'Heated seats',
  snowTires: 'Snow tires',
  allWheelDrive: 'All-wheel drive',
};

export default function HostDescribeScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { draft } = useListings();
  const { saveStep, saving } = useSaveListingStep();
  const saved = route.params?.listing;
  const [description, setDescription] = useState(saved?.description || draft.description || '');
  const [features, setFeatures] = useState(() => new Set(saved?.carFeatures || draft.carFeatures || []));
  const [checkIn, setCheckIn] = useState(saved?.checkInInstructions || draft.checkInInstructions || '');
  const [checkOut, setCheckOut] = useState(saved?.checkOutInstructions || draft.checkOutInstructions || '');

  const patch = {
    draftStep: 3,
    description: description.slice(0, MAX),
    carFeatures: [...features],
    checkInInstructions: checkIn,
    checkOutInstructions: checkOut,
  };

  const toggle = (key) => {
    setFeatures((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <HostingStep
      navigation={navigation}
      step={3}
      label="Describe it"
      patch={patch}
      resumeScreen="HostDescribeScreen"
      footer={(
        <Button
          label="Continue"
          loading={saving}
          disabled={!description.trim()}
          onPress={async () => {
            const ok = await saveStep({ ...patch, draftStep: 4 }, { screen: 'HostDescribeScreen' });
            if (!ok) return;
          }}
        />
      )}
    >
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <ScreenTitle title="Describe it" subtitle="What makes it great, what's included, and how handover works." />
        <View style={[styles.field, { backgroundColor: colors.fill }]}>
          <TextInput
            accessibilityLabel="Description"
            value={description}
            onChangeText={(text) => setDescription(text.slice(0, MAX))}
            placeholder="A quiet SUV, great in winter, easy to park."
            placeholderTextColor={colors.textTertiary}
            multiline
            style={[styles.input, { color: colors.text }]}
          />
          <Text style={[styles.count, { color: colors.textSecondary }]}>{`${description.length} / ${MAX}`}</Text>
        </View>
        <Text style={[styles.section, { color: colors.text }]}>Features</Text>
        <View style={styles.grid}>
          {CAR_FEATURES.map((feature) => {
            const on = features.has(feature.key);
            return (
              <Pressable
                key={feature.key}
                accessibilityRole="button"
                accessibilityLabel={FEATURE_LABELS[feature.key] || feature.label}
                accessibilityState={{ selected: on }}
                onPress={() => toggle(feature.key)}
                style={[styles.feature, { backgroundColor: on ? colors.tinted : colors.fill, borderColor: on ? palette.teal : 'transparent' }]}
              >
                <Image source={feature.icon} style={styles.icon} />
                <Text style={[styles.featureLabel, { color: colors.text }]}>{FEATURE_LABELS[feature.key] || feature.label}</Text>
                {on ? <Ionicons name="checkmark-circle" size={16} color={palette.teal} /> : null}
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.section, { color: colors.text }]}>Check-in instructions</Text>
        <Text style={[type.helper, { color: colors.textSecondary }]}>Where to find the ride and the keys</Text>
        <View style={[styles.field, { backgroundColor: colors.fill }]}>
          <TextInput accessibilityLabel="Check-in instructions" value={checkIn} onChangeText={setCheckIn} multiline placeholder="The ride is in spot 12. Keys are in the lockbox." placeholderTextColor={colors.textTertiary} style={[styles.input, { color: colors.text }]} />
        </View>
        <Text style={[styles.section, { color: colors.text }]}>Check-out instructions</Text>
        <Text style={[type.helper, { color: colors.textSecondary }]}>Where to leave it</Text>
        <View style={[styles.field, { backgroundColor: colors.fill }]}>
          <TextInput accessibilityLabel="Check-out instructions" value={checkOut} onChangeText={setCheckOut} multiline placeholder="Leave it in the same spot and lock the keys in the box." placeholderTextColor={colors.textTertiary} style={[styles.input, { color: colors.text }]} />
        </View>
        <Text style={[styles.note, { color: colors.textSecondary }]}>Guests see check-in and check-out instructions after you accept, and again on the day of the trip.</Text>
      </ScrollView>
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 10 },
  field: { borderRadius: 18, padding: 12, minHeight: 110 },
  input: { fontFamily: fonts.semibold, fontSize: 16, minHeight: 72, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end', fontFamily: fonts.semibold, fontSize: 12 },
  section: { fontFamily: fonts.heavy, fontSize: 18, marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feature: { width: '31%', minHeight: 92, borderRadius: 16, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', padding: 8, gap: 6 },
  icon: { width: 30, height: 30, resizeMode: 'contain' },
  featureLabel: { fontFamily: fonts.heavy, fontSize: 11, textAlign: 'center' },
  note: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, marginTop: 4 },
});
