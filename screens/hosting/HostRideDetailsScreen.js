import { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle } from 'react-native-maps';
import Button from '../../components/ui/Button';
import { HostingKeyboardBar, HostingScroll } from '../../components/ui/HostingScroll';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { MAP_PROVIDER } from '../../utils/mapProvider';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';
import { useHostingListing } from './useHostingListing';

const TYPES = [
  ['Car', 'SEDAN', require('../../assets/hosting/type-car.png')],
  ['SUV', 'SUV', require('../../assets/hosting/type-suv.png')],
  ['Truck', 'TRUCK', require('../../assets/hosting/type-truck.png')],
  ['Van', 'VAN', require('../../assets/hosting/type-van.png')],
  ['RV', 'MOTORHOME', require('../../assets/hosting/type-rv.png')],
  ['Moped', 'MOTORCYCLE', require('../../assets/hosting/type-moped.png')],
];

const FUELS = [
  ['Gas', 'Gasoline'],
  ['Diesel', 'Diesel'],
  ['Hybrid', 'Hybrid'],
  ['Electric', 'Electricity'],
];

const COLOURS = [
  ['White', '#FFFFFF'],
  ['Black', '#17252A'],
  ['Grey', '#8E8E8E'],
  ['Silver', '#C0C0C0'],
  ['Blue', '#3B6FD8'],
  ['Red', '#C2412D'],
  ['Green', '#2E8B57'],
  ['Other', '#E2E5E5'],
];

const ODOMETER = ['0-50K km', '50K-100K km', '100K-150K km', '150K-200K km', '200K+ km'];

const WINNIPEG = { latitude: 49.8951, longitude: -97.1384 };

