import { rideTimeZone } from './tripLocalDate';

const DAY_MS = 24 * 60 * 60 * 1000;
const EXTENDABLE = ['confirmed', 'checkin_pending', 'active', 'extended'];

/**
 * Return time for a booking that starts on or just after one of the guest's own trips on the same ride
 * (an auto-extend): the trip's current return time, so only whole days are added. Null when none applies.
 */
export function ownTripReturnTime(ownTrips, startDate, listing) {
  if (!Array.isArray(ownTrips) || !startDate) return null;
  const startMs = startDate.getTime();
  const trip = ownTrips
    .filter((t) => EXTENDABLE.includes(String(t?.status)) && Number.isFinite(Number(t?.bookingDates?.end)))
    .filter((t) => {
      const tripStart = Number(t.bookingDates.start);
      const tripEnd = Number(t.bookingDates.end);
      // The picked day (midnight) falls inside the trip or on the day it ends.
      return startMs + DAY_MS > tripStart && startMs <= tripEnd + DAY_MS - 1;
    })
    .sort((a, b) => Number(b.bookingDates.end) - Number(a.bookingDates.end))[0];
  if (!trip) return null;
  const zone = rideTimeZone(trip.bookingDates, trip.listingSnapshot || listing);
  const label = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(new Date(Number(trip.bookingDates.end)));
  return label.replace(/\s+/g, ' ').trim();
}
