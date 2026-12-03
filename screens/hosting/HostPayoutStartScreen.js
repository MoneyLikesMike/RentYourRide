import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useThemeColors } from '../../constants/theme';
import { payoutRequirements } from '../../services/payoutsApi';

/** Opens the form, the ready screen, or the Stripe follow-up. Express hosts never see the form. */
export default function HostPayoutStartScreen({ navigation }) {
  const colors = useThemeColors();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    payoutRequirements().then((body) => {
      if (!live) return;
      const due = (body?.currentlyDue?.length || 0) + (body?.pastDue?.length || 0);
      if (body?.express) {
        if (due) {
          navigation.replace('HostPayoutMoreScreen', {
            updateUrl: body.updateUrl,
            rows: body.rows,
            payoutsPaused: body.payoutsPaused,
            deadline: body.deadline,
          });
        } else {
          navigation.replace('HostPayoutReadyScreen', { last4: body.bankLast4 });
        }
        return;
      }
      if (due) {
          navigation.replace('HostPayoutMoreScreen', {
          updateUrl: body.updateUrl,
          rows: body.rows,
          payoutsPaused: body.payoutsPaused,
          deadline: body.deadline,
        });
        return;
      }
      if (body?.bankLast4 || body?.payoutsEnabled) {
        navigation.replace('HostPayoutReadyScreen', { last4: body.bankLast4 });
        return;
      }
      navigation.replace('HostPayoutDetailsScreen');
    }).catch(() => {
      if (live) setFailed(true);
    });
    return () => { live = false; };
  }, [navigation]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {failed ? null : <ActivityIndicator color={colors.primary} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