export default function HostRideDetailsScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { draft } = useListings();
  const { saveStep, saving } = useSaveListingStep();
  const saved = useHostingListing(route) || route.params?.listing;
  const vehicle = route.params?.vehicleData || saved?.vehicleData || draft.vehicleData || {};
  const [rideType, setRideType] = useState(saved?.vehicleType || draft.vehicleType || 'SUV');
  const [transmission, setTransmission] = useState(vehicle.transmission || 'Automatic');
  const [fuelType, setFuelType] = useState(vehicle.fuelType || 'Gasoline');
  const [color, setColor] = useState(vehicle.color || vehicle.colour || 'White');
  const [plate, setPlate] = useState(saved?.licensePlate || draft.licensePlate || '');
  const [odometer, setOdometer] = useState(vehicle.odometerReading || '50K-100K km');
  const [neverSalvage, setNeverSalvage] = useState(vehicle.salvageTitle === false);
  const [address, setAddress] = useState(saved?.pickupAddress || draft.pickupAddress || 'Winnipeg, MB');
  const addressRef = useRef(null);
  const seeded = useRef(false);

  useEffect(() => {
    const source = saved;
    const details = source?.vehicleData;
    if (!source || seeded.current) return;
    if (!source.licensePlate && !details && !source.pickupAddress && !source.vehicleType) return;
    seeded.current = true;
    if (source.vehicleType) setRideType(source.vehicleType);
    if (details?.transmission) setTransmission(details.transmission);
    if (details?.fuelType) setFuelType(details.fuelType);
    if (details?.color || details?.colour) setColor(details.color || details.colour);
    if (source.licensePlate) setPlate(String(source.licensePlate));
    if (details?.odometerReading) setOdometer(details.odometerReading);
    if (details?.salvageTitle === false) setNeverSalvage(true);
    if (source.pickupAddress) setAddress(source.pickupAddress);
  }, [saved]);

  const patch = () => ({
    draftStep: 1,
    vehicleType: rideType,
    licensePlate: plate,
    pickupAddress: address,
    city: draft.city || 'Winnipeg',
    latitude: draft.latitude || WINNIPEG.latitude,
    longitude: draft.longitude || WINNIPEG.longitude,
    vehicleData: {
      ...vehicle,
      transmission,
      fuelType,
      color,
      odometerReading: odometer,
      salvageTitle: !neverSalvage,
    },
  });

  const ready = plate.trim() && address.trim() && rideType && transmission && fuelType && color && odometer && neverSalvage;

  return (
    <HostingStep
      navigation={navigation}
      step={1}
      label="Your ride"
      patch={patch()}
      resumeScreen="HostRideDetailsScreen"
      footer={(
        <Button
          label="Continue"
          disabled={!ready}
          loading={saving}
          onPress={async () => {
            const ok = await saveStep({ ...patch(), draftStep: 2 }, { screen: 'HostRideDetailsScreen' });
            if (ok) navigation.navigate('HostPhotosScreen');
          }}
        />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="Tell us about it" subtitle="Guests filter by these, so get them right." />
        <Text style={[styles.label, { color: colors.text }]}>Type</Text>
        <View style={styles.types}>
          {TYPES.map(([label, value, icon]) => {
            const on = rideType === value;
            return (
              <Pressable key={value} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => setRideType(value)} style={[styles.type, { backgroundColor: on ? colors.tinted : colors.fill, borderColor: on ? palette.teal : 'transparent' }]}>
                <Image source={icon} style={styles.typeIcon} />
                <Text style={[styles.typeLabel, { color: colors.text }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.label, { color: colors.text }]}>Transmission</Text>
        <View style={[styles.segment, { backgroundColor: colors.fill }]}>
          {['Automatic', 'Manual'].map((item) => (
            <Pressable key={item} accessibilityRole="button" accessibilityLabel={item} accessibilityState={{ selected: transmission === item }} onPress={() => setTransmission(item)} style={[styles.segmentItem, transmission === item && { backgroundColor: palette.teal }]}>
              <Text style={[styles.segmentText, { color: transmission === item ? palette.white : colors.text }]}>{item}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.label, { color: colors.text }]}>Fuel</Text>
        <View style={styles.chips}>
          {FUELS.map(([label, value]) => (
            <Chip key={value} label={label} selected={fuelType === value} onPress={() => setFuelType(value)} />
          ))}
        </View>
        <Text style={[styles.label, { color: colors.text }]}>Colour</Text>
        <View style={styles.colours}>
          {COLOURS.map(([name, swatch]) => (
            <Pressable key={name} accessibilityRole="button" accessibilityLabel={`${name} colour`} accessibilityState={{ selected: color === name }} onPress={() => setColor(name)} style={styles.colour}>
              <View style={[styles.swatch, {
                backgroundColor: swatch,
                borderColor: color === name ? palette.teal : name === 'Black' && colors.background === palette.nightRoad ? '#E7EEEE' : colors.separator,
                borderWidth: color === name ? 2 : name === 'Black' && colors.background === palette.nightRoad ? 1.5 : 1,
              }]} />
              <Text style={[styles.colourName, { color: colors.textSecondary }]}>{name}</Text>
            </Pressable>
          ))}
        </View>
        <TextField
          label="Licence plate"
          value={plate}
          autoCapitalize="characters"
          onChangeText={setPlate}
          helper="Never shown to guests. It goes on the rental agreement."
          returnKeyType="next"
          blurOnSubmit={false}
          inputAccessoryViewID="host-details-plate"
          onSubmitEditing={() => addressRef.current?.focus()}
        />
        <HostingKeyboardBar nativeID="host-details-plate" onNext={() => addressRef.current?.focus()} />
        <Text style={[styles.label, { color: colors.text }]}>Odometer</Text>
        <View style={styles.chips}>
          {ODOMETER.map((item) => (
            <Chip key={item} label={item} selected={odometer === item} onPress={() => setOdometer(item)} />
          ))}
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityLabel="It has never had a salvage or rebuilt title." accessibilityState={{ checked: neverSalvage }} onPress={() => setNeverSalvage((value) => !value)} style={styles.checkRow}>
          <View style={[styles.box, { borderColor: palette.teal, backgroundColor: neverSalvage ? palette.teal : 'transparent' }]}>
            {neverSalvage ? <Text style={styles.tick}>✓</Text> : null}
          </View>
          <Text style={[styles.checkLabel, { color: colors.text }]}>It has never had a salvage or rebuilt title.</Text>
        </Pressable>
        {neverSalvage ? null : (
          <Text style={[styles.salvageNote, { color: colors.textSecondary }]}>
            Rides with a salvage or rebuilt title can't be listed right now.{' '}
            <Text style={styles.salvageLink} onPress={() => Linking.openURL('mailto:support@rentyourride.ca?subject=Salvage%20title').catch(() => {})}>
              Contact support
            </Text>
          </Text>
        )}
        <TextField
          label="Pickup address"
          value={address}
          onChangeText={setAddress}
          helper="Guests see the area until you accept."
          inputRef={addressRef}
          returnKeyType="done"
          inputAccessoryViewID="host-details-address"
        />
        <HostingKeyboardBar nativeID="host-details-address" />
        <View style={styles.mapWrap}>
          <MapView
            provider={MAP_PROVIDER}
            style={styles.map}
            region={{ ...WINNIPEG, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
            scrollEnabled={false}
            pitchEnabled={false}
            rotateEnabled={false}
          >
            <Circle center={WINNIPEG} radius={2500} fillColor="rgba(58,175,169,0.25)" strokeColor={palette.teal} />
          </MapView>
        </View>
      </HostingScroll>
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  label: { fontFamily: fonts.heavy, fontSize: 16, marginTop: 4 },
  types: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  type: { width: '31%', borderRadius: 16, borderWidth: 1.5, alignItems: 'center', paddingVertical: 10, gap: 4 },
  typeIcon: { width: 42, height: 28, resizeMode: 'contain' },
  typeLabel: { fontFamily: fonts.heavy, fontSize: 13 },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, borderRadius: 999, alignItems: 'center', paddingVertical: 10 },
  segmentText: { fontFamily: fonts.heavy, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colours: { flexDirection: 'row', justifyContent: 'space-between' },
  colour: { alignItems: 'center', flex: 1, gap: 4 },
  swatch: { width: 22, height: 22, borderRadius: 11 },
  colourName: { fontFamily: fonts.semibold, fontSize: 9 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  tick: { color: palette.white, fontFamily: fonts.heavy, fontSize: 14 },
  checkLabel: { flex: 1, fontFamily: fonts.semibold, fontSize: 15 },
  salvageNote: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  salvageLink: { fontFamily: fonts.heavy, color: palette.teal },
  mapWrap: { height: 160, borderRadius: 18, overflow: 'hidden' },
  map: { flex: 1 },
});
