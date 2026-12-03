import { useMemo } from 'react';
import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import TripStartedArt from '../components/illustrations/TripStartedArt';
import useTripBooking from '../components/trips/useTripBooking';
import { formatReturnMoment } from '../utils/tripLocalDate';
import { rideLabel } from '../utils/rideLabel';

const FUEL = { E: 'E', '1/4': '¼', '1/2': '½', '3/4': '¾', F: 'F' };

export default function TripStartedScreen({ navigation, route }) {
  const { bookingId } = route.params || {};
  const booking = useTripBooking(bookingId);
  const title = rideLabel(booking?.listingSnapshot);
  const when = booking ? formatReturnMoment(booking.bookingDates, booking.listingSnapshot) : '';
  const subtitle = booking
    ? `Your trip has started. Return the ${title}${when ? ` by ${when}` : ''}.`
    : 'Your trip has started.';
  const fuel = FUEL[booking?.guestCheckInReadings?.fuel || route.params?.fuel] || '';
  const photos = useMemo(() => {
    const list = booking?.guestCheckInPhotos;
    if (Array.isArray(list) && list.length) return list.length;
    const count = Number(booking?.guestCheckInReadings?.photoCount ?? route.params?.photoCount);
    return Number.isFinite(count) && count > 0 ? count : 0;
  }, [booking, route.params?.photoCount]);
  const go = () => navigation.reset({
    index: 1,
    routes: [
      { name: 'RentalManagerScreen' },
      { name: 'GuestBookingDetailsScreen', params: { bookingId } },
    ],
  });

  return (
    <Celebration
      title="You're on your way!"
      subtitle={subtitle}
      scene={<TripStartedArt />}
      chips={[
        { label: 'Agreement signed' },
        { label: photos === 1 ? '1 photo saved' : `${photos} photos saved` },
        ...(fuel ? [{ label: `Fuel ${fuel}` }] : []),
      ]}
      note="Drive safe. Help is in your trip if anything comes up."
      onClose={go}
    >
      <Button label="Go to my trip" onPress={go} />
    </Celebration>
  );
}
