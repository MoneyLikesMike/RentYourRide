import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Picker } from '@react-native-picker/picker';
import Svg, { Circle, Path } from 'react-native-svg';
import Sheet from './ui/Sheet';
import { useReduceMotion } from './ui/useRiseIn';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';

const SORTS = [
  { id: 'Relevance', label: 'Best match' },
  { id: 'Price low to high', label: 'Lowest price' },
  { id: 'Price high to low', label: 'Highest price' },
  { id: 'Distance', label: 'Closest' },
];

const FUELS = [
  { id: null, label: 'Any' },
  { id: 'gasoline', label: 'Gasoline' },
  { id: 'diesel', label: 'Diesel' },
  { id: 'hybrid', label: 'Hybrid' },
  { id: 'plug-in hybrid', label: 'Plug-in hybrid' },
  { id: 'electric', label: 'Electric' },
];

const TRANSMISSIONS = [
  { id: null, label: 'Any' },
  { id: 'automatic', label: 'Automatic' },
  { id: 'manual', label: 'Manual' },
];

const KM_CHOICES = [
  { id: null, label: 'Any' },
  { id: 100, label: '100+ km' },
  { id: 200, label: '200+ km' },
  { id: 300, label: '300+ km' },
  { id: 'unlimited', label: 'Unlimited' },
];

const NOT_LISTED = 'Not listed for rides here';

function LineIcon({ children }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      {children}
    </Svg>
  );
}

function isLightColor(hex) {
  const value = String(hex || '').replace('#', '');
  if (value.length < 6) return false;
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 > 170;
}

function FilterChip({ label, selected, onPress, disabled }) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? colors.dark : colors.surface,
          borderColor: selected ? colors.dark : colors.separator,
          opacity: disabled ? 0.5 : 1,
        },
      ]}
    >
      <Text style={[styles.chipLabel, { color: selected ? colors.onDark : colors.text }]}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, note, children, first }) {
  const colors = useThemeColors();
  return (
    <View>
      {first ? null : <View style={[styles.rule, { backgroundColor: colors.separator }]} />}
      <View style={styles.headRow}>
        <Text style={[styles.heading, { color: colors.text }]}>{title}</Text>
        {note ? (
          <Text style={[styles.note, { color: colors.textSecondary }]} numberOfLines={2}>
            {note}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

function Hint({ children }) {
  const colors = useThemeColors();
  return <Text style={[styles.hint, { color: colors.textSecondary }]}>{children}</Text>;
}

function PopCheck({ visible, light = false }) {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!visible) return undefined;
    if (reduce) {
      scale.setValue(1);
      return undefined;
    }
    scale.setValue(0.85);
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 6 }).start();
    return undefined;
  }, [visible, reduce, scale]);
  if (!visible) return null;
  return (
    <Animated.View style={[styles.check, light ? styles.checkLight : null, { transform: [{ scale }] }]}>
      <Ionicons name="checkmark" size={light ? 16 : 12} color={light ? palette.nightRoad : palette.white} />
    </Animated.View>
  );
}

function Toggle({ value, onValueChange, label, offColor }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onValueChange(!value)}
      hitSlop={8}
      style={[styles.toggle, { backgroundColor: value ? palette.teal : offColor }]}
    >
      <View style={[styles.toggleKnob, value ? styles.toggleKnobOn : styles.toggleKnobOff]} />
    </Pressable>
  );
}

function SelectField({ label, value, onPress, disabled, colors }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.field,
        { borderColor: colors.separator, backgroundColor: colors.surface, opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.fieldValue, { color: colors.text }]} numberOfLines={1}>{value}</Text>
      <Ionicons name="chevron-down" size={18} color={colors.textTertiary} />
    </Pressable>
  );
}

/**
 * Filters sheet. Every section stays visible. Make, year, fuel and
 * transmission stay on "Any" when the current search has no value for them.
 */
