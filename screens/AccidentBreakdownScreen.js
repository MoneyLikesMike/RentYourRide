import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Linking } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import { palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { COMPANY_PHONE_DISPLAY, COMPANY_PHONE_TEL } from '../constants/companyContact';

const STEPS = [
  {
    title: 'Get somewhere safe',
    detail: 'Pull over if you can, turn on your hazard lights and stay out of traffic.',
  },
  {
    title: 'Take photos',
    detail:
      "The car, the other vehicle, plates and the scene. Get the other driver's name, phone and insurance.",
  },
  {
    title: 'Call us',
    detail: "We'll help you sort out the next steps and let the host know.",
  },
  {
    title: 'Report it in the app',
    detail: 'Add the photos to your trip so everything is in one place.',
  },
];

export default function AccidentBreakdownScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const bookingId = route.params?.bookingId;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader icon="close" onBack={() => navigation.goBack()} accessibilityLabel="Close" />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 120 }]}>
        <Text style={[type.screenTitleCompact, { color: colors.text }]}>Accident or breakdown</Text>
        <Text style={[type.subtitle, { color: colors.textSecondary }]}>
          Take a breath. Here&apos;s what to do.
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => Linking.openURL('tel:911')}
          style={[styles.emergency, { backgroundColor: palette.error }]}
        >
          <Ionicons name="call" size={22} color={palette.white} />
          <View style={styles.emergencyText}>
            <Text style={[type.buttonSmall, { color: palette.white }]}>Call 911</Text>
            <Text style={[type.helper, { color: palette.white, opacity: 0.9 }]}>
              If anyone is hurt or you&apos;re not safe
            </Text>
          </View>
        </Pressable>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          {STEPS.map((step, index) => (
            <View key={step.title} style={[styles.step, index > 0 && { marginTop: 16 }]}>
              <View style={[styles.stepNum, { backgroundColor: colors.dark }]}>
                <Text style={[type.buttonSmall, { color: colors.onDark }]}>{index + 1}</Text>
              </View>
              <View style={styles.stepBody}>
                <Text style={[type.buttonSmall, { color: colors.text }]}>{step.title}</Text>
                <Text style={[type.helper, { color: colors.textSecondary }]}>{step.detail}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.bottomInset) }]}>
        <Button
          label={`Call Rent Your Ride · ${COMPANY_PHONE_DISPLAY}`}
          variant="dark"
          icon={<Ionicons name="call-outline" size={18} color={palette.white} />}
          onPress={() => Linking.openURL(COMPANY_PHONE_TEL)}
        />
        <Button
          label="Report damage"
          variant="secondary"
          icon={<Ionicons name="camera-outline" size={18} color={colors.text} />}
          onPress={() =>
            bookingId
              ? navigation.navigate('GuestVehicleConditionPhotosScreen', { bookingId })
              : navigation.navigate('MessageUsScreen', { prefilledTopic: 'A trip' })
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 4, gap: spacing.sectionGap },
  emergency: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.card,
    padding: 16,
  },
  emergencyText: { flex: 1, gap: 2 },
  card: { borderRadius: radius.card, padding: 18 },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBody: { flex: 1, gap: 4 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
    gap: spacing.buttonGap,
  },
});