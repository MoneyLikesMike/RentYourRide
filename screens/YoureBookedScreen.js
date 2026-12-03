import { useEffect, useState } from 'react';
import { Alert, Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import OutcomeFrame from '../components/booking/OutcomeFrame';
import InstantBookedArt from '../components/illustrations/InstantBookedArt';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { timeStringFromMinutes, getTimeToMinutes } from '../utils/bookingDatesDefaults';
import { formatTripRangeShort, tripStartLabel } from '../utils/tripLocalDate';
import { openBookingChat } from '../utils/openBookingChat';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { isRemoteBookingId } from '../utils/bookingId';
import { rideLabel } from '../utils/rideLabel';

function hostFirstName(listing) {
  const name = listing?.hostName || 'your host';
  return name.split(' ')[0] || name;
}

function tripInstant(bookingDates, which) {
  const ms = Number(bookingDates?.[which === 'end' ? 'end' : 'start']);
  return Number.isFinite(ms) ? new Date(ms) : null;
}

function hasStreetAddress(value) {
  return /^\d+\s+[A-Za-z]/.test(String(value || '').trim());
}

function openTrip(navigation, bookingId) {
  navigation.navigate('MainTabs', {
    screen: 'RentalManagerScreen',
    params: { screen: 'GuestBookingDetailsScreen', params: { bookingId }, initial: false },
  });
}

export default function YoureBookedScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { listing = {}, bookingDates = {}, bookingId = null, pickupAddress = '' } = route.params || {};
  const { refreshBookingsFromApi, pendingRequests, activeRentals } = useGuestBookings();
  const [calendarBusy, setCalendarBusy] = useState(false);
  const startLabel = tripStartLabel(bookingDates, listing);
  const ride = rideLabel(listing);
  const photo = Array.isArray(listing.photos) ? listing.photos[0] : null;
  const range = formatTripRangeShort(bookingDates, listing);
  const pickupTime = bookingDates?.startTime
    ? timeStringFromMinutes(getTimeToMinutes(bookingDates.startTime))
    : '';
  const city = listing.city || '';
  const when = [pickupTime ? `${pickupTime} pickup` : '', city].filter(Boolean).join(' · ');
  const known = [...activeRentals, ...pendingRequests].find(
    (booking) => bookingId != null && String(booking.id) === String(bookingId),
  );
  const fromBooking = known
    ? (known.deliveryEnabled && known.dropoffAddress ? known.dropoffAddress : known.pickupAddress)
    : '';
  const address = hasStreetAddress(fromBooking || pickupAddress)
    ? String(fromBooking || pickupAddress).trim()
    : '';

  useEffect(() => {
    if (isRemoteBookingId(bookingId)) refreshBookingsFromApi();
  }, [bookingId, refreshBookingsFromApi]);

  const resolveId = async () => {
    let id = bookingId;
    if (!isRemoteBookingId(id)) {
      await refreshBookingsFromApi();
      const listingId = listing?.id != null ? String(listing.id) : '';
      const match = [...pendingRequests, ...activeRentals].find((booking) => {
        const snapId = booking.listingSnapshot?.id != null ? String(booking.listingSnapshot.id) : '';
        return listingId && snapId === listingId && isRemoteBookingId(booking.id);
      });
      if (match?.id) id = match.id;
    }
    return id;
  };

  const addToCalendar = async () => {
    if (calendarBusy) return;
    setCalendarBusy(true);
    try {
      const Calendar = require('expo-calendar');
      const permission = await Calendar.requestCalendarPermissionsAsync();
      if (permission.status !== 'granted') {
        Alert.alert('Calendar', 'Allow calendar access to add this trip.');
        return;
      }
      const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
      const target = calendars.find((item) => item.allowsModifications) || calendars[0];
      if (!target) {
        Alert.alert('Calendar', 'No calendar on this phone can take a new event.');
        return;
      }
      const eventStart = tripInstant(bookingDates, 'start') || new Date();
      const eventEnd = tripInstant(bookingDates, 'end') || new Date(eventStart.getTime() + 60 * 60 * 1000);
      await Calendar.createEventAsync(target.id, {
        title: `${ride} with ${hostFirstName(listing)}`,
        startDate: eventStart,
        endDate: eventEnd,
        location: address || city || undefined,
        notes: 'Pickup for your Rent Your Ride trip.',
      });
      Alert.alert('Added to calendar', 'This trip is on your calendar.');
    } catch (e) {
      Alert.alert('Calendar', e?.message || 'The calendar could not be opened. Rebuild the app after installing the calendar module.');
    } finally {
      setCalendarBusy(false);
    }
  };

  const directions = () => {
    if (!address) return;
    Linking.openURL(`http://maps.apple.com/?daddr=${encodeURIComponent(address)}`);
  };

  return (
    <OutcomeFrame
      title="You're "
      highlight="booked!"
      subtitle={
        startLabel
          ? `Your ${ride} is ready for ${startLabel.monthTitle} ${startLabel.day}. No waiting on the host.`
          : `Your ${ride} is ready. No waiting on the host.`
      }
      art={<InstantBookedArt month={startLabel ? startLabel.month : 'NOV'} day={startLabel ? String(startLabel.day) : '27'} />}
      onClose={() => navigation.popToTop()}
      primary={{ label: 'View my trip', onPress: async () => openTrip(navigation, await resolveId()) }}
      secondary={{ label: 'Message host', onPress: async () => openBookingChat(navigation, await resolveId()) }}
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.separator }]}>
        <View style={styles.summary}>
          {photo ? <Image source={{ uri: photo }} style={styles.photo} /> : <View style={[styles.photo, { backgroundColor: colors.fill }]} />}
          <View style={styles.summaryText}>
            <Text style={[styles.range, { color: colors.text }]}>{range}</Text>
            {when ? <Text style={[styles.when, { color: colors.textSecondary }]}>{when}</Text> : null}
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={addToCalendar} style={[styles.row, { borderTopColor: colors.separator }]}>
          <Text style={[styles.rowLabel, { color: colors.text }]}>Add to calendar</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !address }}
          disabled={!address}
          onPress={directions}
          style={[styles.row, { borderTopColor: colors.separator, opacity: address ? 1 : 0.45 }]}
        >
          <View>
            <Text style={[styles.rowLabel, { color: colors.text }]}>Get directions</Text>
            <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>
              {address || 'Pickup spot from your host'}
            </Text>
          </View>
        </Pressable>
      </View>
    </OutcomeFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 18,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  summary: { flexDirection: 'row', gap: 12, padding: 14, alignItems: 'center' },
  photo: { width: 84, height: 64, borderRadius: 12 },
  summaryText: { flex: 1, gap: 4 },
  range: { fontFamily: fonts.heavy, fontSize: 16 },
  when: { fontFamily: fonts.semibold, fontSize: 13 },
  row: {
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rowLabel: { fontFamily: fonts.heavy, fontSize: 16 },
  rowDetail: { fontFamily: fonts.semibold, fontSize: 13, marginTop: 2 },
});
