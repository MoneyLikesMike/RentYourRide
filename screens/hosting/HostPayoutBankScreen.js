import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import TermsCheckbox from '../../components/ui/TermsCheckbox';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { replacePayoutBank, submitPayoutDetails } from '../../services/payoutsApi';
import { ChequeDiagram, LockIcon, PayoutHeader, SecuredByStripe } from './payoutFields';

export default function HostPayoutBankScreen({ navigation, route }) {
  const colors = useThemeColors();
  const draft = route.params?.draft || {};
  const inListing = route.params?.inListing === true;
  const changeBank = route.params?.changeBank === true;
  const [transitNumber, setTransit] = useState('');
  const [institutionNumber, setInstitution] = useState('');
  const [accountNumber, setAccount] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const matches = accountNumber.length >= 7 && accountNumber === confirm;
  const ready = /^\d{5}$/.test(transitNumber) && /^\d{3}$/.test(institutionNumber) && matches && (changeBank || agreed);

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      if (changeBank) {
        await replacePayoutBank({ transitNumber, institutionNumber, accountNumber });
        navigation.navigate('PayoutsDashboardScreen');
        return;
      }
      const result = await submitPayoutDetails({
        ...draft,
        currency: 'CAD',
        bankCountry: 'CA',
        transitNumber,
        institutionNumber,
        accountNumber,
        tosAccepted: true,
      });
      const next = { last4: accountNumber.slice(-4), inListing, listingId: route.params?.listingId };
      if (result?.express && result?.url) {
        navigation.replace('HostPayoutMoreScreen', { updateUrl: result.url, express: true });
        return;
      }
      navigation.replace('HostPayoutReadyScreen', next);
    } catch (err) {
      setError(err?.message || 'Check those bank details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <PayoutHeader navigation={navigation} inListing={inListing} title="Bank account" />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.text }]}>Your bank account</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Earnings land here the day after each trip ends.</Text>
        <SecuredByStripe />
        <ChequeDiagram transit={transitNumber} institution={institutionNumber} account={accountNumber} />
        <View style={styles.pair}>
          <View style={styles.half}>
            <TextField label="Transit number" value={transitNumber} onChangeText={setTransit} keyboardType="number-pad" helper="5 digits" />
          </View>
          <View style={styles.half}>
            <TextField label="Institution number" value={institutionNumber} onChangeText={setInstitution} keyboardType="number-pad" helper="3 digits" />
          </View>
        </View>
        <TextField label="Account number" value={accountNumber} onChangeText={setAccount} keyboardType="number-pad" helper="7 to 12 digits" />
        <TextField
          label="Confirm account number"
          value={confirm}
          onChangeText={setConfirm}
          keyboardType="number-pad"
          error={confirm && !matches ? 'Those numbers do not match' : ''}
          trailing={matches ? <Ionicons name="checkmark" size={18} color={palette.teal} /> : null}
        />
        <TextField label="Account holder" value={`${draft.firstName || ''} ${draft.lastName || ''}`.trim()} editable={false} />
        <TextField label="Currency" value="CAD · Canadian dollar" editable={false} trailing={<LockIcon />} />
        <TermsCheckbox checked={agreed} onChange={setAgreed} accessibilityLabel="Agree to the Stripe Connected Account Agreement">
          <Text style={[styles.body, { color: colors.text }]}>
            I agree to the{' '}
            <Text style={styles.link} onPress={() => Linking.openURL('https://stripe.com/connect-account/legal')}>Stripe Connected Account Agreement</Text>
            {' '}and confirm these details are correct.
          </Text>
        </TermsCheckbox>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Your bank details go straight to Stripe. Rent Your Ride only sees the last four digits.</Text>
        {error ? <Text style={[styles.body, { color: colors.error }]}>{error}</Text> : null}
      </HostingScroll>
      <View style={styles.footer}>
        <Button
          label="Save and finish"
          icon={<LockIcon color={colors.onPrimary} />}
          disabled={!ready}
          loading={saving}
          onPress={save}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  footer: { padding: 20 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  link: { fontFamily: fonts.heavy, color: palette.teal },
});
