import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import TermsCheckbox from '../../components/ui/TermsCheckbox';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { submitPayoutDetails } from '../../services/payoutsApi';

export default function HostPayoutBankScreen({ navigation, route }) {
  const colors = useThemeColors();
  const draft = route.params?.draft || {};
  const [transitNumber, setTransit] = useState('');
  const [institutionNumber, setInstitution] = useState('');
  const [accountNumber, setAccount] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const matches = accountNumber.length >= 7 && accountNumber === confirm;
  const ready = /^\d{5}$/.test(transitNumber) && /^\d{3}$/.test(institutionNumber) && matches && agreed;

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const result = await submitPayoutDetails({
        ...draft,
        currency: 'CAD',
        bankCountry: 'CA',
        transitNumber,
        institutionNumber,
        accountNumber,
        tosAccepted: true,
      });
      if (result?.express && result?.url) {
        navigation.replace('HostPayoutMoreScreen', { updateUrl: result.url, express: true });
        return;
      }
      navigation.replace('HostPayoutReadyScreen', { last4: accountNumber.slice(-4) });
    } catch (err) {
      setError(err?.message || 'Check those bank details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Bank account" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Transit · Institution · Account</Text>
        <TextField label="Transit number" value={transitNumber} onChangeText={setTransit} keyboardType="number-pad" helper="5 digits" />
        <TextField label="Institution number" value={institutionNumber} onChangeText={setInstitution} keyboardType="number-pad" helper="3 digits" />
        <TextField label="Account number" value={accountNumber} onChangeText={setAccount} keyboardType="number-pad" helper="7 to 12 digits" />
        <TextField label="Confirm account number" value={confirm} onChangeText={setConfirm} keyboardType="number-pad" error={confirm && !matches ? 'Those numbers do not match' : ''} />
        <TextField label="Account holder" value={`${draft.firstName || ''} ${draft.lastName || ''}`.trim()} editable={false} />
        <TextField label="Currency" value="CAD" editable={false} />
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
        <Button label="Save and finish" disabled={!ready} loading={saving} onPress={save} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  footer: { padding: 20 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  link: { fontFamily: fonts.heavy, color: palette.teal },
});
