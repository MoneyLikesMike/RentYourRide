import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import ManageRideScreen from '../screens/hosting/ManageRideScreen';
import ListingLiveScreen from '../screens/hosting/ListingLiveScreen';
import ListYourRideScreen from '../screens/hosting/ListYourRideScreen';
import HostVinScreen from '../screens/hosting/HostVinScreen';
import HostRideDetailsScreen from '../screens/hosting/HostRideDetailsScreen';
import HostPhotosScreen from '../screens/hosting/HostPhotosScreen';
import HostDescribeScreen from '../screens/hosting/HostDescribeScreen';
import HostPriceScreen from '../screens/hosting/HostPriceScreen';
import HostSmartPriceScreen from '../screens/hosting/HostSmartPriceScreen';
import HostExtrasScreen from '../screens/hosting/HostExtrasScreen';
import HostHoursScreen from '../screens/hosting/HostHoursScreen';
import HostCalendarScreen from '../screens/hosting/HostCalendarScreen';
import HostBookingModeScreen from '../screens/hosting/HostBookingModeScreen';
import CalendarScreen from '../screens/CalendarScreen';
import PhotoShootScreen from '../screens/PhotoShootScreen';
import PhotoManagementScreen from '../screens/PhotoManagementScreen';
import HostStandardsScreen from '../screens/HostStandardsScreen';
import WhereIsMyVINScreen from '../screens/WhereIsMyVINScreen';
import ScanVINScreen from '../screens/ScanVINScreen';
import TypeVINScreen from '../screens/TypeVINScreen';
import VINAlreadyExistsScreen from '../screens/VINAlreadyExistsScreen';
import { SharedBrowseScreens } from './SharedBrowseScreens';

const Stack = createNativeStackNavigator();

const ListRideStack = () => {
  return (
    <Stack.Navigator
      initialRouteName="ListYourRideScreen"
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        gestureDirection: 'horizontal',
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="ListYourRideScreen" component={ListYourRideScreen} />
      <Stack.Screen name="HostVinScreen" component={HostVinScreen} />
      <Stack.Screen name="HostRideDetailsScreen" component={HostRideDetailsScreen} />
      <Stack.Screen name="HostPhotosScreen" component={HostPhotosScreen} />
      <Stack.Screen name="HostDescribeScreen" component={HostDescribeScreen} />
      <Stack.Screen name="HostPriceScreen" component={HostPriceScreen} />
      <Stack.Screen name="HostSmartPriceScreen" component={HostSmartPriceScreen} />
      <Stack.Screen name="HostExtrasScreen" component={HostExtrasScreen} />
      <Stack.Screen name="HostHoursScreen" component={HostHoursScreen} />
      <Stack.Screen name="HostCalendarScreen" component={HostCalendarScreen} />
      <Stack.Screen name="HostBookingModeScreen" component={HostBookingModeScreen} />
      <Stack.Screen name="ManageRideScreen" component={ManageRideScreen} />
      <Stack.Screen name="ListingLiveScreen" component={ListingLiveScreen} />
      <Stack.Screen name="CalendarScreen" component={CalendarScreen} />
      <Stack.Screen name="PhotoShootScreen" component={PhotoShootScreen} />
      <Stack.Screen name="PhotoManagementScreen" component={PhotoManagementScreen} />
      <Stack.Screen name="HostStandardsScreen" component={HostStandardsScreen} />
      <Stack.Screen name="WhereIsMyVINScreen" component={WhereIsMyVINScreen} />
      <Stack.Screen name="ScanVINScreen" component={ScanVINScreen} />
      <Stack.Screen name="TypeVINScreen" component={TypeVINScreen} />
      <Stack.Screen name="VINAlreadyExistsScreen" component={VINAlreadyExistsScreen} />
      {/* Preview listing without jumping to Home tab (Calendar already registered above). */}
      {SharedBrowseScreens({ Stack, includeBookingFlow: false, includePaymentAdd: false })}
    </Stack.Navigator>
  );
};

export default ListRideStack;
