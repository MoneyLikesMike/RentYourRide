import React, { useEffect } from 'react';
import { View } from 'react-native';

/** PayPal was removed — redirect any deep link to Add a card. */
export default function AddPayPalScreen({ navigation, route }) {
  useEffect(() => {
    navigation.replace('AddCardScreen', route.params || {});
  }, [navigation, route.params]);
  return <View />;
}
