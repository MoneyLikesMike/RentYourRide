import { useEffect } from 'react';

/** Opens the Trips tab on Upcoming. The old request list stays registered for existing links. */
export default function RentalRequestScreen({ navigation }) {
  useEffect(() => {
    navigation.navigate('RentalManagerScreen', { when: 'upcoming' });
  }, [navigation]);
  return null;
}
