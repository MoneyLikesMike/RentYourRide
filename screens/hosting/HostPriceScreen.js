import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import EarnLine from '../../components/ui/EarnLine';
import { HostingKeyboardBar, HostingScroll } from '../../components/ui/HostingScroll';
import MoneyField from '../../components/ui/MoneyField';
import SmartPriceArt from '../../components/illustrations/SmartPriceArt';
import SwitchRow from '../../components/ui/SwitchRow';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import * as listingsApi from '../../services/listingsApi';
import { weekPrices } from '../../utils/smartWeek';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';
import { useHostingListing } from './useHostingListing';

const KM = ['100', '200', '300', '400'];

function DiscountRow({ colors, title, detail, value }) {
  return (
    <View style={styles.discount}>
      <View style={styles.discountCopy}>
        <Text style={[styles.read, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.help, { color: colors.textSecondary }]}>{detail}</Text>
      </View>
      <View style={[styles.pill, { backgroundColor: colors.fill }]}>
        <Text style={[styles.read, { color: colors.text }]}>{value}</Text>
      </View>
    </View>
  );
}

function money(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
}

function smartDay(rateBase, applyBelow, below, demand, min, max) {
  const raw = (applyBelow ? rateBase * (1 - below / 100) : rateBase) * demand;
  return Math.round(Math.min(max, Math.max(min, raw)));
}

function keptDiscount(current, floor, belowPct) {
  const value = Number(current);
  if (!Number.isFinite(value) || value <= floor) return floor;
  if (value === belowPct) return floor;
  return value;
}

