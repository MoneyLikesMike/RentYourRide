import Button from '../../components/ui/Button';
import Celebration from '../../components/ui/Celebration';
import ListingLiveArt from '../../components/illustrations/ListingLiveArt';
import { rideLabel } from '../../utils/rideLabel';

export default function ListingLiveScreen({ navigation, route }) {
  const listing = route.params?.listing || {};
  const name = rideLabel(listing).replace(/^\d+\s+/, '') || 'ride';
  const city = String(listing.city || 'your city').split(',')[0];
  const daily = Number(listing.pricePerDay);
  const price = daily > 0 ? `$${Math.round(daily)}` : '';
  const chips = [
    listing.instantBooking ? { label: 'Instant book on' } : null,
    listing.smartPricing ? { label: 'Smart pricing on' } : null,
    route.params?.payoutsReady ? { label: 'Payouts ready' } : null,
  ].filter(Boolean);
  return (
    <Celebration
      title="You're live"
      subtitle={`Your ${name} is now showing to guests in ${city}.`}
      scene={<ListingLiveArt name={name} price={price || '$0'} city={city} />}
      chips={chips}
      onClose={() => navigation.getParent()?.navigate('MainTabs', { screen: 'ProfileScreen', params: { screen: 'YourRidesScreen', initial: false } })}
    >
      <Button label="Go to your rides" onPress={() => navigation.getParent()?.navigate('MainTabs', { screen: 'ProfileScreen', params: { screen: 'YourRidesScreen', initial: false } })} />
    </Celebration>
  );
}
