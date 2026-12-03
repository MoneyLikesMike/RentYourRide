import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import SmartPriceArt from '../../components/illustrations/SmartPriceArt';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';

const PERCENTS = [5, 10, 15];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function HostSmartPriceScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const [below, setBelow] = useState(route.params?.below || 10);
  const suggestion = route.params?.suggestion;
  const agency = suggestion?.agencyLowest || 66;
  const prices = DAYS.map((label, index) => {
    const demand = index >= 4 ? 1.08 : 1;
    return { label, price: Math.round(agency * (1 - below / 100) * demand) };
  });
  const low = Math.min(...prices.map((day) => day.price));
  const high = Math.max(...prices.map((day) => day.price));

  return (
    <HostingStep
      navigation={navigation}
      step={4}
      label="Price"
      patch={{ smartPricing: { enabled: true, belowPct: below } }}
      resumeScreen="HostSmartPriceScreen"
      footer={(
        <Button
          label="Use smart pricing"
          loading={saving}
          onPress={async () => {
            const ok = await saveStep({
              smartPricing: {
                enabled: true,
                belowPct: below,
                minDaily: route.params?.minDaily ?? suggestion?.rangeLow ?? null,
                maxDaily: route.params?.maxDaily ?? suggestion?.rangeHigh ?? null,
              },
              weeklyDiscount: below,
              monthlyDiscount: below,
            }, { screen: 'HostSmartPriceScreen' });
            if (ok) navigation.goBack();
          }}
        />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="How it works" subtitle="Always a better deal than the rental counter." />
        <SmartPriceArt you={low} chip={`${below}% below`} />
        {[
          ['We check the rental agencies', 'Every morning we look at what a similar ride costs that day.'],
          ['We price you below them', `Your price stays ${below}% under that rate.`],
          ['We follow demand', 'Weekdays stay put. Fridays and weekends, and holiday weekends, go up a little.'],
          ['Your limits always win', 'Never below and never above are the last word.'],
        ].map(([title, body]) => (
          <View key={title}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
            <Text style={[styles.rowBody, { color: colors.textSecondary }]}>{body}</Text>
          </View>
        ))}
        <Text style={[styles.rowTitle, { color: colors.text }]}>How much below the agencies?</Text>
        <View style={styles.chips}>
          {PERCENTS.map((pct) => (
            <Chip key={pct} label={`${pct}%`} selected={below === pct} onPress={() => setBelow(pct)} />
          ))}
        </View>
        <Text style={[styles.week, { color: colors.text }]}>{`Your price this week $${low} – $${high}`}</Text>
        <View style={styles.bars}>
          {prices.map((day) => (
            <View key={day.label} style={styles.barCol}>
              <View style={[styles.bar, { height: 24 + (day.price - low) * 2, backgroundColor: palette.teal }]} />
              <Text style={[styles.day, { color: colors.textSecondary }]}>{day.label}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.card, { backgroundColor: colors.fill }]}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{`Weekly · 7+ days · ${below}%`}</Text>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{`Monthly · 30+ days · ${below}%`}</Text>
        </View>
        <Button label="Set my own price" variant="dark" onPress={() => navigation.goBack()} />
      </HostingScroll>
    </HostingStep>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  rowBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  chips: { flexDirection: 'row', gap: 8 },
  week: { fontFamily: fonts.heavy, fontSize: 18 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 90 },
  barCol: { alignItems: 'center', gap: 4 },
  bar: { width: 18, borderRadius: 9 },
  day: { fontFamily: fonts.semibold, fontSize: 11 },
  card: { borderRadius: 16, padding: 14, gap: 8 },
});
