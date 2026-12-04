import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import EarnArt from '../../components/illustrations/EarnArt';
import Button from '../../components/ui/Button';
import IconButton from '../../components/ui/IconButton';
import { fonts, palette, type, useThemeColors } from '../../constants/theme';
import { navigateToListingsFromRoot } from '../../utils/navigateRootStack';
import { monthlyEarn } from './hostingSteps';
import { useListings } from '../../context/ListingsContext';

const STEPS = [
  ['List it in about 15 minutes', 'Scan the VIN, take 6 photos, set your price and hours.'],
  ['You choose who books', 'Instant book, or approve each request. Every guest is verified.'],
  ['Get paid after each trip', 'Straight to your bank when the trip ends.'],
];

export default function ListYourRideScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { getMyListings } = useListings();
  const knownRide = getMyListings()[0];
  const rideName = knownRide
    ? [knownRide.year, knownRide.make, knownRide.model].filter(Boolean).join(' ')
    : '';
  const [days, setDays] = useState(Number(route.params?.days) || 12);
  useEffect(() => {
    const next = Number(route.params?.days);
    if (next) setDays(Math.max(1, Math.min(30, next)));
  }, [route.params?.days, route.params?.tick]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 8 }]}>
      <View style={styles.close}>
        <IconButton icon="close" accessibilityLabel="Close" onPress={() => navigateToListingsFromRoot(navigation)} />
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Text style={[type.screenTitle, { color: colors.text }]}>Earn with your ride</Text>
        <Text style={[type.subtitle, { color: colors.textSecondary }]}>
          {rideName
            ? `Hosts in Winnipeg with a ride like your ${rideName} earn about this much:`
            : 'Hosts in Winnipeg earn about this much:'}
        </Text>
        <View style={styles.art}>
          <EarnArt amount={monthlyEarn(days)} />
        </View>
        <View style={[styles.stepper, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
          <Text style={[styles.stepperLabel, { color: colors.text }]}>Days booked a month</Text>
          <View style={styles.stepperControls}>
            <Pressable accessibilityLabel="Fewer days" onPress={() => setDays((value) => Math.max(1, value - 1))} style={[styles.stepBtn, { backgroundColor: colors.fill }]}>
              <Ionicons name="remove" size={18} color={colors.text} />
            </Pressable>
            <Text style={[styles.days, { color: colors.text }]}>{days}</Text>
            <Pressable accessibilityLabel="More days" onPress={() => setDays((value) => Math.min(30, value + 1))} style={[styles.stepBtn, { backgroundColor: colors.fill }]}>
              <Ionicons name="add" size={18} color={colors.text} />
            </Pressable>
          </View>
        </View>
        <Text style={[styles.fine, { color: colors.textSecondary }]}>
          {rideName
            ? `Based on smart pricing for a ${rideName} in Winnipeg, after the 25% Rent Your Ride fee. Extras and delivery are paid to you in full on top.`
            : 'Based on a typical ride in Winnipeg, after the 25% Rent Your Ride fee. Extras and delivery are paid to you in full on top.'}
        </Text>
        <Text style={[styles.section, { color: colors.text }]}>How it works</Text>
        {STEPS.map(([title, body], index) => (
          <View key={title} style={styles.how}>
            <View style={[styles.num, { backgroundColor: colors.tinted }]}>
              <Text style={styles.numText}>{index + 1}</Text>
            </View>
            <View style={styles.howCopy}>
              <Text style={[styles.howTitle, { color: colors.text }]}>{title}</Text>
              <Text style={[styles.howBody, { color: colors.textSecondary }]}>{body}</Text>
            </View>
          </View>
        ))}
        <View style={[styles.protect, { backgroundColor: colors.tinted }]}>
          <Ionicons name="shield-checkmark" size={22} color={palette.teal} />
          <View style={styles.howCopy}>
            <Text style={[styles.howTitle, { color: colors.text }]}>Protected on every trip</Text>
            <Text style={[styles.howBody, { color: colors.textSecondary }]}>
              Guests are verified, every trip has a signed agreement and check-in photos, and you can charge for fuel, kilometres, cleaning and late returns.
            </Text>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button label="List your ride" onPress={() => navigation.navigate('HostVinScreen')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  close: { paddingHorizontal: 20, marginBottom: 16 },
  scroll: { paddingHorizontal: 20, paddingBottom: 16, gap: 14 },
  art: { alignItems: 'center' },
  stepper: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperLabel: { fontFamily: fonts.heavy, fontSize: 16, flex: 1 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  days: { fontFamily: fonts.display, fontSize: 22, minWidth: 28, textAlign: 'center' },
  fine: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  section: { fontFamily: fonts.heavy, fontSize: 20, marginTop: 6 },
  how: { flexDirection: 'row', gap: 12 },
  howCopy: { flex: 1, gap: 2 },
  howTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  howBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  num: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: fonts.heavy, fontSize: 14, color: palette.teal },
  protect: { borderRadius: 18, padding: 14, flexDirection: 'row', gap: 10 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
