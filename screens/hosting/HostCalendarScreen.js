import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import MonthCalendar from '../../components/ui/MonthCalendar';
import ScreenHeader from '../../components/ui/ScreenHeader';
import Sheet from '../../components/ui/Sheet';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useListings } from '../../context/ListingsContext';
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

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(ymd) {
  const [, month, day] = String(ymd).split('-').map(Number);
  return `${SHORT_MONTHS[month - 1]} ${day}`;
}

function nextDay(ymd) {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(year, month - 1, day + 1);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function blockedRuns(dates) {
  const runs = [];
  [...dates].sort().forEach((date) => {
    const last = runs[runs.length - 1];
    if (last && nextDay(last.end) === date) last.end = date;
    else runs.push({ start: date, end: date });
  });
  return runs.map((run) => (run.start === run.end ? shortDate(run.start) : `${shortDate(run.start)} – ${shortDate(run.end)}`));
}

function dayTitle(date) {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(year, month - 1, day).getDay()];
  return `${weekday}, ${SHORT_MONTHS[month - 1]} ${day}`;
}

function titleWord(word) {
  if (/^\d+$/.test(word)) return word;
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function rideLabel(listing) {
  const vehicle = listing?.vehicleData && typeof listing.vehicleData === 'object' ? listing.vehicleData : {};
  const parts = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).map(String);
  const raw = parts.length ? parts.join(' ') : listing?.title;
  if (!raw) return 'Your ride';
  return String(raw).trim().split(/\s+/).map(titleWord).join(' ');
}

function coverUri(listing) {
  const photos = Array.isArray(listing?.photos) ? listing.photos : [];
  const photo = photos.find((item) => item?.cover && item.uri && item.type !== 'video')
    || photos.find((item) => item?.uri && item.type !== 'video');
  return photo?.uri || null;
}

function tripComingUp(trip, all, tz) {
  const name = trip.guestFirstName || 'Guest';
  const range = trip.start === trip.end ? shortDate(trip.start) : `${shortDate(trip.start)} – ${shortDate(trip.end)}`;
  const earlier = all.find((other) => other.bookingId !== trip.bookingId && other.end === trip.start);
  if (earlier) {
    return `${name} · ${range} · Picks up ${shortDate(trip.start)} at ${clock(trip.startMs, tz)} · same day ${earlier.guestFirstName} returns`;
  }
  return `${name} · ${range} · Returns ${shortDate(trip.end)} at ${clock(trip.endMs, tz)}`;
}

export function monthModel(days) {
  const trips = [];
  const seen = new Set();
  (days || []).forEach((day) => {
    (day.trips || []).forEach((trip) => {
      if (seen.has(trip.bookingId)) return;
      seen.add(trip.bookingId);
      trips.push(trip);
    });
  });
  return {
    trips,
    blocked: (days || []).filter((day) => day.status === 'blocked').map((day) => day.date),
    prices: Object.fromEntries((days || []).filter((day) => day.price != null).map((day) => [day.date, day.price])),
  };
}

