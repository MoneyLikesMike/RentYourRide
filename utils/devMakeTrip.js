import { Alert } from 'react-native';
import { navigationRef } from '../navigation/navigationRef';
import * as bookingsApi from '../services/bookingsApi';
import * as listingsApi from '../services/listingsApi';
import * as paymentsApi from '../services/paymentsApi';
import * as usersApi from '../services/usersApi';

function ymdPlus(days, tz) {
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

/**
 * Dev only. Books a real bedev trip on someone else's instant-book ride
 * with the signed-in guest's saved card, then opens that trip.
 */
export async function devMakeTrip(options = {}) {
  try {
    const me = await usersApi.getMe();
    const methods = await paymentsApi.listPaymentMethods();
    const card = (Array.isArray(methods) ? methods : []).find((item) => item?.isDefault) || methods?.[0];
    if (!card?.id) throw new Error('No saved card on this account');
    const rows = await listingsApi.searchListings({});
    const list = Array.isArray(rows) ? rows : [];
    const wanted = String(options.title || '').trim().toLowerCase();
    const pool = wanted
      ? list.filter((listing) => String(listing.title || '').toLowerCase().includes(wanted))
      : list;
    const ordered = [...pool].sort((a, b) => Number(Boolean(b.instantBooking)) - Number(Boolean(a.instantBooking)));
    if (!ordered.length) throw new Error(`No rides came back (${Array.isArray(rows) ? rows.length : typeof rows})`);
    const startIn = wanted ? 0 : 2;
    const endIn = wanted ? 1 : 4;
    const startDate = ymdPlus(startIn, 'America/Winnipeg');
    const endDate = ymdPlus(endIn, 'America/Winnipeg');
    let row = null;
    let lastError = null;
    for (const listing of ordered) {
      const tz = listing.timeZone || 'America/Winnipeg';
      try {
        row = await bookingsApi.createBooking({
          listingId: listing.id,
          listingSnapshot: listing,
          bookingDates: {
            start: Date.now() + startIn * 24 * 60 * 60 * 1000,
            end: Date.now() + endIn * 24 * 60 * 60 * 1000,
            startDate,
            endDate,
            startTime: '10:00 AM',
            endTime: '10:00 AM',
            timeZone: tz,
          },
          instantBooking: Boolean(listing.instantBooking),
          selectedPaymentMethod: {
            id: card.id,
            brand: card.brand,
            last4: card.last4,
            type: card.type || 'card',
          },
          guestName: [me?.firstName, me?.lastName].filter(Boolean).join(' '),
        }, `dev_trip_${listing.id}_${Date.now()}`);
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!row) throw new Error(lastError?.message || 'No ride could be booked');
    const bookingId = row?.id;
    if (!bookingId) throw new Error('Booking did not save');
    global.__ryrDevBookingId = bookingId;
    if (navigationRef.isReady()) {
      navigationRef.navigate('MainTabs', {
        screen: 'RentalManagerScreen',
        params: {
          screen: 'GuestBookingDetailsScreen',
          params: { bookingId },
          initial: false,
          initial: false,
        },
      });
    }
    return row;
  } catch (error) {
    Alert.alert('Could not book', error?.message || 'Try again.');
    throw error;
  }
}