export default function ResultsFiltersSheet({
  visible,
  onClose,
  activeCount = 0,
  city = '',
  sortBy,
  setSortBy,
  currentMinPrice,
  currentMaxPrice,
  priceMin,
  priceMax,
  priceTrackWidth,
  setPriceTrackWidth,
  minThumbResponder,
  maxThumbResponder,
  histogram,
  showPriceChart = true,
  distanceValues,
  selectedDistance,
  setSelectedDistance,
  distanceLabel,
  deliveryEnabled,
  setDeliveryEnabled,
  instantEnabled,
  setInstantEnabled,
  vehicleTypes,
  selectedVehicleTypes,
  onToggleVehicleType,
  features,
  selectedCarFeatures,
  onToggleFeature,
  makes = [],
  selectedMake,
  setSelectedMake,
  selectedModel,
  setSelectedModel,
  yearOptions = [],
  yearFrom,
  yearTo,
  setYearFrom,
  setYearTo,
  selectedFuel,
  setSelectedFuel,
  selectedTransmission,
  setSelectedTransmission,
  kmChoice,
  setKmChoice,
  colorOptions,
  selectedColor,
  setSelectedColor,
  hasMake,
  hasYear,
  hasFuel,
  hasTransmission,
  resultCount,
  onClear,
  scrollEnabled = true,
}) {
  const colors = useThemeColors();
  const night = useColorScheme() === 'dark';
  const [screen, setScreen] = useState('filters');
  const [makeQuery, setMakeQuery] = useState('');
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const [yearTarget, setYearTarget] = useState(null);

  useEffect(() => {
    if (!visible) {
      setScreen('filters');
      setMakeQuery('');
      setFeaturesOpen(false);
      setYearTarget(null);
    }
  }, [visible]);

  const priceText =
    priceMax >= 1
      ? `$${currentMinPrice} – $199+ · includes fees`
      : `$${currentMinPrice} – $${currentMaxPrice} · includes fees`;
  const shownFeatures = featuresOpen ? features : features.slice(0, 6);
  const selectedMakeRow = makes.find((make) => make.key === selectedMake) || null;
  const makeLabel = selectedMakeRow?.name || 'Any make';
  const modelLabel = selectedMakeRow?.models.find((model) => model.key === selectedModel)?.name || 'Any model';
  const colourNote = selectedColor || 'Any';
  const query = makeQuery.trim().toLowerCase();
  const visibleMakes = makes.filter((make) => !query || make.name.toLowerCase().includes(query));
  const place = city || 'here';

  const chooseMake = (key) => {
    setSelectedMake(key);
    setSelectedModel(null);
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={screen === 'make' ? 'Make and model' : 'Filters'}
      titleInline
      topGap={60}
      onBack={screen === 'make' ? () => setScreen('filters') : null}
      trailing={
        screen === 'filters' && activeCount > 0 ? (
          <Text style={[styles.count, { color: colors.textSecondary }]}>{activeCount} on</Text>
        ) : null
      }
    >
      {screen === 'make' ? (
        <View style={styles.body}>
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View style={[styles.search, { backgroundColor: colors.fill }]}>
              <Ionicons name="search" size={18} color={colors.textTertiary} />
              <TextInput
                value={makeQuery}
                onChangeText={setMakeQuery}
                placeholder="Search makes"
                placeholderTextColor={colors.textTertiary}
                style={[styles.searchInput, { color: colors.text }]}
                autoCorrect={false}
              />
            </View>
            {selectedMakeRow ? (
              <View style={[styles.modelCard, { backgroundColor: colors.fill }]}>
                <Text style={[styles.modelTitle, { color: colors.text }]}>{selectedMakeRow.name} models</Text>
                <View style={styles.chips}>
                  <FilterChip
                    label={`Any ${selectedMakeRow.name} model`}
                    selected={!selectedModel}
                    onPress={() => setSelectedModel(null)}
                  />
                  {selectedMakeRow.models.map((model) => (
                    <FilterChip
                      key={model.key}
                      label={`${model.name} · ${model.count}`}
                      selected={selectedModel === model.key}
                      onPress={() => setSelectedModel(model.key)}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <Text style={[styles.listLabel, { color: colors.textSecondary }]}>Makes in {place}</Text>
            {visibleMakes.map((make) => {
              const on = make.key === selectedMake;
              return (
                <Pressable
                  key={make.key}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => chooseMake(make.key)}
                  style={[styles.makeRow, { borderBottomColor: colors.separator }]}
                >
                  <Text style={[on ? styles.makeNameOn : styles.makeName, { color: colors.text }]}>{make.name}</Text>
                  <Text style={[styles.makeCount, { color: colors.textSecondary }]}>
                    {make.count} {make.count === 1 ? 'ride' : 'rides'}
                  </Text>
                  <View style={[styles.radio, { borderColor: on ? palette.teal : colors.textTertiary, backgroundColor: on ? palette.teal : 'transparent' }]}>
                    {on ? <Ionicons name="checkmark" size={14} color={palette.white} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.footer}>
            <Pressable accessibilityRole="button" onPress={() => chooseMake(null)} hitSlop={8}>
              <Text style={[styles.clear, { color: colors.text }]}>Any make</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setScreen('filters')}
              style={[styles.show, { backgroundColor: palette.teal }]}
            >
              <Text style={styles.showLabel}>Done</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.body}>
          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} scrollEnabled={scrollEnabled} keyboardShouldPersistTaps="handled">
            <Section title="Sort by" first>
              <View style={styles.chips}>
                {SORTS.map((option) => (
                  <FilterChip
                    key={option.id}
                    label={option.label}
                    selected={sortBy === option.id}
                    onPress={() => setSortBy(option.id)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Price per day">
              <Text style={[styles.meta, { color: colors.textSecondary }]}>{priceText}</Text>
              {showPriceChart ? (
                <View style={styles.bars}>
                  {histogram.map((height, index) => {
                    const start = index / histogram.length;
                    const inside = start >= priceMin && start <= priceMax;
                    return (
                      <View
                        key={index}
                        style={[styles.bar, { height: 8 + height * 28, backgroundColor: inside ? palette.teal : colors.separator }]}
                      />
                    );
                  })}
                </View>
              ) : null}
              <View style={styles.slider} onLayout={(event) => setPriceTrackWidth(event.nativeEvent.layout.width)}>
                <View style={[styles.track, { backgroundColor: colors.separator }]} />
                {priceTrackWidth > 0 ? (
                  <View
                    style={[
                      styles.trackOn,
                      {
                        left: priceMin * (priceTrackWidth - 22) + 11,
                        width: Math.max(0, (priceMax - priceMin) * (priceTrackWidth - 22)),
                      },
                    ]}
                  />
                ) : null}
                <View {...minThumbResponder.panHandlers} style={[styles.thumbHit, { left: priceMin * Math.max(priceTrackWidth - 22, 0) - 11 }]}>
                  <View style={[styles.thumb, { borderColor: palette.teal }]} />
                </View>
                <View {...maxThumbResponder.panHandlers} style={[styles.thumbHit, { left: priceMax * Math.max(priceTrackWidth - 22, 0) - 11 }]}>
                  <View style={[styles.thumb, { borderColor: palette.teal }]} />
                </View>
              </View>
            </Section>

            <Section title="Distance" note={city ? `From ${city}` : null}>
              <View style={styles.chips}>
                {distanceValues.map((value) => (
                  <FilterChip
                    key={String(value)}
                    label={distanceLabel(value)}
                    selected={selectedDistance === value}
                    onPress={() => setSelectedDistance(value)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Quick picks">
              <View style={styles.switchRow}>
                <LineIcon>
                  <Path d="M13 3L5 14h6l-1 7 8-11h-6z" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                </LineIcon>
                <View style={styles.switchText}>
                  <Text style={[styles.switchTitle, { color: colors.text }]}>Book instantly</Text>
                  <Text style={[styles.switchSub, { color: colors.textSecondary }]}>No waiting for the host</Text>
                </View>
                <Toggle value={instantEnabled} onValueChange={setInstantEnabled} label="Book instantly" offColor={colors.separator} />
              </View>
              <View style={styles.switchRow}>
                <LineIcon>
                  <Path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" stroke={palette.teal} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  <Circle cx={7} cy={17.5} r={1.8} stroke={palette.teal} strokeWidth={2} />
                  <Circle cx={17} cy={17.5} r={1.8} stroke={palette.teal} strokeWidth={2} />
                </LineIcon>
                <View style={styles.switchText}>
                  <Text style={[styles.switchTitle, { color: colors.text }]}>Delivery</Text>
                  <Text style={[styles.switchSub, { color: colors.textSecondary }]}>Host drops it off to you</Text>
                </View>
                <Toggle value={deliveryEnabled} onValueChange={setDeliveryEnabled} label="Delivery" offColor={colors.separator} />
              </View>
            </Section>

            <Section title="Vehicle type" note={selectedVehicleTypes.length ? `${selectedVehicleTypes.length} selected` : null}>
              <View style={styles.grid}>
                {vehicleTypes.map((type) => {
                  const on = selectedVehicleTypes.includes(type.label);
                  return (
                    <View key={type.label} style={styles.typeSlot}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        onPress={() => onToggleVehicleType(type.label)}
                        style={[
                          styles.typeTile,
                          {
                            borderColor: on ? palette.teal : colors.separator,
                            backgroundColor: on ? colors.fill : colors.surface,
                          },
                        ]}
                      >
                        <PopCheck visible={on} />
                        <Image source={type.icon} style={styles.typeIcon} resizeMode="contain" />
                        <Text style={[styles.tileLabel, { color: colors.text }]}>{type.short}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </Section>

            <Section title="Features" note={selectedCarFeatures.size ? `${selectedCarFeatures.size} selected` : null}>
              <View style={styles.grid}>
                {shownFeatures.map((feature) => {
                  const on = selectedCarFeatures.has(feature.key);
                  return (
                    <View key={feature.key} style={styles.featureSlot}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        onPress={() => onToggleFeature(feature.key)}
                        style={[
                          styles.featureTile,
                          {
                            borderColor: on ? palette.teal : colors.separator,
                            backgroundColor: on ? colors.fill : colors.surface,
                          },
                        ]}
                      >
                        <PopCheck visible={on} />
                        <Image source={feature.icon} style={styles.featureIcon} resizeMode="contain" />
                        <Text style={[styles.tileLabel, { color: colors.text }]}>{feature.short}</Text>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
              {features.length > 6 ? (
                <Pressable accessibilityRole="button" onPress={() => setFeaturesOpen((open) => !open)} style={styles.moreLink}>
                  <Text style={styles.moreLinkText}>
                    {featuresOpen ? 'Show fewer' : `Show all ${features.length} features`}
                  </Text>
                  <Ionicons name={featuresOpen ? 'chevron-up' : 'chevron-down'} size={16} color={palette.teal} />
                </Pressable>
              ) : null}
            </Section>

            <Section title="Make and model">
              <SelectField
                label="Make"
                value={hasMake ? makeLabel : 'Any'}
                disabled={!hasMake}
                onPress={() => setScreen('make')}
                colors={colors}
              />
              <View style={{ height: 8 }} />
              <SelectField
                label="Model"
                value={hasMake ? modelLabel : 'Any'}
                disabled={!hasMake || !selectedMake}
                onPress={() => setScreen('make')}
                colors={colors}
              />
              {hasMake ? null : <Hint>{NOT_LISTED}</Hint>}
            </Section>

            <Section title="Year">
              <View style={styles.yearRow}>
                <View style={styles.yearSlot}>
                  <SelectField
                    label="From"
                    value={yearFrom || 'Any'}
                    disabled={!hasYear}
                    onPress={() => setYearTarget('from')}
                    colors={colors}
                  />
                </View>
                <View style={styles.yearSlot}>
                  <SelectField
                    label="To"
                    value={yearTo || 'Any'}
                    disabled={!hasYear}
                    onPress={() => setYearTarget('to')}
                    colors={colors}
                  />
                </View>
              </View>
              {hasYear ? null : <Hint>{NOT_LISTED}</Hint>}
            </Section>

            <Section title="Colour" note={colourNote}>
              <View style={styles.grid}>
                {colorOptions.map((color) => {
                  const on = selectedColor === color.name;
                  const light = isLightColor(color.value);
                  return (
                    <Pressable
                      key={color.name}
                      accessibilityRole="button"
                      accessibilityLabel={color.name}
                      accessibilityState={{ selected: on }}
                      onPress={() => setSelectedColor(on ? null : color.name)}
                      style={styles.swatchSlot}
                    >
                      <View style={[styles.swatchRing, { borderColor: on ? palette.teal : 'transparent', backgroundColor: on ? colors.surface : 'transparent' }]}>
                        <View style={[styles.swatch, { backgroundColor: color.value, borderColor: light ? colors.separator : 'transparent' }]} />
                        {on ? (
                          <View style={styles.swatchCheck}>
                            <Ionicons name="checkmark" size={16} color={light ? palette.nightRoad : palette.white} />
                          </View>
                        ) : null}
                      </View>
                      <Text style={[styles.swatchLabel, { color: colors.text }]}>{color.name}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Section>

            <Section title="Transmission">
              <View style={[styles.segment, { backgroundColor: colors.fill, opacity: hasTransmission ? 1 : 0.5 }]}>
                {TRANSMISSIONS.map((option) => {
                  const on = (selectedTransmission || null) === option.id;
                  return (
                    <Pressable
                      key={option.label}
                      disabled={!hasTransmission}
                      onPress={() => setSelectedTransmission(option.id)}
                      style={[
                        styles.segmentItem,
                        on ? [styles.segmentOn, { backgroundColor: night ? '#2C4246' : colors.surface }] : null,
                      ]}
                    >
                      <Text style={[styles.segmentLabel, { color: on ? colors.text : colors.textSecondary }]}>{option.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              {hasTransmission ? null : <Hint>{NOT_LISTED}</Hint>}
            </Section>

            <Section title="Fuel type">
              <View style={[styles.chips, hasFuel ? null : { opacity: 0.5 }]}>
                {FUELS.map((option) => (
                  <FilterChip
                    key={option.label}
                    label={option.label}
                    selected={(selectedFuel || null) === option.id}
                    disabled={!hasFuel}
                    onPress={() => setSelectedFuel(option.id)}
                  />
                ))}
              </View>
              {hasFuel ? null : <Hint>{NOT_LISTED}</Hint>}
            </Section>

            <Section title="Kilometres per day" note="Included in the price">
              <View style={styles.chips}>
                {KM_CHOICES.map((option) => (
                  <FilterChip
                    key={option.label}
                    label={option.label}
                    selected={kmChoice === option.id}
                    onPress={() => setKmChoice(option.id)}
                  />
                ))}
              </View>
            </Section>
            <View style={{ height: 12 }} />
          </ScrollView>

          {yearTarget && hasYear ? (
            <View style={[styles.yearWheel, { backgroundColor: colors.fill }]}>
              <View style={styles.yearWheelHead}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{yearTarget === 'from' ? 'From' : 'To'}</Text>
                <Pressable accessibilityRole="button" onPress={() => setYearTarget(null)}>
                  <Text style={styles.moreLinkText}>Done</Text>
                </Pressable>
              </View>
              <Picker
                selectedValue={(yearTarget === 'from' ? yearFrom : yearTo) || ''}
                onValueChange={(value) => {
                  const next = value || null;
                  if (yearTarget === 'from') setYearFrom(next);
                  else setYearTo(next);
                }}
              >
                <Picker.Item label="Any" value="" color={colors.text} />
                {yearOptions.map((year) => (
                  <Picker.Item key={year} label={String(year)} value={String(year)} color={colors.text} />
                ))}
              </Picker>
            </View>
          ) : null}

          <View style={styles.footer}>
            <Pressable accessibilityRole="button" onPress={onClear} hitSlop={8}>
              <Text style={[styles.clear, { color: colors.text }]}>Clear all</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={[styles.show, { backgroundColor: palette.teal }]}
            >
              <Text style={styles.showLabel}>
                {`Show ${resultCount} ${resultCount === 1 ? 'ride' : 'rides'}`}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  scroll: { flex: 1 },
  count: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 18 },
  rule: { height: 1, marginVertical: 24 },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 12 },
  heading: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, flexShrink: 1 },
  note: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18, flexShrink: 1, textAlign: 'right' },
  hint: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, marginTop: 8 },
  meta: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, marginTop: -4, marginBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: radius.button,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 14, lineHeight: 18 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 36, marginBottom: 8 },
  bar: { flex: 1, borderRadius: 2 },
  slider: { height: 36, justifyContent: 'center', marginBottom: 8 },
  track: { height: 4, borderRadius: 2 },
  trackOn: { position: 'absolute', height: 4, borderRadius: 2, backgroundColor: palette.teal },
  thumbHit: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: palette.white, borderWidth: 2 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  switchText: { flex: 1, minWidth: 0, paddingRight: 8 },
  switchTitle: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 22 },
  switchSub: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, marginTop: 1 },
  toggle: { width: 52, height: 32, borderRadius: 16, flexShrink: 0 },
  toggleKnob: {
    position: 'absolute',
    top: 2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: palette.white,
    shadowColor: palette.nightRoad,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
  },
  toggleKnobOff: { left: 2 },
  toggleKnobOn: { left: 22 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  typeSlot: { width: '25%', padding: 4 },
  featureSlot: { width: '33.33%', padding: 4 },
  typeTile: {
    minHeight: 84,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 16,
    paddingBottom: 10,
    paddingHorizontal: 4,
    gap: 4,
  },
  featureTile: {
    minHeight: 96,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 18,
    paddingBottom: 10,
    paddingHorizontal: 6,
    gap: 6,
  },
  typeIcon: { width: 46, height: 30 },
  featureIcon: { width: 45, height: 32 },
  tileLabel: { fontFamily: fonts.heavy, fontSize: 12, lineHeight: 16, textAlign: 'center' },
  check: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkLight: { backgroundColor: 'transparent', width: 18, height: 18 },
  moreLink: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 12 },
  moreLinkText: { fontFamily: fonts.heavy, fontSize: 15, lineHeight: 20, color: palette.teal },
  field: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fieldLabel: { position: 'absolute', left: 14, top: 8, fontFamily: fonts.bold, fontSize: 12, lineHeight: 14 },
  fieldValue: { flex: 1, marginTop: 14, fontFamily: fonts.heavy, fontSize: 16, lineHeight: 20 },
  yearRow: { flexDirection: 'row', gap: 8 },
  yearSlot: { flex: 1 },
  swatchSlot: { width: '20%', padding: 4, alignItems: 'center' },
  swatchRing: { width: 40, height: 40, borderRadius: 20, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1 },
  swatchCheck: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  swatchLabel: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 16, marginTop: 4, textAlign: 'center' },
  segment: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segmentItem: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentOn: {
    shadowColor: palette.nightRoad,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  segmentLabel: { fontFamily: fonts.heavy, fontSize: 14, lineHeight: 18 },
  yearWheel: { borderRadius: 16, marginBottom: 8, overflow: 'hidden' },
  yearWheelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 10 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12 },
  clear: { fontFamily: fonts.heavy, fontSize: 16, textDecorationLine: 'underline', paddingHorizontal: 4 },
  show: { flex: 1, height: 54, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  showLabel: { fontFamily: fonts.heavy, fontSize: 16, color: palette.white },
  search: { height: 48, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, marginBottom: 16 },
  searchInput: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, paddingVertical: 0 },
  modelCard: { borderRadius: 18, padding: 14, marginBottom: 16 },
  modelTitle: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 22, marginBottom: 10 },
  listLabel: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18, marginBottom: 4 },
  makeRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1 },
  makeName: { flex: 1, fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  makeNameOn: { flex: 1, fontFamily: fonts.heavy, fontSize: 16, lineHeight: 22 },
  makeCount: { fontFamily: fonts.semibold, fontSize: 14 },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
