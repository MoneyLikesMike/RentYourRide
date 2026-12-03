import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import HostPayoutBankScreen from '../screens/hosting/HostPayoutBankScreen';
import HostPayoutDetailsScreen from '../screens/hosting/HostPayoutDetailsScreen';
import HostPayoutMoreScreen from '../screens/hosting/HostPayoutMoreScreen';
import HostPayoutReadyScreen from '../screens/hosting/HostPayoutReadyScreen';
import HostPayoutStartScreen from '../screens/hosting/HostPayoutStartScreen';

const Stack = createNativeStackNavigator();

export default function GetPaidStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="GetPaidLandingScreen" component={HostPayoutStartScreen} />
      <Stack.Screen name="HostPayoutDetailsScreen" component={HostPayoutDetailsScreen} />
      <Stack.Screen name="HostPayoutBankScreen" component={HostPayoutBankScreen} />
      <Stack.Screen name="HostPayoutReadyScreen" component={HostPayoutReadyScreen} />
      <Stack.Screen name="HostPayoutMoreScreen" component={HostPayoutMoreScreen} />
    </Stack.Navigator>
  );
}
