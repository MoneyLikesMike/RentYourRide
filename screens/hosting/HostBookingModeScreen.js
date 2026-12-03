import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { HostingStep, ScreenTitle } from './hostingSteps';
import { useHostingListing } from './useHostingListing';

export default function HostBookingModeScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const listing = useHostingListing(route);
  const [instant, setInstant] = useState(listing?.instantBooking === true);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    if (!listing || seeded) return;
    setInstant(listing.instantBooking === true);
    setSeeded(true);
  }, [listing, seeded]);

  const patch = { draftStep: 8, instantBooking: instant };

  return (
    <HostingStep
      navigation={navigation}
      step={7}
      label="How guests book"
      patch={patch}
      resumeScreen="HostBookingModeScreen"
      footer={(
        <Button
          label="Continue"
          loading={saving}
          onPress={async () => {
            const ok = await saveStep(patch, { screen: 'HostBookingModeScreen' });
            if (!ok) return;
            const parent = navigation.getParent?.();
            const params = { inListing: true, listingId: listing?.id };
            if (parent?.navigate) parent.navigate('GetPaidStack', { screen: 'GetPaidLandingScreen', params });
          }}
        />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="How guests book" subtitle="You can change this any time." />
        <Choice
          colors={colors}
          selected={instant}
          onPress={() => setInstant(true)}
          icon="flash"
          title="Instant book"
          chip="Most trips"
          points={[
            "Guests book straight away. You don't have to reply.",
            'Only for your open dates and inside your hours, notice and trip-length rules.',
            'Rides with instant book usually get about twice as many trips.',
          ]}
        />
        <Choice
          colors={colors}
          selected={!instant}
          onPress={() => setInstant(false)}
          icon="chatbubble-ellipses"
          title="Approve each request"
          chip="You decide on every trip"
          points={[
            "You get a request with the guest's profile and reviews.",
            "You have 8 hours to accept or decline. If you don't reply, it's cancelled.",
            "The guest isn't charged until you accept.",
          ]}
        />
        <View style={[styles.note, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.read, { color: colors.text }]}>Every guest is verified either way</Text>
        </View>
        <Text style={[styles.agreement, { color: colors.textSecondary }]}>
          {instant
            ? 'With instant book on, you agree to the rental agreement for every instant booking.'
            : 'Accepting a request means you agree to the rental agreement for that trip.'}
        </Text>
      </HostingScroll>
    </HostingStep>
  );
}

function Choice({ colors, selected, onPress, icon, title, chip, points }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.card, { borderColor: selected ? palette.teal : colors.separator, backgroundColor: colors.surface }]}
    >
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={22} color={palette.teal} />
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        <View style={[styles.radio, { borderColor: selected ? palette.teal : colors.separator }]}>
          {selected ? <View style={styles.radioDot} /> : null}
        </View>
      </View>
      <Text style={[styles.chip, { backgroundColor: palette.yellow, color: colors.text }]}>{chip}</Text>
      {points.map((point) => (
        <Text key={point} style={[styles.point, { color: colors.textSecondary }]}>{point}</Text>
      ))}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  card: { borderWidth: 2, borderRadius: 18, padding: 14, gap: 8 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: fonts.heavy, fontSize: 17, flex: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: palette.teal },
  chip: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontFamily: fonts.heavy, fontSize: 12 },
  point: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  note: { borderRadius: 16, padding: 14 },
  read: { fontFamily: fonts.heavy, fontSize: 16 },
  agreement: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
});
