import { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';

/** Opens the Trips tab on Past, keeping the guest or host choice from the old link. */
export default function RentalHistoryScreen({ navigation }) {
  const route = useRoute();
  const role = route.params?.initialTab === 'host' ? 'host' : route.params?.initialTab === 'guest' ? 'guest' : undefined;
  useEffect(() => {
    navigation.navigate('RentalManagerScreen', { when: 'past', ...(role ? { role } : {}) });
  }, [navigation, role]);
  return null;
}
