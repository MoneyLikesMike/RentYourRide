import { useEffect } from 'react';

/** Old check-in intro. Start check-in opens the upcoming trip, then the camera. */
export default function GuestCheckInScreen({ navigation, route }) {
  const bookingId = route.params?.bookingId;
  useEffect(() => {
    navigation.replace('GuestBookingDetailsScreen', { bookingId });
  }, [navigation, bookingId]);
  return null;
}
