import { StyleSheet, Text, View } from 'react-native';
import PayoutsReadyArt from '../../components/illustrations/PayoutsReadyArt';
import Button from '../../components/ui/Button';
import Chip from '../../components/ui/Chip';
import ScreenHeader from '../../components/ui/ScreenHeader';
import { fonts, useThemeColors } from '../../constants/theme';
import { hostListListings } from '../../services/listingsApi';
import { navigateToListingPreview } from '../../utils/navigateRootStack';

export default function HostPayoutReadyScreen({ navigation, route }) {
  const colors = useThemeColors();
  const last4 = route.params?.last4 || '6789';
  const inListing = route.params?.inListing === true;

  const preview = async () => {
    try {
      const rows = await hostListListings();
      const listing = (Array.isArray(rows) ? rows : []).find((item) => item?.id === route.params?.listingId)
        || (Array.isArray(rows) ? rows : []).find((item) => item?.id);
      if (listing) {
        navigateToListingPreview(navigation, listing, route.params?.listingId || listing.id);
        return;
      }
    } catch { /* Leave the ready screen either way. */ }
    navigation.goBack();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader icon="close" onBack={() => navigation.goBack()} accessibilityLabel="Close" />
      <View style={styles.body}>
        <PayoutsReadyArt />
        <Text style={[styles.title, { color: colors.text }]}>Payouts are set up</Text>
        <Text style={[styles.copy, { color: colors.textSecondary }]}>
          {`Earnings go to your bank ending ${last4} when each trip ends. Trips longer than a week are paid weekly. Your bank usually shows it 2 business days later.`}
        </Text>
        <View style={styles.chips}>
          <Chip label="Verified by Stripe" />
          <Chip label={`Bank · ending ${last4}`} />
        </View>
      </View>
      <View style={styles.footer}>
        <Button label={inListing ? 'Preview your listing' : 'Done'} onPress={inListing ? preview : () => navigation.goBack()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 20, gap: 16, alignItems: 'center' },
  title: { fontFamily: fonts.display, fontSize: 32, textAlign: 'center' },
  copy: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  footer: { padding: 20 },
});
