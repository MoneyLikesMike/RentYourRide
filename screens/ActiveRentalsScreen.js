import { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';

/** Opens the Trips tab on Upcoming, keeping the guest or host choice from the old link. */
export default function ActiveRentalsScreen({ navigation }) {
  const route = useRoute();
  const role = route.params?.initialTab === 'host' ? 'host' : route.params?.initialTab === 'guest' ? 'guest' : undefined;
  useEffect(() => {
    navigation.navigate('RentalManagerScreen', { when: 'upcoming', ...(role ? { role } : {}) });
  }, [navigation, role]);
  return null;
}
