import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import { NUMBER_PAD_ACCESSORY_ID } from '../components/ui/NumberPadAccessory';
import { STENCIL_XML } from '../components/trips/stencilXml';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import * as bookingsApi from '../services/bookingsApi';
import { patchBookingLifecycle } from '../services/bookingsApi';
import { hostPhotosBlockedReason } from '../utils/hostTripPhotos';

const FUELS = [
  { key: 'E', label: 'E' },
  { key: '1/4', label: '¼' },
  { key: '1/2', label: '½' },
  { key: '3/4', label: '¾' },
  { key: 'F', label: 'F' },
];

const CAR = [
  { key: 'front', title: 'Front', hint: 'Stand back until the whole front fits the outline.', image: require('../assets/stencils/stencil-front.png') },
  { key: 'driver', title: 'Driver side', hint: 'Step to the driver side and line up the wheels.', image: require('../assets/stencils/stencil-driver-side.png') },
  { key: 'rear', title: 'Rear', hint: 'Get the whole back, plate included.', image: require('../assets/stencils/stencil-rear.png') },
  { key: 'passenger', title: 'Passenger side', hint: 'Same as the driver side, from the other side.', image: require('../assets/stencils/stencil-passenger-side.png') },
  { key: 'seats', title: 'Front seats', hint: 'Open the driver door and capture the front seats.', image: require('../assets/stencils/stencil-front-seats.png') },
  { key: 'back', title: 'Back seats', hint: 'Open a back door and capture the whole back seat and floor.', xml: 'stencil-back-seats' },
  { key: 'fuel', title: 'Fuel gauge', hint: 'Turn the ignition on so the gauge shows, then pick the level below.', xml: 'stencil-fuel-gauge', after: 'fuel' },
  { key: 'odo', title: 'Odometer', hint: 'Fill the frame with the reading, then type it below.', xml: 'stencil-odometer', after: 'odo' },
];

// Same example photos PhotoShootScreen uses when the simulator camera has no input.
const SIM_EXAMPLES = [
  require('../assets/94264CB7-DE76-444D-9F33-01D22C2C5E07_1_105_c.jpeg'),
  require('../assets/A708FA82-C1DB-4EF0-9D25-44655A016CC7_1_105_c.jpeg'),
  require('../assets/C0882119-514C-43A9-916D-A3418A06CCD2_1_105_c.jpeg'),
  require('../assets/C41B6BB0-F9D8-469A-B2C0-75B8DDE54C78_1_105_c.jpeg'),
  require('../assets/717C1446-22EE-4B83-B91D-2BE2CE568663_1_105_c.jpeg'),
  require('../assets/9FA9F20E-2AF4-497F-9F61-3E2520D0671D_1_105_c.jpeg'),
];

function simulatorExample(stepIndex) {
  const asset = SIM_EXAMPLES[Math.abs(Number(stepIndex) || 0) % SIM_EXAMPLES.length];
  return Image.resolveAssetSource(asset);
}

const LICENCE = [
  { key: 'licFront', title: 'Licence · front', hint: 'Hold the front of your driver’s licence inside the frame. It’s matched to your verified ID.', xml: 'stencil-licence-front' },
  { key: 'licBack', title: 'Licence · back', hint: 'Flip it over and capture the back, barcode included.', xml: 'stencil-licence-back' },
];

export function stepsForFlow(flow) {
  if (flow === 'guestCheckIn') return [...CAR, ...LICENCE];
  return CAR;
}

function formatKm(digits) {
  if (!digits) return '';
  return Number(digits).toLocaleString('en-CA');
}

function Brackets() {
  return (
    <>
      <View style={[styles.bracket, styles.bracketTL]} />
      <View style={[styles.bracket, styles.bracketTR]} />
      <View style={[styles.bracket, styles.bracketBL]} />
      <View style={[styles.bracket, styles.bracketBR]} />
    </>
  );
}

