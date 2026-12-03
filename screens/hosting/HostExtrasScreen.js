import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import MoneyField from '../../components/ui/MoneyField';
import SwitchRow from '../../components/ui/SwitchRow';
import { fonts, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';
import { useHostingListing } from './useHostingListing';

const RADII = [5, 10, 15, 25];

function money(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(fallback);
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
}

function enabledPrice(block, fallback) {
  if (block && typeof block === 'object') {
    const price = Number(block.price);
    return {
      on: block.enabled !== false && price > 0,
      price: price > 0 ? money(block.price, fallback) : String(fallback),
    };
  }
  return { on: false, price: String(fallback) };
}

export default function HostExtrasScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const listing = useHostingListing(route);
  const [seeded, setSeeded] = useState(false);
  const [deliveryOn, setDeliveryOn] = useState(false);
  const [deliveryPrice, setDeliveryPrice] = useState('30');
  const [radius, setRadius] = useState(15);
  const [fuelOn, setFuelOn] = useState(false);
  const [fuelPrice, setFuelPrice] = useState('80');
  const [kmOn, setKmOn] = useState(false);
  const [kmPrice, setKmPrice] = useState('150');
  const [cleanOn, setCleanOn] = useState(false);
  const [cleanPrice, setCleanPrice] = useState('50');

  useEffect(() => {
    if (!listing || seeded) return;
    const delivery = listing.deliveryEnabled != null
      ? listing.deliveryEnabled === true
      : Number(listing.deliveryPrice) > 0;
    setDeliveryOn(delivery);
    setDeliveryPrice(Number(listing.deliveryPrice) > 0 ? money(listing.deliveryPrice, 30) : '30');
    setRadius(Number(listing.deliveryRadiusKm) || 15);
    const fuel = enabledPrice(listing.extras?.fuel, 80);
    const clean = enabledPrice(listing.extras?.cleaning, 50);
    const unlimited = enabledPrice(listing.extras?.unlimitedKm, 150);
    setFuelOn(fuel.on);
    setFuelPrice(fuel.price);
    setCleanOn(clean.on);
    setCleanPrice(clean.price);
    setKmOn(unlimited.on);
    setKmPrice(unlimited.price);
    setSeeded(true);
  }, [listing, seeded]);

  const patch = {
    draftStep: 6,
    deliveryEnabled: deliveryOn,
    deliveryPrice: deliveryOn ? Number(deliveryPrice) || 0 : 0,
    deliveryRadiusKm: radius,
    extras: {
      ...(listing?.extras || {}),
      fuel: { enabled: fuelOn, price: Number(fuelPrice) || 0 },
      cleaning: { enabled: cleanOn, price: Number(cleanPrice) || 0 },
      unlimitedKm: { enabled: kmOn, price: Number(kmPrice) || 0 },
    },
  };

  return (
    <HostingStep
      navigation={navigation}
      step={5}
      label="Extras and delivery"
      patch={patch}
      resumeScreen="HostExtrasScreen"
      footer={(
        <Button
          label="Continue"
          loading={saving}
          onPress={async () => {
            const ok = await saveStep(patch, { screen: 'HostExtrasScreen' });
            if (ok) navigation.navigate('HostHoursScreen');
          }}
        />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="Extras and delivery" subtitle="Guests pay you the full price of each extra they choose." />
        <SwitchRow
          title="Delivery"
          detail="You bring it to the guest and pick it up after"
          value={deliveryOn}
          onValueChange={(on) => {
            setDeliveryOn(on);
            if (on && !(Number(deliveryPrice) > 0)) setDeliveryPrice('30');
          }}
          icon={<Image source={require('../../assets/icons/shorttrip.png')} style={styles.icon} />}
        >
          <View style={styles.strip}>
            {['Drop-off', 'The trip', 'Pickup'].map((label, index) => (
              <View key={label} style={styles.stripItem}>
                <Text style={[styles.stripLabel, { color: colors.text }]}>{label}</Text>
                <Text style={[styles.stripHint, { color: colors.textSecondary }]}>
                  {index === 0 ? 'At the start' : index === 2 ? 'At the end' : 'They drive'}
                </Text>
                {index < 2 ? <Text style={[styles.arrow, { color: colors.textTertiary }]}>→</Text> : null}
              </View>
            ))}
          </View>
          <MoneyField label="Delivery price, both ways" value={deliveryPrice} onChangeText={setDeliveryPrice} help="One price covers drop-off and pickup." />
          <Text style={[styles.read, { color: colors.text }]}>How far you'll go</Text>
          <View style={styles.chips}>
            {RADII.map((item) => (
              <Chip key={item} label={`${item} km`} selected={radius === item} onPress={() => setRadius(item)} />
            ))}
          </View>
          <Text style={[styles.help, { color: colors.textSecondary }]}>Guests enter the address at checkout. You can decline a trip that is farther than this.</Text>
        </SwitchRow>
        <SwitchRow
          title="Prepaid fuel"
          detail="Guests return it at any fuel level"
          value={fuelOn}
          onValueChange={(on) => {
            setFuelOn(on);
            if (on && !(Number(fuelPrice) > 0)) setFuelPrice('80');
          }}
          icon={<Image source={require('../../assets/icons/fuel.png')} style={styles.icon} />}
        >
          <Text style={[styles.help, { color: colors.textSecondary }]}>Guests don't stop for fuel on the way back. You fill it after, and this price is what a full tank costs. We also use it when a guest without prepaid fuel returns it low.</Text>
          <MoneyField label="Prepaid fuel price" value={fuelPrice} onChangeText={setFuelPrice} />
        </SwitchRow>
        <SwitchRow
          title="Unlimited kilometres"
          detail="No daily kilometre limit for the guest"
          value={kmOn}
          onValueChange={(on) => {
            setKmOn(on);
            if (on && !(Number(kmPrice) > 0)) setKmPrice('150');
          }}
          icon={<Image source={require('../../assets/icons/road.png')} style={styles.icon} />}
        >
          <Text style={[styles.help, { color: colors.textSecondary }]}>
            {`Without it, guests get ${listing?.dailyKm || '200 km/day'} and then pay for each extra kilometre.`}
          </Text>
          <MoneyField label="Unlimited kilometres price" value={kmPrice} onChangeText={setKmPrice} />
        </SwitchRow>
        <SwitchRow
          title="Prepaid cleaning"
          detail="Guests can skip cleaning before return"
          value={cleanOn}
          onValueChange={(on) => {
            setCleanOn(on);
            if (on && !(Number(cleanPrice) > 0)) setCleanPrice('50');
          }}
          icon={<Image source={require('../../assets/icons/cleanCar.png')} style={styles.icon} />}
        >
          <Text style={[styles.help, { color: colors.textSecondary }]}>You clean it after the trip. The guest pays this instead of washing it themselves.</Text>
          <MoneyField label="Prepaid cleaning price" value={cleanPrice} onChangeText={setCleanPrice} />
        </SwitchRow>
      </HostingScroll>
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 16 },
  strip: { flexDirection: 'row', gap: 8 },
  stripItem: { flex: 1, gap: 2 },
  stripLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  stripHint: { fontFamily: fonts.regular, fontSize: 12 },
  arrow: { position: 'absolute', right: -2, top: 0, fontSize: 14 },
  read: { fontFamily: fonts.heavy, fontSize: 15 },
  help: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  icon: { width: 26, height: 26, resizeMode: 'contain' },
});
