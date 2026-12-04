import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';
import StateArt from '../components/states/StateArt';
import { useListings } from '../context/ListingsContext';
import { searchAndOpenResults } from '../utils/openRideSearch';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function bookedRangeLabel(bookingDates) {
  const start = Number(bookingDates?.start);
  const end = Number(bookingDates?.end);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'those dates';
  const a = new Date(start);
  const b = new Date(end);
  const left = `${MONTHS[a.getMonth()]} ${a.getDate()}`;
  const right = a.getMonth() === b.getMonth() ? String(b.getDate()) : `${MONTHS[b.getMonth()]} ${b.getDate()}`;
  return `${left} – ${right}`;
}

export function isDatesTakenError(err) {
  return /no longer available|blocked by the host|already booked|just got booked/i.test(String(err?.message || ''));
}

export default function DatesJustBookedScreen({ navigation, route }) {
  const { getListingsByCity, mergeRemoteListings } = useListings();
  const range = route?.params?.range || 'those dates';
  const listing = route?.params?.listing;
  const bookingDates = route?.params?.bookingDates;
  return (
    <ResultScreen
      hideBack
      title="Those dates just got booked"
      subtitle={`Someone booked ${range} a moment ago.`}
      illustration={<StateArt name="calendar-outline" />}
    >
      <Button
        label="Pick new dates"
        onPress={() => navigation.replace('CalendarScreen', {
          mode: 'booking',
          listing,
          bookingDates,
          bookingSessionKey: Date.now(),
        })}
      />
      <Button
        label="See similar rides"
        variant="secondary"
        onPress={() => {
          const city = listing?.city || listing?.pickupCity || '';
          searchAndOpenResults(navigation, { getListingsByCity, mergeRemoteListings }, {
            searchInput: listing?.pickupAddress || city,
            explicitCity: city,
            latitude: listing?.latitude,
            longitude: listing?.longitude,
            bookingDates,
            replace: true,
          }).catch(() => navigation.goBack());
        }}
      />
    </ResultScreen>
  );
}
