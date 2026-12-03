import { useEffect, useRef, useState } from 'react';
import { Image, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import VinScanArt from '../../components/illustrations/VinScanArt';
import Button from '../../components/ui/Button';
import { HostingKeyboardBar, HostingScroll } from '../../components/ui/HostingScroll';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import * as listingsApi from '../../services/listingsApi';
import { isValidVin, normalizeVin } from '../../utils/vinListingFlow';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';
import { useHostingListing } from './useHostingListing';

function foundLine(vehicle) {
  return [vehicle?.trim, vehicle?.driveType, vehicle?.engine || vehicle?.displacement].filter(Boolean).join(' · ');
}

export default function HostVinScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const listing = useHostingListing(route);
  const seeded = route.params?.vehicleData || listing?.vehicleData || null;
  const [vin, setVin] = useState(seeded?.vin || listing?.vin || '');
  const [vehicle, setVehicle] = useState(seeded);
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState('');
  const filled = useRef(false);

  useEffect(() => {
    const next = route.params?.vehicleData || listing?.vehicleData;
    if (!next?.vin || filled.current) return;
    filled.current = true;
    setVehicle(next);
    setVin(next.vin);
  }, [route.params?.vehicleData, listing]);

  const lookup = async (raw) => {
    const next = normalizeVin(raw || vin);
    setVin(next);
    setError('');
    if (!isValidVin(next)) {
      setError('VIN must be 17 characters, with no I, O, or Q.');
      setVehicle(null);
      return;
    }
    setLooking(true);
    try {
      const result = await listingsApi.decodeVin(next);
      if (result?.exists) {
        navigation.navigate('VINAlreadyExistsScreen');
        return;
      }
      const decoded = result?.vehicleData;
      if (!decoded?.make && !decoded?.model) {
        setError(result?.message || 'We could not find that VIN.');
        setVehicle(null);
        return;
      }
      const options = Array.isArray(decoded.fieldOptions?.trim) ? decoded.fieldOptions.trim.filter(Boolean) : [];
      const trim = options.length === 1 ? options[0] : '';
      setVehicle({ ...decoded, vin: next, trim });
    } catch (err) {
      setError(err?.message || 'Could not look up this VIN.');
    } finally {
      setLooking(false);
    }
  };

  const trimOptions = Array.isArray(vehicle?.fieldOptions?.trim) ? vehicle.fieldOptions.trim.filter(Boolean) : [];
  const needsTrim = trimOptions.length > 1 && !vehicle?.trim;

  const save = async (andContinue) => {
    const patch = {
      draftStep: 1,
      vin: vehicle?.vin || normalizeVin(vin),
      vehicleData: vehicle,
      title: vehicle ? [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ') : undefined,
    };
    const ok = await saveStep(patch, { screen: 'HostVinScreen' });
    if (ok && andContinue) navigation.navigate('HostRideDetailsScreen', { vehicleData: vehicle });
  };

  return (
    <HostingStep
      navigation={navigation}
      step={1}
      label="Your ride"
      patch={{ draftStep: 1, vin: normalizeVin(vin), vehicleData: vehicle }}
      resumeScreen="HostVinScreen"
      footer={(
        <Button label="Continue" disabled={!vehicle || needsTrim} loading={saving} onPress={() => save(true)} />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="Which ride is it?" subtitle="Scan the VIN and we fill in the year, make, model and trim." />
        <View style={styles.art}>
          <VinScanArt />
        </View>
        <Button
          label="Scan the VIN"
          variant="dark"
          icon={<Ionicons name="camera" size={18} color={palette.white} />}
          onPress={() => navigation.navigate('ScanVINScreen', { returnScreen: 'HostVinScreen' })}
        />
        <View style={styles.or}>
          <View style={[styles.line, { backgroundColor: colors.separator }]} />
          <Text style={[styles.orText, { color: colors.textSecondary }]}>or type it</Text>
          <View style={[styles.line, { backgroundColor: colors.separator }]} />
        </View>
        <TextField
          label="VIN (17 characters)"
          value={vin}
          autoCapitalize="characters"
          onChangeText={setVin}
          error={error}
          returnKeyType="done"
          inputAccessoryViewID="host-vin"
          testID="host-vin-field"
          accessibilityLabel="VIN (17 characters)"
          onSubmitEditing={() => {
            Keyboard.dismiss();
            lookup();
          }}
        />
        <HostingKeyboardBar nativeID="host-vin" />
        <Pressable onPress={() => lookup()} disabled={looking} style={styles.lookupRow}>
          <Text style={styles.lookup}>{looking ? 'Looking…' : 'Look up'}</Text>
        </Pressable>
        <Pressable onPress={() => navigation.navigate('WhereIsMyVINScreen')}>
          <Text style={styles.link}>Where do I find my VIN?</Text>
        </Pressable>
        {vehicle ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
            <Image source={require('../../assets/hosting/found-car.jpg')} style={styles.photo} />
            <View style={styles.cardCopy}>
              <Text style={[styles.year, { color: colors.text }]}>{[vehicle.year, vehicle.make].filter(Boolean).join(' ')}</Text>
              <Text style={[styles.model, { color: colors.text }]}>{vehicle.model}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{foundLine(vehicle)}</Text>
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{`VIN\n${vehicle.vin}`}</Text>
            </View>
            <View style={[styles.found, { backgroundColor: colors.tinted }]}>
              <Ionicons name="checkmark" size={14} color={palette.teal} />
              <Text style={styles.foundText}>Found</Text>
            </View>
          </View>
        ) : null}
        {trimOptions.length > 1 ? (
          <View style={styles.trims}>
            <Text style={[styles.trimTitle, { color: colors.text }]}>Which trim?</Text>
            <View style={styles.trimRow}>
              {[...trimOptions, 'Not sure'].map((option) => (
                <Chip
                  key={option}
                  label={option}
                  selected={vehicle?.trim === option}
                  onPress={() => setVehicle((current) => ({ ...current, trim: option }))}
                />
              ))}
            </View>
          </View>
        ) : null}
      </HostingScroll>
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  art: { alignItems: 'center', marginVertical: 4 },
  or: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  line: { flex: 1, height: 1 },
  orText: { fontFamily: fonts.semibold, fontSize: 14 },
  lookupRow: { alignItems: 'flex-end' },
  lookup: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal },
  link: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal },
  card: { borderWidth: 1, borderRadius: 20, padding: 12, flexDirection: 'row', gap: 12 },
  photo: { width: 72, height: 72, borderRadius: 12 },
  cardCopy: { flex: 1, gap: 2 },
  year: { fontFamily: fonts.heavy, fontSize: 16 },
  model: { fontFamily: fonts.display, fontSize: 22 },
  meta: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  found: { position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  foundText: { fontFamily: fonts.heavy, fontSize: 12, color: palette.teal },
  trims: { gap: 8 },
  trimTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  trimRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
