import { Ionicons } from '@expo/vector-icons';
import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import TripCompleteArt from '../components/illustrations/TripCompleteArt';
import useTripBooking from '../components/trips/useTripBooking';
import { palette } from '../constants/theme';
import { personName } from '../utils/tripsList';
import { backFromTrip } from '../utils/tripNavigation';

const FUEL = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'Full' };

function drivenKm(booking) {
  const start = Number(booking?.guestCheckInReadings?.odometerKm);
  const end = Number(booking?.guestReturnReadings?.odometerKm);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, Math.round(end - start));
}

export default function GuestCheckoutTripCompleteScreen({ navigation, route }) {
  const { bookingId, preview } = route.params || {};
  const booking = useTripBooking(bookingId);
  const host = personName(booking, 'host');
  const km = preview ? 438 : drivenKm(booking);
  const fuel = preview ? '½' : (FUEL[booking?.guestReturnReadings?.fuel] || '');
  const photos = preview
    ? 8
    : (Array.isArray(booking?.guestReturnPhotos) ? booking.guestReturnPhotos.length : Number(booking?.guestReturnReadings?.photoCount) || 0);
  const back = () => backFromTrip(navigation);

  return (
    <Celebration
      onClose={back}
      scene={<TripCompleteArt />}
      title="Trip complete!"
      subtitle={km == null
        ? `${host} has the keys. How was your trip?`
        : `You drove ${km.toLocaleString('en-CA')} km and ${host} has the keys. How was your trip?`}
      chips={[
        { label: `${photos} return photo${photos === 1 ? '' : 's'}`, icon: <Ionicons name="camera-outline" size={15} color={palette.deepTeal} /> },
        ...(fuel ? [{ label: `Fuel ${fuel}`, icon: <Ionicons name="flash-outline" size={15} color={palette.deepTeal} /> }] : []),
        { label: 'Keys returned', icon: <Ionicons name="key-outline" size={15} color={palette.deepTeal} /> },
      ]}
    >
      <Button label="Rate your trip" onPress={() => navigation.replace('GuestHostReviewScreen', { bookingId })} />
      <Button label="Not now" variant="secondary" onPress={back} />
    </Celebration>
  );
}
