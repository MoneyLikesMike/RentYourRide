import { useEffect } from 'react';

/** The signature now lives on the agreement screen. Old links land there. */
export default function GuestRentalAgreementSignScreen({ navigation, route }) {
  useEffect(() => {
    navigation.replace('GuestRentalAgreementScreen', route.params || {});
  }, [navigation, route.params]);
  return null;
}
