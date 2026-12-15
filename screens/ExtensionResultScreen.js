import { CommonActions } from '@react-navigation/native';
import Button from '../components/ui/Button';
import Celebration from '../components/ui/Celebration';
import ExtensionApprovedArt from '../components/illustrations/ExtensionApprovedArt';
import ExtensionDeclinedArt from '../components/illustrations/ExtensionDeclinedArt';
import ExtensionRequestedArt from '../components/illustrations/ExtensionRequestedArt';
import useTripBooking from '../components/trips/useTripBooking';
import { openBookingChat } from '../utils/openBookingChat';
import { formatMoney, personName } from '../utils/tripsList';
import { formatReturnMoment, tripWallDate } from '../utils/tripLocalDate';
import { formatAddressLine } from '../utils/formatAddress';
import { Linking } from 'react-native';

/** Extension requested, approved, or declined. Opened from the trip and from a push tap. */
export default function ExtensionResultScreen({ navigation, route }) {
  const { bookingId, outcome = 'requested', amount } = route.params || {};
  const days = route.params?.days == null ? null : Number(route.params.days);
  const booking = useTripBooking(bookingId);
  const scene = sceneDays(booking, outcome, route.params?.newEndMs, route.params?.previousEndMs, days);
  const host = personName(booking, 'host');
  const endMs = Number(route.params?.newEndMs) || Number(booking?.bookingDates?.end || 0);
  const when = booking
    ? formatReturnMoment(
      outcome === 'declined'
        ? booking.bookingDates
        : { ...booking.bookingDates, end: endMs, endDate: undefined, endTime: undefined },
      booking.listingSnapshot,
    )
    : 'the return time';
  const back = () => {
    let nav = navigation;
    while (nav?.getParent?.()) nav = nav.getParent();
    const routes = [
      { name: 'HomeTab' },
      {
        name: 'RentalManagerScreen',
        state: {
          index: 1,
          routes: [
            { name: 'RentalManagerScreen', params: { role: 'guest', when: 'upcoming' } },
            { name: 'GuestBookingDetailsScreen', params: { bookingId } },
          ],
        },
      },
      { name: 'ChatScreen' },
      { name: 'ProfileScreen' },
    ];
    (nav || navigation).dispatch(CommonActions.reset({
      index: 0,
      routes: [{ name: 'MainTabs', state: { index: 1, routes } }],
    }));
  };

  if (outcome === 'approved') {
    // Admin merged another trip into this one: one outcome, the server adds up both rows.
    const combined = !route.params?.newEndMs && typeof booking?.extension?.merged?.tripNumber === 'string'
      ? booking.extension.merged.tripNumber
      : '';
    return (
      <Celebration
        onClose={back}
        scene={<ExtensionApprovedArt fromDay={scene.fromDay} toDay={scene.toDay} month={scene.month} />}
        title={combined ? 'Your trips are combined' : 'Trip extended!'}
        subtitle={combined ? `${combined} is now part of this trip. New return: ${when}.` : `New return: ${when}.`}
        chips={scene.extraDays ? [{ label: `+${scene.extraDays} day${scene.extraDays === 1 ? '' : 's'}` }] : []}
      >
        <Button label="Back to my trip" onPress={back} />
      </Celebration>
    );
  }

  if (outcome === 'declined') {
    const address = formatAddressLine(booking?.pickupAddress);
    return (
      <Celebration
        onClose={back}
        scene={<ExtensionDeclinedArt fromDay={scene.fromDay} month={scene.month} returnLabel={scene.label} toDay={scene.toDay} />}
        title="Extension not approved"
        subtitle={`Please return the ride by ${when}.`}
      >
        <Button
          label="Get directions"
          onPress={() => address && Linking.openURL(`http://maps.apple.com/?daddr=${encodeURIComponent(address)}`)}
        />
        <Button label="Message host" variant="secondary" onPress={() => openBookingChat(navigation, bookingId)} />
      </Celebration>
    );
  }

  const cost = Number.isFinite(Number(amount)) ? Number(amount) : null;
  return (
    <Celebration
      onClose={back}
      scene={<ExtensionRequestedArt fromDay={scene.fromDay} toDay={scene.toDay} month={scene.month} />}
      title="Request sent"
      subtitle={`${host} has been asked to extend your trip to ${when}. Until they approve, your return time stays the same.`}
      chips={[
        { label: `+${days || 1} day${(days || 1) === 1 ? '' : 's'}` },
        ...(cost == null ? [] : [{ label: `${formatMoney(cost)} if approved` }]),
      ]}
    >
      <Button label="Back to my trip" onPress={back} />
      <Button label={`Message ${host}`} variant="secondary" onPress={() => openBookingChat(navigation, bookingId)} />
    </Celebration>
  );
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_UP = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAY = 24 * 60 * 60 * 1000;

function wallDay(booking, ms) {
  const dates = { ...(booking?.bookingDates || {}), end: ms, endDate: undefined, endTime: undefined };
  const end = tripWallDate(dates, 'end', booking?.listingSnapshot);
  if (!end) return { day: '', month: '', label: '' };
  return { day: String(end.d), month: MONTHS_UP[end.m - 1], label: `${MONTHS[end.m - 1]} ${end.d}` };
}

function sceneDays(booking, outcome, paramEnd, paramPrev, paramDays) {
  if (!booking) return { fromDay: '', toDay: '', month: '', label: '', extraDays: null };
  const ext = booking.extension || {};
  const current = Number(booking.bookingDates?.end) || 0;
  const nextMs = Number(paramEnd) || Number(ext.newEndMs) || current;
  const prevMs = Number(paramPrev) || Number(ext.previousEndMs) || (nextMs ? nextMs - DAY : 0);
  const keptMs = outcome === 'declined' && ext.status === 'declined' ? (Number(ext.previousEndMs) || current) : current;
  // Requested and approved both show the NEW return date; requested starts from the current one.
  const showsNew = outcome === 'approved' || outcome === 'requested';
  const shownMs = showsNew ? nextMs : keptMs;
  const fromMs = outcome === 'approved' ? prevMs : outcome === 'requested' ? (Number(paramPrev) || Number(ext.previousEndMs) || current) : keptMs;
  const shown = wallDay(booking, shownMs);
  const from = wallDay(booking, fromMs);
  const tried = outcome === 'declined' && ext.status === 'declined' ? wallDay(booking, Number(ext.newEndMs)) : null;
  const extraDays = outcome === 'approved' && prevMs && nextMs
    ? (Number.isFinite(paramDays) && paramDays > 0
      ? paramDays
      : Number(ext.days) > 0 ? Number(ext.days) : Math.max(1, Math.round((nextMs - prevMs) / DAY)))
    : null;
  return {
    fromDay: from.day,
    toDay: showsNew ? shown.day : (tried?.day || ''),
    month: shown.month,
    label: shown.label,
    extraDays,
  };
}