export default function CheckInCamera({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const cameraRef = useRef(null);
  const odoInputRef = useRef(null);
  const odoFocusedForStep = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const flow = route?.params?.flow;
  const bookingId = route?.params?.bookingId;
  const steps = stepsForFlow(flow);
  const [index, setIndex] = useState(Number(route?.params?.step) || 0);
  const [photos, setPhotos] = useState([]);
  const [phase, setPhase] = useState(route?.params?.phase || 'camera');
  const [fuel, setFuel] = useState(route?.params?.fuel || null);
  const [odo, setOdo] = useState(route?.params?.odo || '');
  const [damage, setDamage] = useState('');
  const [extras, setExtras] = useState([]);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const step = steps[index];
  const shot = photos.find((item) => item.step === index);
  const reading = phase === 'fuel' || phase === 'odo';
  const readingReady = phase === 'fuel' ? Boolean(fuel) : Number(odo) > 0;

  // Focus the odometer field once when this step first appears — never on resume/re-render.
  useEffect(() => {
    if (phase !== 'odo') {
      odoFocusedForStep.current = false;
      return undefined;
    }
    if (odoFocusedForStep.current) return undefined;
    odoFocusedForStep.current = true;
    const timer = setTimeout(() => odoInputRef.current?.focus(), 80);
    return () => clearTimeout(timer);
  }, [phase, index]);

  // Leaving the app must not restore the number pad over Next.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'inactive' || next === 'background') {
        odoInputRef.current?.blur();
        Keyboard.dismiss();
      }
    });
    return () => sub.remove();
  }, []);

  const shoot = async () => {
    if (busy) return;
    const simulator = typeof __DEV__ !== 'undefined' && __DEV__ && Constants.isDevice !== true;
    if (!cameraRef.current && !simulator) return;
    setBusy(true);
    try {
      let photo = null;
      if (simulator) {
        photo = simulatorExample(adding ? SIM_EXAMPLES.length - 1 : index);
      } else {
        try {
          photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
        } catch (error) {
          photo = null;
        }
        if (!photo?.uri && typeof __DEV__ !== 'undefined' && __DEV__) {
          photo = Image.resolveAssetSource(require('../assets/icons/yellowCar.png'));
        }
      }
      if (!photo?.uri) {
        Alert.alert('Photo didn’t save', 'Take that photo again.');
        return;
      }
      let uri = photo.uri;
      if (bookingId) {
        try {
          const saved = await bookingsApi.uploadConditionPhoto(bookingId, { uri: photo.uri });
          uri = saved.uri;
        } catch (error) {
          Alert.alert('Photo didn’t save', error?.message || 'Take that photo again.');
          return;
        }
      }
      const entry = { step: adding ? `extra-${Date.now()}` : index, label: step?.title, uri, saved: Boolean(bookingId), extra: adding };
      if (adding) {
        setExtras((prev) => [...prev, entry]);
        setAdding(false);
        setPhase('done');
        return;
      }
      setPhotos((prev) => {
        const next = prev.filter((item) => item.step !== index);
        next.push(entry);
        return next.sort((a, b) => a.step - b.step);
      });
      if (step.after) setPhase(step.after);
      else if (index === steps.length - 1) setPhase('done');
      else setIndex((n) => n + 1);
    } finally {
      setBusy(false);
    }
  };

  const finishReading = () => {
    if (!readingReady) return;
    Keyboard.dismiss();
    odoInputRef.current?.blur();
    if (index === steps.length - 1) setPhase('done');
    else {
      setIndex((n) => n + 1);
      setPhase('camera');
    }
  };

  const redo = (stepIndex) => {
    setAdding(false);
    setIndex(stepIndex);
    setPhase('camera');
  };

  const submit = async () => {
    if (!bookingId) return;
    if (!fuel || !(Number(odo) > 0)) return;
    setBusy(true);
    try {
      const returnFlow = flow === 'guestCheckout' || flow === 'hostCheckout';
      if (!returnFlow && (flow === 'guestCheckIn' || flow === 'hostCheckIn')) {
        const current = await bookingsApi.getBooking(bookingId);
        if (current?.status === 'confirmed') await bookingsApi.checkinStart(bookingId);
      }
      const uploaded = [];
      for (const photo of [...photos, ...extras]) {
        try {
          const uri = photo.saved
            ? photo.uri
            : (await bookingsApi.uploadConditionPhoto(bookingId, { uri: photo.uri })).uri;
          if (!uri) throw new Error('The photo did not save. Take it again.');
          uploaded.push(uri);
        } catch (error) {
          if (typeof photo.step === 'number') {
            setIndex(photo.step);
            setPhase('camera');
          }
          Alert.alert('Photo didn’t save', error?.message || 'Take that photo again.');
          return;
        }
      }
      if (!uploaded.length) throw new Error('Take the check-in photos first');
      await bookingsApi.addConditionPhotos(bookingId, {
        phase: returnFlow ? 'post' : 'pre',
        uris: uploaded,
      });
      await bookingsApi.saveReadings(bookingId, {
        phase: returnFlow ? 'return' : 'check-in',
        fuel,
        odometerKm: Number(odo),
        photoCount: uploaded.length,
      });
      const noteKey = flow === 'guestCheckIn'
        ? 'guestCheckInDamageNotes'
        : flow === 'hostCheckIn'
          ? 'hostCheckInDamageNotes'
          : returnFlow && flow === 'guestCheckout'
            ? 'guestCheckoutDamageNotes'
            : 'hostCheckoutDamageNotes';
      if (damage.trim()) await patchBookingLifecycle(bookingId, { [noteKey]: damage.trim() });
      if (flow === 'guestCheckIn') {
        navigation.navigate('GuestRentalAgreementScreen', {
          bookingId,
          photoCount: uploaded.length,
          fuel,
        });
      } else if (flow === 'guestCheckout') {
        navigation.navigate('GuestCheckoutScreen', { bookingId });
      } else if (flow === 'hostCheckout') {
        navigation.replace('HostReturnInspectionScreen', { bookingId });
      } else if (flow === 'hostCheckIn') {
        navigation.popTo('HostBookingDetailsScreen', { bookingId });
      } else {
        navigation.navigate('GuestBookingDetailsScreen', { bookingId });
      }
    } catch (error) {
      if ((flow === 'hostCheckIn' || flow === 'hostCheckout') && /already locked/i.test(error?.message || '')) {
        const fresh = await bookingsApi.getBooking(bookingId).catch(() => null);
        Alert.alert(
          flow === 'hostCheckout' ? 'Return photos' : 'Check-in',
          hostPhotosBlockedReason(fresh, flow) || 'These photos can’t be changed any more.',
        );
        navigation.popTo('HostBookingDetailsScreen', { bookingId });
        return;
      }
      Alert.alert('Could not save photos', error?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  if ((phase === 'camera' || adding) && permission == null) {
    return <View style={[styles.camera, { paddingTop: insets.top }]} />;
  }

  if ((phase === 'camera' || adding) && !permission.granted) {
    const header = flow === 'guestCheckIn' || flow === 'hostCheckIn' ? 'Check-in photos' : 'Return photos';
    return (
      <View style={[styles.camera, { paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.top}>
          <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={12} style={styles.closeBtn}>
            <Text style={styles.close}>✕</Text>
          </Pressable>
          <Text style={styles.headerTitle}>{header}</Text>
          <View style={{ width: 40 }} />
        </View>
        <Text style={styles.permissionText}>Allow the camera so you can photograph the car.</Text>
        <Button label="Allow camera" onPress={requestPermission} />
      </View>
    );
  }

  if (phase === 'done' && !adding) {
    const fuelLabel = FUELS.find((item) => item.key === fuel)?.label || '';
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 20, gap: 14 }}>
        <Pressable accessibilityLabel="Close" onPress={() => navigation.goBack()} hitSlop={12} style={styles.doneClose}>
          <Text style={[styles.doneCloseLabel, { color: colors.text }]}>✕</Text>
        </Pressable>
        <Text style={[styles.doneTitle, { color: colors.text }]}>Photos done</Text>
        <Text style={[styles.summary, { color: colors.textSecondary }]}>
          Fuel {fuelLabel} · Odometer {formatKm(odo)} km
        </Text>
        <Text style={[styles.helper, { color: colors.textSecondary }]}>Spot a scratch or dent? Note it below.</Text>
        <View style={styles.grid}>
          {steps.map((item, itemIndex) => {
            const photo = photos.find((itemShot) => itemShot.step === itemIndex);
            return (
              <Pressable key={item.key} onPress={() => redo(itemIndex)} style={styles.cell}>
                {photo ? <Image source={{ uri: photo.uri }} style={styles.cellImage} /> : <View style={[styles.cellImage, { backgroundColor: colors.fill }]} />}
              </Pressable>
            );
          })}
          {extras.map((photo) => (
            <Image key={photo.uri} source={{ uri: photo.uri }} style={styles.cellImage} />
          ))}
          <Pressable onPress={() => { setAdding(true); setPhase('camera'); }} style={[styles.cell, styles.add, { borderColor: palette.yellow }]}>
            <Text style={styles.addLabel}>+</Text>
          </Pressable>
        </View>
        <Text style={[styles.noteLabel, { color: colors.textSecondary }]}>Existing damage</Text>
        <TextInput
          value={damage}
          onChangeText={setDamage}
          placeholder="Small scratch on the rear bumper…"
          placeholderTextColor={colors.textTertiary}
          style={[styles.damage, { color: colors.text, borderColor: colors.separator, backgroundColor: colors.surface }]}
          multiline
        />
        <Text style={[styles.helper, { color: colors.textSecondary }]}>Tap + to add a close-up of anything you note.</Text>
        <Button
          label={flow === 'guestCheckIn' ? 'Next: sign the agreement' : flow === 'guestCheckout' ? 'Next: end the trip' : 'Save photos'}
          loading={busy}
          onPress={submit}
        />
      </ScrollView>
    );
  }

  const header = flow === 'guestCheckIn' || flow === 'hostCheckIn' ? 'Check-in photos' : 'Return photos';

  return (
    <KeyboardAvoidingView
      style={styles.camera}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      {!reading ? <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" /> : null}
      <Pressable
        style={[styles.overlay, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}
        onPress={Keyboard.dismiss}
        accessible={false}
      >
        <View style={styles.top}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.closeBtn}><Text style={styles.close}>✕</Text></Pressable>
          <Text style={styles.headerTitle}>{header}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.squares}>
          {steps.map((item, itemIndex) => {
            const done = itemIndex < index;
            const current = itemIndex === index;
            return (
              <View key={item.key} style={[styles.square, done && styles.squareDone, current && styles.squareNow]}>
                {done ? <Ionicons name="checkmark" size={14} color={palette.white} /> : null}
              </View>
            );
          })}
        </View>
        <Text style={styles.kicker}>PHOTO {index + 1} OF {steps.length}</Text>
        <Text style={styles.stepTitle}>{step.title}</Text>
        <Text style={styles.hint}>{step.hint}</Text>
        <View style={styles.frame} pointerEvents="box-none">
          {shot && reading ? (
            <Image source={{ uri: shot.uri }} style={styles.photo} resizeMode="cover" />
          ) : step.image ? (
            <Image source={step.image} style={styles.stencilImage} resizeMode="contain" />
          ) : (
            <SvgXml xml={STENCIL_XML[step.xml]} width={239} height={144} />
          )}
          <Brackets />
        </View>
        {phase === 'fuel' ? (
          <View style={styles.chips}>
            {FUELS.map((item) => (
              <Pressable key={item.key} onPress={() => setFuel(item.key)} style={[styles.chip, fuel === item.key && styles.chipOn]}>
                <Text style={[styles.chipLabel, fuel === item.key && styles.chipLabelOn]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {phase === 'odo' ? (
          <View style={styles.odoRow}>
            <TextInput
              ref={odoInputRef}
              value={formatKm(odo)}
              onChangeText={(value) => setOdo(value.replace(/[^0-9]/g, '').replace(/^0+(?=\d)/, ''))}
              keyboardType="number-pad"
              inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
              placeholder="Reading … km"
              placeholderTextColor="rgba(254,255,255,0.55)"
              style={styles.odo}
              autoFocus={false}
              blurOnSubmit
            />
          </View>
        ) : null}
        <View style={styles.shutterRow}>
          <View style={{ width: 64 }} />
          {reading ? (
            <Pressable
              onPress={finishReading}
              disabled={!readingReady}
              style={[styles.next, !readingReady && styles.nextOff]}
              accessibilityState={{ disabled: !readingReady }}
            >
              <Text style={styles.nextLabel}>Next</Text>
            </Pressable>
          ) : (
            <Pressable onPress={shoot} style={styles.shutter} disabled={busy} testID="checkin-shutter" accessibilityLabel="Take photo">
              {busy ? <ActivityIndicator color={palette.nightRoad} /> : null}
            </Pressable>
          )}
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              if (index > 0) redo(index - 1);
            }}
          >
            <Text style={styles.redo}>Redo</Text>
          </Pressable>
        </View>
      </Pressable>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: palette.nightRoad },
  overlay: { flex: 1, paddingHorizontal: 16 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(254,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  close: { color: palette.white, fontSize: 18 },
  headerTitle: { color: palette.white, fontFamily: fonts.heavy, fontSize: 16 },
  squares: { flexDirection: 'row', gap: 4, marginTop: 12 },
  square: { flex: 1, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center' },
  squareDone: { backgroundColor: palette.teal, borderColor: palette.teal },
  squareNow: { borderColor: palette.yellow },
  kicker: { color: palette.yellow, fontFamily: fonts.heavy, fontSize: 13, letterSpacing: 1.2, marginTop: 14 },
  stepTitle: { color: palette.white, fontFamily: fonts.display, fontSize: 28, lineHeight: 32, marginTop: 2 },
  hint: { color: palette.white, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, marginTop: 4 },
  frame: {
    width: 342,
    height: 260,
    alignSelf: 'center',
    marginTop: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  stencilImage: { width: 239, height: 180 },
  photo: { ...StyleSheet.absoluteFillObject },
  bracket: { position: 'absolute', width: 22, height: 22, borderColor: palette.yellow },
  bracketTL: { top: 10, left: 10, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 8 },
  bracketTR: { top: 10, right: 10, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 8 },
  bracketBL: { bottom: 10, left: 10, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 8 },
  bracketBR: { bottom: 10, right: 10, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 8 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 12 },
  chip: { flex: 1, height: 44, borderRadius: radius.button, backgroundColor: 'rgba(254,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: palette.yellow },
  chipLabel: { color: palette.white, fontFamily: fonts.heavy, fontSize: 18 },
  chipLabelOn: { color: palette.nightRoad },
  odoRow: { marginTop: 12 },
  odo: { height: 52, borderRadius: 16, backgroundColor: 'rgba(254,255,255,0.14)', paddingHorizontal: 16, fontFamily: fonts.display, fontSize: 22, color: palette.white },
  shutterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 12 },
  shutter: { width: 74, height: 74, borderRadius: 37, backgroundColor: palette.white, borderWidth: 4, borderColor: 'rgba(255,255,255,0.45)', alignItems: 'center', justifyContent: 'center' },
  next: { minWidth: 120, height: 52, paddingHorizontal: 22, borderRadius: radius.button, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  nextOff: { opacity: 0.4 },
  nextLabel: { fontFamily: fonts.heavy, fontSize: 16, color: palette.nightRoad },
  redo: { color: palette.white, fontFamily: fonts.heavy, width: 64, textAlign: 'right' },
  permission: { flex: 1, padding: 24, gap: 16, backgroundColor: palette.nightRoad },
  permissionText: { color: palette.white, fontFamily: fonts.semibold, fontSize: 16 },
  doneClose: { alignSelf: 'flex-start', width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  doneCloseLabel: { fontSize: 22, fontFamily: fonts.heavy },
  doneTitle: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, textAlign: 'center' },
  summary: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  helper: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '22.5%', aspectRatio: 1, borderRadius: 14, overflow: 'hidden' },
  cellImage: { width: '100%', height: '100%' },
  add: { borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  addLabel: { color: palette.yellow, fontSize: 28, fontFamily: fonts.heavy },
  noteLabel: { fontFamily: fonts.heavy, fontSize: 13, alignSelf: 'flex-start' },
  damage: { minHeight: 72, borderRadius: 16, borderWidth: 1.5, padding: 12, fontFamily: fonts.semibold, fontSize: 15 },
});
