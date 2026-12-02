import { Ionicons } from '@expo/vector-icons';
import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import HostTripClosedArt from '../components/illustrations/HostTripClosedArt';
import useTripBooking from '../components/trips/useTripBooking';
import { palette } from '../constants/theme';
import { personName } from '../utils/tripsList';

function money(cents) {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

export default function HostTripClosedScreen({ navigation, route }) {
  const { bookingId, preview, noCharges, hostCents, items } = route.params || {};
  const booking = useTripBooking(bookingId);
  const guest = preview ? 'Amara' : personName(booking, 'guest');
  const earned = Number(hostCents || (preview ? 12300 : 0));
  const amount = money(earned);
  const chip = noCharges || earned <= 0 ? '' : (earned % 100 === 0 ? `+$${earned / 100}` : `+$${(earned / 100).toFixed(2)}`);
  const chips = (items?.length ? items : (preview ? [
    { label: '38 extra km' },
    { label: 'Refuel' },
    { label: 'Late return' },
  ] : [])).map((item) => ({
    label: item.label || item.type,
    icon: <Ionicons name="checkmark" size={15} color={palette.deepTeal} />,
  }));
  const pronoun = guest.endsWith('a') ? 'She' : 'They';
  const payoutPending = route.params?.payoutPending
    || booking?.afterTripCharges?.payoutStatus === 'pending'
    || booking?.afterTripCharges?.payoutStatus === 'support';

  return (
    <Celebration
      onClose={() => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' })}
      scene={<HostTripClosedArt amount={chip} />}
      title="Trip closed"
      subtitle={noCharges
        ? `Thanks for hosting ${guest}.`
        : `${guest} has been charged and notified. You get ${amount} in after-trip charges, on top of your trip earnings.`}
      chips={noCharges ? [] : chips}
      note={noCharges
        ? ''
        : payoutPending
          ? 'Payout pending: finish payout setup'
          : `${pronoun} can ask for help within 48 hours. We’ll let you know if ${pronoun === 'She' ? 'she does' : 'they do'}.`}
    >
      <Button label="See trip earnings" onPress={() => navigation.replace('HostBookingDetailsScreen', { bookingId })} />
      <Button label="Back to trips" variant="secondary" onPress={() => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' })} />
    </Celebration>
  );
}
