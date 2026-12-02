import { useEffect } from 'react';
import { View } from 'react-native';

/**
 * Older bookings land here. The screen is now Request sent or You're booked.
 */
export default function BookingRequestConfirmationScreen({ navigation, route }) {
  useEffect(() => {
    const instant = route.params?.listing?.instantBooking === true;
    navigation.replace(instant ? 'YoureBookedScreen' : 'RequestSentScreen', route.params);
  }, [navigation, route.params]);

  return <View />;
}
