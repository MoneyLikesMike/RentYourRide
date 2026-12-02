import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import HostCancelledArt from '../components/illustrations/HostCancelledArt';
import useTripBooking from '../components/trips/useTripBooking';
import { openCrispChat } from '../services/crispChat';
import { personName } from '../utils/tripsList';
import { formatTripRangeShort } from '../utils/tripLocalDate';

/** The host cancelled. Full-screen result, same art as host-cancelled.html. */
export default function HostCancelledScreen({ navigation, route }) {
  const booking = useTripBooking(route.params?.bookingId);
  const host = personName(booking, 'host');
  const when = booking ? formatTripRangeShort(booking.bookingDates, booking.listingSnapshot) : 'these dates';
  const home = () => navigation.navigate('MainTabs', { screen: 'HomeTab' });
  const trips = () => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' });

  return (
    <Celebration
      onClose={trips}
      scene={<HostCancelledArt />}
      title={`${host} had to cancel`}
      subtitle={`Sorry about that. Here are similar rides for ${when}.`}
    >
      <Button label="See similar rides" onPress={home} />
      <Button
        label="Contact support"
        variant="secondary"
        onPress={() => openCrispChat({ topic: 'trip', note: `Trip cancelled by ${host}` })}
      />
    </Celebration>
  );
}
