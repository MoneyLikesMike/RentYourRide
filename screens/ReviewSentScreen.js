import { CommonActions } from '@react-navigation/native';
import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import ReviewSentArt from '../components/illustrations/ReviewSentArt';
import useTripBooking from '../components/trips/useTripBooking';
import { listingFromBookingSnapshot } from '../utils/bookingListing';

function rootNavigation(navigation) {
  let nav = navigation;
  while (nav?.getParent?.()) nav = nav.getParent();
  return nav || navigation;
}

function tabsReset(index, extra) {
  const routes = [
    { name: 'HomeTab' },
    { name: 'RentalManagerScreen' },
    { name: 'ChatScreen' },
    { name: 'ProfileScreen' },
  ];
  routes[index] = { ...routes[index], ...extra };
  return CommonActions.reset({
    index: 0,
    routes: [{ name: 'MainTabs', state: { index, routes } }],
  });
}

/** Trips tab, Guest, Past. Works from the root review screen and from a trip stack. */
function goToPastTrips(navigation) {
  rootNavigation(navigation).dispatch(tabsReset(1, {
    state: {
      routes: [{ name: 'RentalManagerScreen', params: { role: 'guest', when: 'past' } }],
    },
  }));
}

export default function ReviewSentScreen({ navigation, route }) {
  const { bookingId } = route.params || {};
  const booking = useTripBooking(bookingId);
  const done = () => goToPastTrips(navigation);
  const again = () => {
    const listing = booking ? listingFromBookingSnapshot(booking) : null;
    const root = rootNavigation(navigation);
    if (!listing?.id) {
      done();
      return;
    }
    root.dispatch(tabsReset(0, {
      state: {
        routes: [
          { name: 'HomeScreen' },
          { name: 'VehicleDetailScreen', params: { listing } },
        ],
        index: 1,
      },
    }));
  };

  return (
    <Celebration
      onClose={done}
      scene={<ReviewSentArt />}
      title="Thanks for your review!"
      subtitle="Other guests will see it on the ride."
    >
      <Button label="Done" onPress={done} />
      <Button label="Book this ride again" variant="secondary" onPress={again} />
    </Celebration>
  );
}
