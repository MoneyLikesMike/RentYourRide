import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import SmartPriceArt from '../../components/illustrations/SmartPriceArt';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import { weekPrices } from '../../utils/smartWeek';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';

const PERCENTS = [5, 10, 15];

export default function HostSmartPriceScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const [below, setBelow] = useState(route.params?.below || 10);
  const suggestion = route.params?.suggestion;
  const applyBelow = route.params?.applyBelow === true || suggestion?.applyBelow === true;
  const rateBase = route.params?.rateBase || suggestion?.rateBase || 40;
  const minDaily = Number(route.params?.minDaily) || Math.round(rateBase * 0.75);
  const maxDaily = Number(route.params?.maxDaily) || Math.round(rateBase * 1.5);
  const prices = weekPrices({
    rateBase,
    applyBelow,
    below,
    min: minDaily,
    max: maxDaily,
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
              weeklyDiscount: route.params?.weeklyShown || 10,
              monthlyDiscount: route.params?.monthlyShown || 25,
            }, { screen: 'HostSmartPriceScreen' });
            if (ok) navigation.goBack();
          }}
        />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="How it works" subtitle="Always a better deal than the rental counter." />
        {suggestion?.bars?.length ? (
          <View>
            {suggestion.barTitle ? <Text style={[styles.rowBody, { color: colors.textSecondary }]}>{suggestion.barTitle}</Text> : null}
            <SmartPriceArt
              agencies={suggestion.bars}
              you={low}
              chip={applyBelow
                ? (suggestion.basis === 'comparables'
                  ? `${below}% below the rental counter estimate`
                  : `${below}% below`)
                : ''}
            />
          </View>
        ) : (
          <Text style={[styles.rowBody, { color: colors.textSecondary }]}>
            {suggestion?.message || "We don't have enough nearby prices yet. Smart pricing starts from your price and adjusts for weekends and holidays."}
          </Text>
        )}
        {[
          ['We check the rental agencies', 'Every morning we look at what a similar ride costs that day.'],
          ['We price you below them', applyBelow ? `Your price stays ${below}% under that rate.` : 'With no nearby prices yet, your price stays where you set it, then moves for busy days.'],
          ['We follow demand', 'Weekdays stay put. Fridays and weekends, and holiday weekends, go up a little.'],
          ['Your limits always win', 'Never below and never above are the last word.'],
        ].map(([title, body]) => (
          <View key={title}>
            <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
            <Text style={[styles.rowBody, { color: colors.textSecondary }]}>{body}</Text>
          </View>
        ))}
        <Text style={[styles.rowTitle, { color: colors.text }]}>How much below the agencies?</Text>
        {suggestion?.basis === 'host' ? (
          <Text style={[styles.rowBody, { color: colors.textSecondary }]}>This kicks in once we have nearby prices.</Text>
        ) : null}
        <View style={styles.chips}>
          {PERCENTS.map((pct) => (
            <Chip key={pct} label={`${pct}%`} selected={below === pct} onPress={() => setBelow(pct)} />
          ))}
        </View>
        <View style={[styles.card, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.week, { color: colors.text }]}>{`Your price this week $${low} – $${high}`}</Text>
          <View style={styles.bars}>
            {prices.map((day) => {
              const tallest = Math.max(...prices.map((item) => item.price));
              const ratio = tallest > 0 ? Math.max(0.4, day.price / tallest) : 1;
              return (
                <View key={day.label} style={styles.barCol}>
                  <Text style={[styles.amount, { color: colors.text }]}>{`$${day.price}`}</Text>
                  <View style={[styles.bar, { height: Math.round(88 * ratio), backgroundColor: palette.teal }]} />
                  <Text style={[styles.day, { color: colors.textSecondary }]}>{day.label}</Text>
                </View>
              );
            })}
          </View>
        </View>
        <View style={[styles.card, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{`Weekly · 7+ days · ${route.params?.weeklyShown || 10}%`}</Text>
          <Text style={[styles.rowTitle, { color: colors.text }]}>{`Monthly · 30+ days · ${route.params?.monthlyShown || 25}%`}</Text>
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
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  barCol: { alignItems: 'center', gap: 4, flex: 1 },
  amount: { fontFamily: fonts.heavy, fontSize: 12 },
  bar: { width: 22, borderRadius: 8 },
  day: { fontFamily: fonts.semibold, fontSize: 11 },
  card: { borderRadius: 16, padding: 14, gap: 8 },
});
