import { useEffect } from 'react';
import { useRoute } from '@react-navigation/native';

/** Opens the Trips tab on Past. Signed agreements live with finished trips. */
export default function RentalAgreementsScreen({ navigation }) {
  const route = useRoute();
  const role = route.params?.initialTab === 'host' ? 'host' : route.params?.initialTab === 'guest' ? 'guest' : undefined;
  useEffect(() => {
    navigation.navigate('RentalManagerScreen', { when: 'past', ...(role ? { role } : {}) });
  }, [navigation, role]);
  return null;
}
