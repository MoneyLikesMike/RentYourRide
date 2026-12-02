import { useEffect, useState } from 'react';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import * as bookingsApi from '../../services/bookingsApi';

/** The trip from memory, or loaded from the API so a real booking can open. */
export default function useTripBooking(bookingId) {
  const { getBookingById } = useGuestBookings();
  const known = bookingId ? getBookingById(bookingId) : null;
  const [fetched, setFetched] = useState(null);

  useEffect(() => {
    if (!bookingId) return undefined;
    let live = true;
    bookingsApi.getBooking(bookingId).then((row) => {
      if (!live || !row?.id) return;
      setFetched(row);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [bookingId]);

  // The server copy includes photos and readings the in-memory trip may not.
  return fetched || known;
}