export default function HostCalendarScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const listing = useHostingListing(route);
  const { listings } = useListings();
  const rides = (listings || []).filter((item) => item?.id);
  const [listingId, setListingId] = useState(route.params?.listingId || listing?.id);
  useEffect(() => {
    if (!listingId && listing?.id) setListingId(listing.id);
  }, [listingId, listing?.id]);
  const current = rides.find((item) => item.id === listingId) || listing;
  const today = new Date();
  const [month, setMonth] = useState(`${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`);
  const [days, setDays] = useState([]);
  const [selected, setSelected] = useState(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const tz = current?.timeZone || 'America/Winnipeg';

  const load = useCallback(() => {
    if (!listingId) return;
    listingsApi.hostCalendar(listingId, month).then((body) => {
      setDays(Array.isArray(body?.days) ? body.days : []);
    }).catch(() => {});
  }, [listingId, month]);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  const { trips, blocked, prices } = monthModel(days);
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const selectedDay = days.find((day) => day.date === selected);
  const bufferHours = current?.turnoverMinutes === -1 ? null : Math.round((current?.turnoverMinutes ?? 120) / 60);
  const photo = coverUri(current);
  const name = rideLabel(current);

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
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Calendar" onBack={() => navigation.goBack()} accessibilityLabel="Back" />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Pressable
          accessibilityLabel={name}
          onPress={() => setSwitcherOpen(true)}
          style={[styles.switcher, { backgroundColor: colors.fill }]}
        >
          {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : <View style={[styles.photo, { backgroundColor: colors.tinted }]} />}
          <Text style={[styles.rideName, { color: colors.text }]} numberOfLines={1}>{name}</Text>
          <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
        </Pressable>
        <View style={styles.monthRow}>
          <Pressable accessibilityLabel="Previous month" onPress={() => setMonth((value) => shiftMonth(value, -1))}><Text style={styles.arrow}>‹</Text></Pressable>
          <Text style={[styles.month, { color: colors.text }]}>{monthTitle(month)}</Text>
          <Pressable accessibilityLabel="Next month" onPress={() => setMonth((value) => shiftMonth(value, 1))}><Text style={styles.arrow}>›</Text></Pressable>
        </View>
        <Text style={[styles.help, { color: colors.textSecondary }]}>Tap a day to block it. Tap a booked day to see its trips.</Text>
        <MonthCalendar month={month} trips={trips} blocked={blocked} prices={prices} today={todayKey} size="full" onDayPress={toggle} />
        <View style={[styles.card, { backgroundColor: colors.fill }]}>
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
        </View>
        <View style={[styles.card, { backgroundColor: colors.fill }]}>
          <Text style={[styles.section, { color: colors.text }]}>Coming up</Text>
          {trips.map((trip) => (
            <View key={trip.bookingId} style={styles.comingRow}>
              <Text style={[styles.help, { color: colors.text, flex: 1 }]}>{tripComingUp(trip, trips, tz)}</Text>
              <Pressable accessibilityLabel={`View ${trip.guestFirstName}`} onPress={() => navigation.navigate('HostBookingDetailsScreen', { bookingId: trip.bookingId })}>
                <Text style={styles.link}>View</Text>
              </Pressable>
            </View>
          ))}
          {blockedRuns(blocked).map((label) => (
            <Text key={label} style={[styles.help, { color: colors.textSecondary }]}>{label}</Text>
          ))}
          {!trips.length && !blocked.length ? <Text style={[styles.help, { color: colors.textSecondary }]}>Nothing coming up.</Text> : null}
        </View>
        <View style={[styles.card, { backgroundColor: colors.tinted }]}>
          <Text style={[styles.read, { color: colors.text }]}>Away for a while?</Text>
          <Text style={[styles.help, { color: colors.textSecondary }]}>Existing trips stay booked.</Text>
          <Pressable accessibilityRole="link" accessibilityLabel="Snooze">
            <Text style={styles.link}>Snooze</Text>
          </Pressable>
        </View>
      </HostingScroll>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button label="Done" onPress={() => navigation.goBack()} />
      </View>
      <Sheet visible={switcherOpen} onClose={() => setSwitcherOpen(false)} title="Your rides">
        <View style={styles.sheet}>
          {(rides.length ? rides : [current].filter(Boolean)).map((item) => {
            const itemPhoto = coverUri(item);
            const selectedRide = item.id === listingId;
            return (
              <Pressable
                key={item.id}
                accessibilityLabel={rideLabel(item)}
                onPress={() => {
                  setListingId(item.id);
                  setSwitcherOpen(false);
                }}
                style={[styles.switcher, { backgroundColor: selectedRide ? colors.tinted : colors.fill }]}
              >
                {itemPhoto ? <Image source={{ uri: itemPhoto }} style={styles.photo} /> : <View style={[styles.photo, { backgroundColor: colors.tinted }]} />}
                <Text style={[styles.rideName, { color: colors.text }]} numberOfLines={1}>{rideLabel(item)}</Text>
              </Pressable>
            );
          })}
        </View>
      </Sheet>
      <Sheet visible={!!selectedDay} onClose={() => setSelected(null)} title={selected ? dayTitle(selected) : ''}>
        {selectedDay ? (
          <DaySheet
            day={selectedDay}
            tz={tz}
            bufferHours={bufferHours}
            colors={colors}
            onTrip={(id) => navigation.navigate('HostBookingDetailsScreen', { bookingId: id })}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

function DaySheet({ day, tz, bufferHours, colors, onTrip }) {
  const trips = [...(day.trips || [])].sort((a, b) => a.endMs - b.endMs);
  const returning = trips.find((trip) => trip.role === 'return' || trip.end === day.date);
  const next = trips.find((trip) => (trip.role === 'pickup' || trip.start === day.date) && trip.bookingId !== returning?.bookingId);
  const sameDay = Boolean(returning && next);
  const rows = [
    returning ? { key: 'return', time: clock(returning.endMs, tz), label: `${returning.guestFirstName} returns`, color: palette.teal } : null,
    sameDay ? { key: 'gap', time: '', label: bufferHours == null ? 'Next day' : `Your ${bufferHours} hours between trips`, detail: 'No one can book in this window.', color: colors.textTertiary } : null,
    next ? { key: 'pickup', time: clock(next.startMs, tz), label: `${next.guestFirstName} picks up`, color: '#1F6F68' } : null,
  ].filter(Boolean);
  return (
    <View style={styles.sheet}>
      {sameDay ? <Text style={[styles.chip, { backgroundColor: palette.yellow, color: colors.text }]}>2 trips · same-day turnover</Text> : null}
      <View style={styles.timeline}>
        {rows.map((row, index) => (
          <View key={row.key} style={styles.timeRow}>
            <Text style={[styles.time, { color: colors.text }]}>{row.time}</Text>
            <View style={styles.rail}>
              <View style={[styles.railDot, { backgroundColor: row.color }]} />
              {index < rows.length - 1 ? <View style={[styles.railLine, { backgroundColor: colors.separator }]} /> : null}
            </View>
            <View style={styles.timeCopy}>
              <Text style={[styles.read, { color: colors.text }]}>{row.label}</Text>
              {row.detail ? <Text style={[styles.help, { color: colors.textSecondary }]}>{row.detail}</Text> : null}
            </View>
          </View>
        ))}
      </View>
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
  scroll: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  switcher: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 10 },
  photo: { width: 44, height: 44, borderRadius: 12 },
  rideName: { flex: 1, fontFamily: fonts.heavy, fontSize: 16 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
  comingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  timeline: { gap: 0 },
  timeRow: { flexDirection: 'row', gap: 10, minHeight: 56 },
  time: { width: 76, fontFamily: fonts.heavy, fontSize: 14 },
  rail: { width: 16, alignItems: 'center' },
  railDot: { width: 12, height: 12, borderRadius: 6, marginTop: 4 },
  railLine: { width: 2, flex: 1, marginTop: 2 },
  timeCopy: { flex: 1, gap: 2, paddingBottom: 12 },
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
