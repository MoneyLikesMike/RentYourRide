import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import MonthCalendar from '../../components/ui/MonthCalendar';
import Sheet from '../../components/ui/Sheet';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import * as listingsApi from '../../services/listingsApi';
import { useHostingListing } from './useHostingListing';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function shiftMonth(month, delta) {
  const [year, mon] = month.split('-').map(Number);
  const date = new Date(year, mon - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthTitle(month) {
  const [year, mon] = month.split('-').map(Number);
  return `${MONTHS[mon - 1]} ${year}`;
}

function zoneOffsetMinutes(ms, tz) {
  const year = new Date(ms).getUTCFullYear();
  const nthSunday = (monthIndex, n) => {
    const first = new Date(Date.UTC(year, monthIndex, 1));
    const date = 1 + ((7 - first.getUTCDay()) % 7) + (n - 1) * 7;
    return Date.UTC(year, monthIndex, date, 8);
  };
  const dst = ms >= nthSunday(2, 2) && ms < nthSunday(10, 1);
  if (tz === 'America/Regina') return -6 * 60;
  if (tz === 'America/Toronto' || tz === 'America/Iqaluit') return (dst ? -4 : -5) * 60;
  if (tz === 'America/Edmonton' || tz === 'America/Yellowknife') return (dst ? -6 : -7) * 60;
  if (tz === 'America/Vancouver') return (dst ? -7 : -8) * 60;
  if (tz === 'America/Halifax' || tz === 'America/Moncton') return (dst ? -3 : -4) * 60;
  return (dst ? -5 : -6) * 60;
}

function clock(ms, tz) {
  if (!ms) return '';
  const shifted = new Date(ms + zoneOffsetMinutes(ms, tz || 'America/Winnipeg') * 60 * 1000);
  let hour = shifted.getUTCHours();
  const minute = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ampm = hour < 12 ? 'AM' : 'PM';
  hour = hour % 12 || 12;
  return `${hour}:${minute} ${ampm}`;
}

function dayTitle(date) {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(year, month - 1, day));
}

export default function HostCalendarScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const listing = useHostingListing(route);
  const listingId = route.params?.listingId || listing?.id;
  const today = new Date();
  const [month, setMonth] = useState(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`);
  const [days, setDays] = useState([]);
  const [selected, setSelected] = useState(null);
  const tz = listing?.timeZone || 'America/Winnipeg';

  const load = useCallback(() => {
    if (!listingId) return;
    listingsApi.hostCalendar(listingId, month).then((body) => {
      setDays(Array.isArray(body?.days) ? body.days : []);
    }).catch(() => {});
  }, [listingId, month]);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const trips = [];
  const seen = new Set();
  days.forEach((day) => {
    (day.trips || []).forEach((trip) => {
      if (seen.has(trip.bookingId)) return;
      seen.add(trip.bookingId);
      trips.push(trip);
    });
  });
  const blocked = days.filter((day) => day.status === 'blocked').map((day) => day.date);
  const prices = Object.fromEntries(days.filter((day) => day.price != null).map((day) => [day.date, day.price]));
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const selectedDay = days.find((day) => day.date === selected);
  const bufferLabel = listing?.turnoverMinutes === -1
    ? 'the next day'
    : `${Math.round((listing?.turnoverMinutes ?? 120) / 60)} hours`;

  const toggle = async (date) => {
    const day = days.find((item) => item.date === date);
    if (!day || day.status === 'past') return;
    if (day.status === 'booked' || (day.trips || []).length) {
      setSelected(date);
      return;
    }
    const blocking = day.status !== 'blocked';
    setDays((prev) => prev.map((item) => (
      item.date === date ? { ...item, status: blocking ? 'blocked' : 'open' } : item
    )));
    try {
      await listingsApi.hostBlockedDays(listingId, blocking ? { add: [date] } : { remove: [date] });
      load();
    } catch {
      load();
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Back" onPress={() => navigation.goBack()}><Text style={styles.link}>Back</Text></Pressable>
        <Text style={[styles.kicker, { color: colors.textSecondary }]}>{listing?.title || 'Your ride'}</Text>
      </View>
      <HostingScroll contentContainerStyle={styles.scroll}>
        <View style={styles.monthRow}>
          <Pressable accessibilityLabel="Previous month" onPress={() => setMonth((value) => shiftMonth(value, -1))}><Text style={styles.arrow}>‹</Text></Pressable>
          <Text style={[styles.month, { color: colors.text }]}>{monthTitle(month)}</Text>
          <Pressable accessibilityLabel="Next month" onPress={() => setMonth((value) => shiftMonth(value, 1))}><Text style={styles.arrow}>›</Text></Pressable>
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>Tap a day to block it. Tap a booked day to see its trips.</Text>
        <MonthCalendar
          month={month}
          trips={trips}
          blocked={blocked}
          prices={prices}
          today={todayKey}
          size="full"
          onDayPress={toggle}
        />
        <View style={styles.legend}>
          {[
            ['Booked', palette.teal],
            ['Same-day turnover', palette.yellow],
            ['Blocked', colors.textTertiary],
            ['Open', colors.surface],
          ].map(([label, color]) => (
            <View key={label} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: color, borderColor: colors.separator, borderWidth: label === 'Open' ? 1 : 0 }]} />
              <Text style={[styles.legendLabel, { color: colors.textSecondary }]}>{label}</Text>
            </View>
          ))}
        </View>
        <Text style={[styles.section, { color: colors.text }]}>Coming up</Text>
        {trips.length ? trips.map((trip) => (
          <Text key={trip.bookingId} style={[styles.help, { color: colors.text }]}>
            {`${trip.guestFirstName} · ${trip.start} – ${trip.end}`}
          </Text>
        )) : <Text style={[styles.help, { color: colors.textSecondary }]}>No trips this month.</Text>}
        {blocked.length ? (
          <Text style={[styles.help, { color: colors.textSecondary }]}>{`Blocked · ${blocked[0]}${blocked.length > 1 ? ` – ${blocked[blocked.length - 1]}` : ''}`}</Text>
        ) : null}
        <View style={[styles.card, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.read, { color: colors.text }]}>Away for a while?</Text>
          <Text style={[styles.help, { color: colors.textSecondary }]}>Snooze the ride from Manage a ride. Existing trips stay booked.</Text>
        </View>
      </HostingScroll>
      <Sheet visible={!!selectedDay} onClose={() => setSelected(null)} title={selected ? dayTitle(selected) : ''}>
        {selectedDay ? <DaySheet day={selectedDay} tz={tz} bufferLabel={bufferLabel} colors={colors} onTrip={(id) => navigation.navigate('HostBookingDetailsScreen', { bookingId: id })} /> : null}
      </Sheet>
    </View>
  );
}

function DaySheet({ day, tz, bufferLabel, colors, onTrip }) {
  const trips = [...(day.trips || [])].sort((a, b) => a.endMs - b.endMs);
  const returning = trips.find((trip) => trip.role === 'return' || trip.end === day.date);
  const next = trips.find((trip) => trip.role === 'pickup' || (trip.start === day.date && trip !== returning));
  const sameDay = Boolean(returning && next && returning.bookingId !== next.bookingId);
  return (
    <View style={styles.sheet}>
      {sameDay ? <Text style={[styles.chip, { backgroundColor: palette.yellow, color: colors.text }]}>2 trips · same-day turnover</Text> : null}
      {returning ? (
        <Text style={[styles.read, { color: colors.text }]}>{`${clock(returning.endMs, tz)} ${returning.guestFirstName} returns`}</Text>
      ) : null}
      {sameDay ? (
        <Text style={[styles.help, { color: colors.textSecondary }]}>{`Then ${bufferLabel} between trips. No one can book in this window.`}</Text>
      ) : null}
      {next ? (
        <Text style={[styles.read, { color: colors.text }]}>{`${clock(next.startMs, tz)} ${next.guestFirstName} picks up`}</Text>
      ) : null}
      {!returning && !next && trips[0] ? (
        <Text style={[styles.read, { color: colors.text }]}>{`${trips[0].guestFirstName} has this ride`}</Text>
      ) : null}
      {sameDay ? (
        <View style={[styles.card, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.read, { color: colors.text }]}>If the return runs late</Text>
          <Text style={[styles.help, { color: colors.textSecondary }]}>We text the next guest right away. The late return fee goes to you.</Text>
        </View>
      ) : null}
      {[returning, next].filter(Boolean).map((trip) => (
        <Button key={trip.bookingId} label={`View ${trip.guestFirstName}'s trip`} variant="dark" onPress={() => onTrip(trip.bookingId)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 12 },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { fontFamily: fonts.display, fontSize: 24 },
  arrow: { fontFamily: fonts.heavy, fontSize: 28, color: palette.teal, paddingHorizontal: 8 },
  kicker: { fontFamily: fonts.semibold, fontSize: 14 },
  help: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  section: { fontFamily: fonts.heavy, fontSize: 18, marginTop: 8 },
  read: { fontFamily: fonts.heavy, fontSize: 16 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  legendLabel: { fontFamily: fonts.semibold, fontSize: 12 },
  card: { borderRadius: 16, padding: 14, gap: 4 },
  sheet: { gap: 12, paddingBottom: 12 },
  chip: { alignSelf: 'flex-start', overflow: 'hidden', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, fontFamily: fonts.heavy, fontSize: 13 },
  link: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
});
