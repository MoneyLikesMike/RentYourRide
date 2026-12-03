import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Celebration from '../components/ui/Celebration';
import Button from '../components/ui/Button';
import { palette, useThemeColors } from '../constants/theme';
import { tripCardTitle } from '../utils/activeGuestTrip';

function SentScene() {
  const colors = useThemeColors();
  return (
    <View style={[styles.circle, { backgroundColor: colors.fill }]}>
      <Ionicons name="chatbubbles" size={56} color={palette.teal} />
    </View>
  );
}

export default function MessageSentScreen({ navigation }) {
  const route = useRoute();
  const { caseNumber, email, booking } = route.params || {};

  const tripChip = booking
    ? {
        label: `${tripCardTitle(booking).split(' ').slice(-2).join(' ') || 'Trip'}`,
        icon: <Ionicons name="car-outline" size={16} color={palette.teal} />,
      }
    : null;

  const chips = [
    {
      label: `Case #${caseNumber || 'RYR'}`,
      icon: <Ionicons name="chatbubble-outline" size={16} color={palette.teal} />,
    },
  ];
  if (tripChip) chips.push(tripChip);

  return (
    <Celebration
      title="Message sent"
      subtitle={`We've got it. We'll reply by email to ${email || 'you'}, usually within a few hours.`}
      scene={<SentScene />}
      onClose={() => navigation.navigate('HelpScreen')}
      chips={chips}
    >
      <Button label="Back to help" onPress={() => navigation.navigate('HelpScreen')} />
      {booking?.id ? (
        <Button
          label="Back to my trip"
          variant="secondary"
          onPress={() =>
            navigation.navigate('GuestBookingDetailsScreen', { bookingId: booking.id })
          }
        />
      ) : (
        <Button label="Done" variant="secondary" onPress={() => navigation.goBack()} />
      )}
    </Celebration>
  );
}

const styles = StyleSheet.create({
  circle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
});