import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Picker } from '@react-native-picker/picker';
import Button from '../../components/ui/Button';
import ExplainBox from '../../components/ui/ExplainBox';
import { HostingScroll } from '../../components/ui/HostingScroll';
import MonthCalendar from '../../components/ui/MonthCalendar';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useSaveListingStep } from '../../hooks/useSaveListingStep';
import * as listingsApi from '../../services/listingsApi';
import { Chip, HostingStep, ScreenTitle } from './hostingSteps';
import { monthModel } from './HostCalendarScreen';
import { useHostingListing } from './useHostingListing';

const NOTICES = [
  ['Right away', 0],
  ['30 min', 30],
  ['1 hour', 60],
  ['3 hours', 180],
  ['12 hours', 720],
  ['1 day', 1440],
  ['2 days', 2880],
];
const BUFFERS = [
  ['None', 0],
  ['1 hour', 60],
  ['2 hours', 120],
  ['3 hours', 180],
  ['Next day', -1],
];
const DAYS = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday'],
];

function clockOptions() {
  const options = [];
  for (let hour = 0; hour < 24; hour += 1) {
    for (const minute of [0, 30]) {
      const h12 = hour % 12 || 12;
      const ampm = hour < 12 ? 'AM' : 'PM';
      const label = `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
      const value = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
      options.push({ label, value });
    }
  }
  return options;
}

const CLOCKS = clockOptions();

function labelFor(value) {
  return CLOCKS.find((item) => item.value === value)?.label || value;
}

function TimeField({ label, value, onChange, colors }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.timeField}>
      <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Pressable accessibilityLabel={label} onPress={() => setOpen((prev) => !prev)} style={[styles.timeButton, { backgroundColor: colors.fill }]}>
        <Text style={[styles.timeValue, { color: colors.text }]}>{labelFor(value)}</Text>
      </Pressable>
      {open ? (
        <Picker selectedValue={value} onValueChange={onChange}>
          {CLOCKS.map((item) => <Picker.Item key={item.value} label={item.label} value={item.value} />)}
        </Picker>
      ) : null}
    </View>
  );
}

export default function HostHoursScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { saveStep, saving } = useSaveListingStep();
  const listing = useHostingListing(route);
  const [seeded, setSeeded] = useState(false);
  const [mode, setMode] = useState('24h');
  const [pickupFrom, setPickupFrom] = useState('09:00');
  const [pickupUntil, setPickupUntil] = useState('21:00');
  const [returnFrom, setReturnFrom] = useState('09:00');
  const [returnUntil, setReturnUntil] = useState('21:00');
  const [byDay, setByDay] = useState({});
  const [editingDay, setEditingDay] = useState(null);
  const [notice, setNotice] = useState(30);
  const [turnover, setTurnover] = useState(120);
  const [shortest, setShortest] = useState(1);
  const [longest, setLongest] = useState(30);

  useEffect(() => {
    if (!listing || seeded) return;
    const hours = listing.hours;
    setMode(hours?.mode || '24h');
    setPickupFrom(hours?.pickup?.from || '09:00');
    setPickupUntil(hours?.pickup?.until || '21:00');
    setReturnFrom(hours?.return?.from || hours?.pickup?.from || '09:00');
    setReturnUntil(hours?.return?.until || hours?.pickup?.until || '21:00');
    setByDay(hours?.byDay || {});
    setNotice(listing.noticeMinutes ?? 30);
    setTurnover(listing.turnoverMinutes ?? 120);
    setShortest(listing.minTripDays ?? 1);
    setLongest(listing.maxTripDays ?? 30);
    setSeeded(true);
  }, [listing, seeded]);

  const hours = mode === '24h'
    ? { mode: '24h' }
    : mode === 'same'
      ? { mode: 'same', pickup: { from: pickupFrom, until: pickupUntil }, return: { from: returnFrom, until: returnUntil } }
      : { mode: 'byDay', byDay };
  const noticeLabel = NOTICES.find((item) => item[1] === notice)?.[0] || '30 min';
  const patch = {
    draftStep: 7,
    hours,
    noticeMinutes: notice,
    turnoverMinutes: turnover,
    minTripDays: shortest,
    maxTripDays: longest,
    extras: {
      ...(listing?.extras || {}),
      advanceNotice: noticeLabel,
      shortestTrip: shortest === 1 ? '1 day' : `${shortest} days`,
      longestTrip: longest === 1 ? '1 day' : `${longest} days`,
    },
  };
  const today = new Date();
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const todayKey = `${month}-${String(today.getDate()).padStart(2, '0')}`;
  const [calDays, setCalDays] = useState([]);
  useFocusEffect(useCallback(() => {
    if (!listing?.id) return undefined;
    let live = true;
    listingsApi.hostCalendar(listing.id, month).then((body) => {
      if (live) setCalDays(Array.isArray(body?.days) ? body.days : []);
    }).catch(() => {});
    return () => { live = false; };
  }, [listing?.id, month]));
  const { trips, blocked, prices } = monthModel(calDays);

  return (
    <HostingStep
      navigation={navigation}
      step={6}
      label="Hours"
      patch={patch}
      resumeScreen="HostHoursScreen"
      footer={(
        <Button
          label="Continue"
          loading={saving}
          onPress={async () => {
            const ok = await saveStep(patch, { screen: 'HostHoursScreen' });
            if (ok) navigation.navigate('HostBookingModeScreen');
          }}
        />
      )}
    >
      <HostingScroll contentContainerStyle={styles.scroll}>
        <ScreenTitle title="Hours and availability" subtitle="Guests only see times you are actually free." />
        <Text style={[styles.section, { color: colors.text }]}>Pickup and return hours</Text>
        <View style={[styles.segment, { backgroundColor: colors.fill }]}>
          {[
            ['24h', 'Open 24 hours'],
            ['same', 'Set hours'],
            ['byDay', 'By day'],
          ].map(([key, label]) => (
            <Pressable key={key} accessibilityLabel={label} onPress={() => setMode(key)} style={[styles.segmentItem, mode === key && { backgroundColor: palette.teal }]}>
              <Text style={[styles.segmentLabel, { color: mode === key ? palette.white : colors.text }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {mode === '24h' ? (
          <>
            <Text style={[styles.help, { color: colors.textSecondary }]}>Guests can pick up and return any time, day or night.</Text>
            <ExplainBox
              title="Why go 24 hours?"
              points={[
                'Early flights, late arrivals and night shifts can book.',
                'Your ride shows up in more searches.',
                'Works best with a lockbox or remote unlock.',
              ]}
            />
          </>
        ) : null}
        {mode === 'same' ? (
          <View style={styles.block}>
            <Text style={[styles.read, { color: colors.text }]}>Pickups</Text>
            <View style={styles.pair}>
              <TimeField label="From" value={pickupFrom} onChange={setPickupFrom} colors={colors} />
              <TimeField label="Until" value={pickupUntil} onChange={setPickupUntil} colors={colors} />
            </View>
            <Text style={[styles.read, { color: colors.text }]}>Returns</Text>
            <View style={styles.pair}>
              <TimeField label="From" value={returnFrom} onChange={setReturnFrom} colors={colors} />
              <TimeField label="Until" value={returnUntil} onChange={setReturnUntil} colors={colors} />
            </View>
            <Text style={[styles.help, { color: colors.textSecondary }]}>Guests can only choose pickup and return times inside these hours.</Text>
          </View>
        ) : null}
        {mode === 'byDay' ? (
          <View style={styles.block}>
            {DAYS.map(([key, label]) => {
              const window = byDay[key];
              return (
                <View key={key} style={styles.dayRow}>
                <View style={styles.dayHead}>
                  <View style={styles.dayCopy}>
                    <Text style={[styles.read, { color: colors.text }]}>{label}</Text>
                    <Text style={[styles.help, { color: colors.textSecondary }]}>
                      {window ? `${labelFor(window.from)} – ${labelFor(window.until)}` : 'Closed'}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityLabel={`Edit ${label}`}
                    onPress={() => setEditingDay(editingDay === key ? null : key)}
                  >
                    <Text style={styles.link}>Edit</Text>
                  </Pressable>
                </View>
                  {editingDay === key ? (
                    <View style={styles.editor}>
                      <Chip label="Closed" selected={!window} onPress={() => setByDay((prev) => ({ ...prev, [key]: null }))} />
                      <TimeField
                        label="From"
                        value={window?.from || '09:00'}
                        colors={colors}
                        onChange={(value) => setByDay((prev) => ({ ...prev, [key]: { from: value, until: prev[key]?.until || '21:00' } }))}
                      />
                      <TimeField
                        label="Until"
                        value={window?.until || '21:00'}
                        colors={colors}
                        onChange={(value) => setByDay((prev) => ({ ...prev, [key]: { from: prev[key]?.from || '09:00', until: value } }))}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
            <Text style={[styles.help, { color: colors.textSecondary }]}>Guests can only choose pickup and return times inside these hours.</Text>
          </View>
        ) : null}
        <Text style={[styles.section, { color: colors.text }]}>Notice before a trip</Text>
        <View style={styles.chips}>
          {NOTICES.map(([label, value]) => (
            <Chip key={label} label={label} selected={notice === value} onPress={() => setNotice(value)} />
          ))}
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>
          {notice === 0
            ? 'Guests can book a trip that starts as soon as they finish checkout.'
            : `Guests can't book a trip that starts sooner than ${noticeLabel.toLowerCase()} from now.`}
        </Text>
        {notice === 0 || notice === 30 ? (
          <ExplainBox
            title="Last-minute trips"
            points={['Keep the ride ready, or the lockbox stocked.', 'You can still block days you are away.']}
          />
        ) : null}
        <Text style={[styles.section, { color: colors.text }]}>Time between trips</Text>
        <View style={styles.chips}>
          {BUFFERS.map(([label, value]) => (
            <Chip key={label} label={label} selected={turnover === value} onPress={() => setTurnover(value)} />
          ))}
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>
          {turnover === -1
            ? 'The next guest cannot pick up on the day another guest returns.'
            : 'Time to check, clean and refuel. A guest can pick up the same day another returns, as long as it is at least this long after.'}
        </Text>
        <Text style={[styles.section, { color: colors.text }]}>Trip length</Text>
        <View style={styles.pair}>
          <Stepper label="Shortest" value={shortest} min={1} max={longest} onChange={setShortest} colors={colors} unit="day" />
          <Stepper label="Longest" value={longest} min={shortest} max={90} onChange={setLongest} colors={colors} unit="days" />
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>Extensions follow these too.</Text>
        <Text style={[styles.section, { color: colors.text }]}>Your calendar</Text>
        <MonthCalendar month={month} trips={trips} blocked={blocked} prices={prices} today={todayKey} size="small" />
        <Button label="Open calendar" variant="dark" onPress={() => navigation.navigate('HostCalendarScreen', { listingId: listing?.id })} />
      </HostingScroll>
    </HostingStep>
  );
}

function Stepper({ label, value, min, max, onChange, colors, unit }) {
  return (
    <View style={[styles.stepper, { backgroundColor: colors.fill }]}>
      <Text style={[styles.timeLabel, { color: colors.textSecondary }]}>{label}</Text>
      <View style={styles.stepperRow}>
        <Pressable accessibilityLabel={`Shorter ${label}`} onPress={() => onChange(Math.max(min, value - 1))}><Text style={styles.link}>−</Text></Pressable>
        <Text style={[styles.read, { color: colors.text }]}>{`${value} ${value === 1 ? 'day' : unit}`}</Text>
        <Pressable accessibilityLabel={`Longer ${label}`} onPress={() => onChange(Math.min(max, value + 1))}><Text style={styles.link}>+</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  section: { fontFamily: fonts.heavy, fontSize: 18, marginTop: 8 },
  read: { fontFamily: fonts.heavy, fontSize: 16 },
  help: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  segment: { flexDirection: 'row', borderRadius: 999, padding: 4 },
  segmentItem: { flex: 1, borderRadius: 999, paddingVertical: 10, alignItems: 'center' },
  segmentLabel: { fontFamily: fonts.heavy, fontSize: 13, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  block: { gap: 8 },
  pair: { flexDirection: 'row', gap: 8 },
  timeField: { flex: 1, gap: 4 },
  timeLabel: { fontFamily: fonts.bold, fontSize: 12 },
  timeButton: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
  timeValue: { fontFamily: fonts.heavy, fontSize: 15 },
  dayRow: { gap: 8, paddingVertical: 6 },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayCopy: { flex: 1 },
  editor: { gap: 8 },
  link: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
  stepper: { flex: 1, borderRadius: 18, padding: 12, gap: 8 },
  stepperRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
