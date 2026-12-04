import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import RefundArt from '../components/illustrations/RefundArt';
import useTripBooking from '../components/trips/useTripBooking';
import { formatMoney } from '../utils/tripsList';

export default function TripCancelledScreen({ navigation, route }) {
  const booking = useTripBooking(route.params?.bookingId);
  const card = booking?.selectedPaymentMethod || {};
  const last4 = card.last4 || card.card?.last4;
  const refundParam = Number(route.params?.refund);
  const paid = Number(route.params?.paid ?? booking?.pricing?.grandTotal);
  const refundAmount = Number.isFinite(refundParam)
    ? refundParam
    : Number.isFinite(paid)
      ? paid
      : null;
  const amount = refundAmount != null ? formatMoney(refundAmount) : 'your payment';
  return (
    <Celebration
      onClose={() => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' })}
      scene={<RefundArt />}
      title="Trip cancelled"
      subtitle={
        refundAmount === 0
          ? 'No refund for this cancellation.'
          : last4
            ? `Your refund of ${amount} goes back to the card ending ${last4}.`
            : `Your refund of ${amount} goes back to the card you paid with.`
      }
    >
      <Button label="Find another ride" onPress={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })} />
      <Button
        label="Back to trips"
        variant="secondary"
        onPress={() => navigation.navigate('MainTabs', { screen: 'RentalManagerScreen' })}
      />
    </Celebration>
  );
}
