import { useEffect, useState } from 'react';
import Button from '../../components/ui/Button';
import Celebration from '../../components/ui/Celebration';
import ExtensionApprovedArt from '../../components/illustrations/ExtensionApprovedArt';
import RequestAcceptedArt from '../../components/illustrations/RequestAcceptedArt';
import RequestDeclinedArt from '../../components/illustrations/RequestDeclinedArt';
import ReviewSentArt from '../../components/illustrations/ReviewSentArt';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import { devFinishBooking, getBooking } from '../../services/bookingsApi';
import { getHostNetEarnings } from '../../utils/hostBookingEarnings';
import { blockedChip, bookingSpan, pickupSentence } from '../../utils/hostTripCopy';
import { formatZoneWhen } from '../../utils/guestPickupTimes';
import { navigateRootStack } from '../../utils/navigateRootStack';

function guest(booking) {
  return String(booking?.guestName || 'Guest').trim().split(' ')[0] || 'Guest';
}

function useFreshBooking(bookingId) {
  const { getBookingById } = useGuestBookings();
  const [fresh, setFresh] = useState(null);
  useEffect(() => {
    if (!bookingId) return undefined;
    getBooking(bookingId).then(setFresh).catch(() => {});
    return undefined;
  }, [bookingId]);
  return fresh || getBookingById(bookingId);
}

export function RequestAcceptedScreen({ navigation, route }) {
  const booking = useFreshBooking(route.params?.bookingId);
  const name = guest(booking);
  const earn = booking ? getHostNetEarnings(booking) : 0;
  const span = bookingSpan(booking);
  const chips = [
    span ? { label: blockedChip(span) } : null,
    { label: `You earn $${Number(earn || 0).toFixed(2)}` },
  ].filter(Boolean);
  return (
    <Celebration
      title="Trip confirmed!"
      subtitle={booking ? pickupSentence(booking) : 'The trip is on your calendar.'}
      scene={<RequestAcceptedArt month={span?.month} days={span?.days} initial={name.charAt(0)} />}
      chips={chips}
      note="We'll remind you both the day before."
      onClose={() => navigation.popToTop()}
    >
      <Button label="See the trip" onPress={() => navigation.replace('HostBookingDetailsScreen', { bookingId: route.params?.bookingId })} />
      <Button label={`Message ${name}`} variant="outline" onPress={() => navigation.navigate('ChatThreadScreen', { bookingId: route.params?.bookingId })} />
    </Celebration>
  );
}

export function RequestDeclinedScreen({ navigation, route }) {
  const booking = useFreshBooking(route.params?.bookingId);
  const span = bookingSpan(booking);
  return (
    <Celebration
      title="Request declined"
      subtitle="The guest is not charged."
      scene={<RequestDeclinedArt month={span?.month} days={span?.days} />}
      onClose={() => navigation.popToTop()}
    >
      <Button label="Back to trips" variant="outline" onPress={() => navigation.popToTop()} />
      <Button label="Block those dates" onPress={() => navigateRootStack(navigation, 'ListRideStack', { screen: 'HostCalendarScreen', params: { listingId: booking?.listingId } })} />
    </Celebration>
  );
}

export function ExtensionApprovedScreen({ navigation, route }) {
  const bookingId = route.params?.bookingId;
  const booking = useFreshBooking(bookingId);
  const extra = route.params?.extra;
  const tz = booking?.bookingDates?.timeZone;
  const fromMs = Number(route.params?.fromMs || booking?.extension?.previousEndMs);
  const toMs = Number(route.params?.toMs || booking?.extension?.newEndMs);
  const from = fromMs ? formatZoneWhen(fromMs, tz) : null;
  const to = toMs ? formatZoneWhen(toMs, tz) : null;
  const chips = [
    to ? { label: `${to.monthShort} ${to.day} blocked` } : null,
    extra ? { label: `+$${Number(extra).toFixed(2)}` } : null,
  ].filter(Boolean);
  return (
    <Celebration
      title="Extension approved"
      subtitle="The extra time is on the trip."
      scene={(
        <ExtensionApprovedArt
          month={to?.monthUp || from?.monthUp}
          fromDay={from ? String(from.day) : undefined}
          toDay={to ? String(to.day) : undefined}
        />
      )}
      chips={chips}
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
