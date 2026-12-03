import { StyleSheet, Text, View } from 'react-native';
import PayoutsReadyArt from '../../components/illustrations/PayoutsReadyArt';
import Button from '../../components/ui/Button';
import Chip from '../../components/ui/Chip';
import { fonts, useThemeColors } from '../../constants/theme';

export default function HostPayoutReadyScreen({ navigation, route }) {
  const colors = useThemeColors();
  const last4 = route.params?.last4 || '6789';
  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={styles.body}>
        <PayoutsReadyArt />
        <Text style={[styles.title, { color: colors.text }]}>Payouts are set up</Text>
        <Text style={[styles.copy, { color: colors.textSecondary }]}>
          {`Earnings go to your bank ending ${last4} the day after each trip ends. Stripe usually takes 2 business days to deliver them.`}
        </Text>
        <View style={styles.chips}>
          <Chip label="Verified by Stripe" />
          <Chip label={`Bank · ending ${last4}`} />
        </View>
      </View>
      <View style={styles.footer}>
        <Button label="Done" onPress={() => navigation.goBack()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 48, gap: 16, alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 32, textAlign: 'center' },
  copy: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  footer: { padding: 20 },
});
