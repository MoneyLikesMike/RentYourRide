import Button from '../../components/ui/Button';
import Celebration from '../../components/ui/Celebration';
import ExtensionApprovedArt from '../../components/illustrations/ExtensionApprovedArt';
import RequestAcceptedArt from '../../components/illustrations/RequestAcceptedArt';
import RequestDeclinedArt from '../../components/illustrations/RequestDeclinedArt';
import ReviewSentArt from '../../components/illustrations/ReviewSentArt';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import { devFinishBooking } from '../../services/bookingsApi';
import { getHostNetEarnings } from '../../utils/hostBookingEarnings';
import { navigateRootStack } from '../../utils/navigateRootStack';

function guest(booking) {
  return String(booking?.guestName || 'Guest').trim().split(' ')[0] || 'Guest';
}

export function RequestAcceptedScreen({ navigation, route }) {
  const { getBookingById } = useGuestBookings();
  const booking = getBookingById(route.params?.bookingId);
  const name = guest(booking);
  const earn = booking ? getHostNetEarnings(booking) : 0;
  return (
    <Celebration
      title="Trip confirmed!"
      subtitle={booking?.bookingDates?.startTime ? `Pickup is at ${booking.bookingDates.startTime}.` : 'The trip is on your calendar.'}
      scene={<RequestAcceptedArt />}
      chips={[{ label: `You earn $${Number(earn || 0).toFixed(2)}` }]}
      note="We'll remind you both the day before."
      onClose={() => navigation.popToTop()}
    >
      <Button label="See the trip" onPress={() => navigation.replace('HostBookingDetailsScreen', { bookingId: route.params?.bookingId })} />
      <Button label={`Message ${name}`} variant="outline" onPress={() => navigation.navigate('ChatThreadScreen', { bookingId: route.params?.bookingId })} />
    </Celebration>
  );
}

export function RequestDeclinedScreen({ navigation, route }) {
  const { getBookingById } = useGuestBookings();
  const booking = getBookingById(route.params?.bookingId);
  return (
    <Celebration
      title="Request declined"
      subtitle="The guest is not charged."
      scene={<RequestDeclinedArt />}
      onClose={() => navigation.popToTop()}
    >
      <Button label="Back to trips" variant="outline" onPress={() => navigation.popToTop()} />
      <Button label="Block those dates" onPress={() => navigateRootStack(navigation, 'ListRideStack', { screen: 'HostCalendarScreen', params: { listingId: booking?.listingId } })} />
    </Celebration>
  );
}

export function ExtensionApprovedScreen({ navigation, route }) {
  const bookingId = route.params?.bookingId;
  const extra = route.params?.extra;
  return (
    <Celebration
      title="Extension approved"
      subtitle="The extra time is on the trip."
      scene={<ExtensionApprovedArt />}
      chips={extra ? [{ label: `+$${Number(extra).toFixed(2)}` }] : []}
      onClose={() => navigation.popToTop()}
    >
      <Button label="See the trip" onPress={() => navigation.replace('HostBookingDetailsScreen', { bookingId })} />
      {typeof __DEV__ !== 'undefined' && __DEV__ ? (
        <Button label="End this trip" variant="outline" onPress={async () => {
          await devFinishBooking(bookingId);
          navigation.replace('HostReviewGuestScreen', { bookingId });
        }} />
      ) : null}
    </Celebration>
  );
}

export function ReviewSentScreen({ navigation }) {
  return (
    <Celebration
      title="Thanks for your review!"
      subtitle="Reviews are shared when you both have reviewed, or after 14 days."
      scene={<ReviewSentArt />}
      onClose={() => navigation.popToTop()}
    >
      <Button label="Back to trips" onPress={() => navigation.popToTop()} />
    </Celebration>
  );
}