export default function HostPriceScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const listing = useHostingListing(route);
  const saved = listing?.smartPricing;
  const [smart, setSmart] = useState(saved ? saved.enabled !== false : true);
  const [below, setBelow] = useState(saved?.belowPct || 10);
  const [minDaily, setMinDaily] = useState(saved?.minDaily ? money(saved.minDaily) : '');
  const [maxDaily, setMaxDaily] = useState(saved?.maxDaily ? money(saved.maxDaily) : '');
  const [minDraft, setMinDraft] = useState(null);
  const [maxDraft, setMaxDraft] = useState(null);
  const [daily, setDaily] = useState(money(listing?.pricePerDay || 59));
  const [km, setKm] = useState(String(listing?.dailyKm || '200').replace(/[^\d]/g, '') || '200');
  const [extraKm, setExtraKm] = useState(money(listing?.extras?.kmOverageFee ?? 0.25));
  const [weekly, setWeekly] = useState(money(listing?.weeklyDiscount || 10));
  const [monthly, setMonthly] = useState(money(listing?.monthlyDiscount || 10));
  const [suggestion, setSuggestion] = useState(null);
  const minRef = useRef(null);
  const maxRef = useRef(null);
  const dailyRef = useRef(null);
  const weeklyRef = useRef(null);
  const monthlyRef = useRef(null);
  const extraRef = useRef(null);

  useFocusEffect(useCallback(() => {
    const pct = saved?.belowPct;
    if (pct === 5 || pct === 10 || pct === 15) setBelow(pct);
  }, [saved?.belowPct]));

  useEffect(() => {
    if (minDraft == null && saved?.minDaily) setMinDaily(money(saved.minDaily));
    if (maxDraft == null && saved?.maxDaily) setMaxDaily(money(saved.maxDaily));
  }, [saved?.minDaily, saved?.maxDaily, minDraft, maxDraft]);

  useEffect(() => {
    const city = listing?.city || 'Winnipeg';
    const vehicleType = listing?.vehicleType || 'SUV';
    const year = listing?.vehicleData?.year;
    listingsApi.suggestSmartPrice({ city, vehicleType, year, price: listing?.pricePerDay || 59 })
      .then(setSuggestion)
      .catch(() => {});
  }, [listing?.id, listing?.city, listing?.vehicleType, listing?.pricePerDay]);

  const hostDaily = Number(daily) || Number(listing?.pricePerDay) || 40;
  const applyBelow = suggestion?.applyBelow === true;
  const rateBase = suggestion?.rateBase || hostDaily;
  const min = Number(minDaily) || Math.round(rateBase * 0.75);
  const max = Number(maxDaily) || Math.round(rateBase * 1.5);
  const week = weekPrices({ rateBase, applyBelow, below, min, max });
  const low = Math.min(...week.map((day) => day.price));
  const high = Math.max(...week.map((day) => day.price));
  const you = smartDay(rateBase, applyBelow, below, 1, min, max);
  const weeklyShown = keptDiscount(listing?.weeklyDiscount, 10, below);
  const monthlyShown = keptDiscount(listing?.monthlyDiscount, 25, below);
  const guestLow = smart ? low : Number(daily) || 0;
  const guestHigh = smart ? high : Number(daily) || 0;

  const patch = {
    draftStep: 5,
    pricePerDay: smart ? rateBase : Number(daily) || 40,
    smartPricing: smart ? { enabled: true, belowPct: below, minDaily: min, maxDaily: max } : { enabled: false, belowPct: below, minDaily: min, maxDaily: max },
    weeklyDiscount: smart ? weeklyShown : Number(weekly) || 0,
    monthlyDiscount: smart ? monthlyShown : Number(monthly) || 0,
    dailyKm: `${km} km/day`,
    extras: { kmOverageFee: Number(extraKm) || 0 },
  };

  return (
    <HostingStep
      navigation={navigation}
      step={4}
      label="Price"
      patch={patch}
      resumeScreen="HostPriceScreen"
      footer={<Button label="Continue" loading={saving} onPress={async () => { const ok = await saveStep(patch, { screen: 'HostPriceScreen' }); if (ok) navigation.navigate('HostExtrasScreen'); }} />}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="Set your price" subtitle="Smart pricing stays under the rental agencies, inside the limits you set." />
        <SwitchRow
          title="Smart pricing"
          detail={`Stays below the big rental agencies in ${listing?.city || 'Winnipeg'}`}
          value={smart}
          onValueChange={setSmart}
          switchLabel="Smart pricing switch"
          icon={<Ionicons name="pricetag" size={22} color={palette.teal} />}
        >
          {suggestion?.bars?.length ? (
            <View>
              {suggestion.barTitle ? <Text style={[styles.help, { color: colors.textSecondary }]}>{suggestion.barTitle}</Text> : null}
              <SmartPriceArt
                agencies={suggestion.bars}
                you={you}
                chip={applyBelow
                  ? (suggestion.basis === 'comparables'
                    ? `${below}% below the rental counter estimate`
                    : `${below}% below`)
                  : ''}
              />
            </View>
          ) : (
            <Text style={[styles.help, { color: colors.textSecondary }]}>{suggestion?.message || 'Similar rides load in a moment.'}</Text>
          )}
          <Text style={[styles.week, { color: colors.text }]}>{`Your price this week $${low} – $${high}`}</Text>
          <Pressable accessibilityLabel="How it works" onPress={() => navigation.navigate('HostSmartPriceScreen', { below, suggestion, minDaily: min, maxDaily: max, rateBase, applyBelow, weeklyShown, monthlyShown })}>
            <Text style={styles.link}>How it works</Text>
          </Pressable>
          <View style={styles.limits}>
            <View style={styles.limit}>
              <MoneyField label="Never below" value={minDraft ?? (minDaily || money(min))} onChangeText={(text) => { setMinDraft(text); setMinDaily(text); }} inputRef={minRef} accessoryID="price-min" />
            </View>
            <View style={styles.limit}>
              <MoneyField label="Never above" value={maxDraft ?? (maxDaily || money(max))} onChangeText={(text) => { setMaxDraft(text); setMaxDaily(text); }} inputRef={maxRef} accessoryID="price-max" />
            </View>
          </View>
        </SwitchRow>
        {smart ? null : (
          <View style={styles.block}>
            <MoneyField label="Daily price" value={daily} onChangeText={setDaily} inputRef={dailyRef} accessoryID="price-daily" />
            <Text style={[styles.help, { color: colors.textSecondary }]}>
              {suggestion?.basis === 'comparables'
                ? `Similar rides near you: $${suggestion.rydComparable.low} – $${suggestion.rydComparable.high}.`
                : suggestion?.message || 'Similar rides load in a moment.'}
            </Text>
          </View>
        )}
        <Text style={[styles.section, { color: colors.text }]}>Longer trips cost less</Text>
        {smart ? (
          <DiscountRow colors={colors} title="Weekly · 7+ days" detail="For trips of 7 days or more" value={`${weeklyShown}%`} />
        ) : <MoneyField label="Weekly discount" value={weekly} onChangeText={setWeekly} suffix="%" inputRef={weeklyRef} accessoryID="price-weekly" />}
        {smart ? (
          <DiscountRow colors={colors} title="Monthly · 30+ days" detail="For trips of 30 days or more" value={`${monthlyShown}%`} />
        ) : <MoneyField label="Monthly discount" value={monthly} onChangeText={setMonthly} suffix="%" inputRef={monthlyRef} accessoryID="price-monthly" />}
        <Text style={[styles.section, { color: colors.text }]}>Kilometres</Text>
        <View style={styles.chips}>
          {KM.map((item) => (
            <Chip key={item} label={`${item} km`} selected={km === item} onPress={() => setKm(item)} />
          ))}
        </View>
        <MoneyField label="Each extra kilometre" value={extraKm} onChangeText={setExtraKm} inputRef={extraRef} accessoryID="price-extra" />
        <EarnLine
          guests={guestLow === guestHigh ? `$${money(guestLow)} / day` : `$${guestLow} – $${guestHigh} / day`}
          guestsDetail="Plus the 10% trip fee"
          earn={guestLow === guestHigh ? `$${money(guestLow * 0.75)} / day` : `$${money(guestLow * 0.75)} – $${money(guestHigh * 0.75)} / day`}
          earnDetail="After the 25% Rent Your Ride fee"
        />
      </HostingScroll>
      <HostingKeyboardBar nativeID="price-min" onNext={() => maxRef.current?.focus()} />
      <HostingKeyboardBar nativeID="price-max" onNext={() => (smart ? extraRef : dailyRef).current?.focus()} />
      <HostingKeyboardBar nativeID="price-daily" onNext={() => weeklyRef.current?.focus()} />
      <HostingKeyboardBar nativeID="price-weekly" onNext={() => monthlyRef.current?.focus()} />
      <HostingKeyboardBar nativeID="price-monthly" onNext={() => extraRef.current?.focus()} />
      <HostingKeyboardBar nativeID="price-extra" />
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  week: { fontFamily: fonts.heavy, fontSize: 16 },
  link: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal },
  section: { fontFamily: fonts.heavy, fontSize: 18, marginTop: 8 },
  help: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  read: { fontFamily: fonts.heavy, fontSize: 16 },
  limits: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  limit: { flex: 1, minHeight: 58 },
  discount: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  discountCopy: { flex: 1, gap: 2 },
  pill: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  block: { gap: 8 },
});
