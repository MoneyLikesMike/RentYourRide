import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRoute, useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Celebration from '../components/ui/Celebration';
import Button from '../components/ui/Button';
import { palette, useThemeColors } from '../constants/theme';
import { getReferralsSummary } from '../services/referralsApi';

function ReferralScene() {
  const colors = useThemeColors();
  return (
    <View style={styles.sceneInner}>
      <View style={[styles.glow, { backgroundColor: colors.fill }]}>
        <View style={[styles.gift, { backgroundColor: palette.teal }]}>
          <Ionicons name="gift" size={40} color={palette.white} />
        </View>
      </View>
    </View>
  );
}

export default function CreditEarnedScreen({ navigation }) {
  const route = useRoute();
  const amount = Number(route.params?.amount || 25);
  const [summary, setSummary] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const row = await getReferralsSummary();
          if (!cancelled) setSummary(row);
        } catch {
          // ignore
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const balance = Number(summary?.creditsBalance || amount);
  const joined = summary?.stats?.invitedCount ?? summary?.invites?.length ?? 0;

  return (
    <Celebration
      title={`You got $${amount.toFixed(0)}`}
      subtitle="Your friend's first trip just ended. Your credit is ready and comes off your next trip automatically."
      scene={<ReferralScene />}
      onClose={() => navigation.goBack()}
      chips={[
        {
          label: `$${balance.toFixed(2)} credit`,
          icon: <Ionicons name="gift-outline" size={16} color={palette.teal} />,
        },
        {
          label: `${joined} friends joined`,
          icon: <Ionicons name="people-outline" size={16} color={palette.teal} />,
        },
      ]}
    >
      <Button label="Find a ride" onPress={() => navigation.navigate('MainTabs', { screen: 'HomeScreen' })} />
      <Button
        label="Invite more friends"
        variant="secondary"
        onPress={() => navigation.navigate('ReferralsCreditsScreen')}
      />
    </Celebration>
  );
}

const styles = StyleSheet.create({
  sceneInner: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  glow: {
    width: 168,
    height: 168,
    borderRadius: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gift: {
    width: 72,
    height: 72,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});