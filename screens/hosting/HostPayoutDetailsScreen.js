import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import ChoiceChips from '../../components/ui/ChoiceChips';
import { HostingScroll } from '../../components/ui/HostingScroll';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { hostListListings } from '../../services/listingsApi';
import { navigateToVehicleDetailFromRoot } from '../../utils/navigateRootStack';
import { DobField, LockIcon, PayoutHeader, ProvinceField, SecuredByStripe } from './payoutFields';

export default function HostPayoutDetailsScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { user } = useAuth();
  const inListing = route.params?.inListing === true;
  const [businessType, setBusinessType] = useState('individual');
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('Winnipeg');
  const [region, setRegion] = useState('MB');
  const [postalCode, setPostalCode] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [businessNumber, setBusinessNumber] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [owner, setOwner] = useState(false);
  const [ownershipPercent, setOwnershipPercent] = useState('');
  const [director, setDirector] = useState(false);
  const [executive, setExecutive] = useState(false);

  const draft = {
    businessType,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: email.trim(),
    phone: phone.trim(),
    dateOfBirth,
    addressLine1: addressLine1.trim(),
    addressLine2: addressLine2.trim(),
    city: city.trim(),
    region,
    postalCode: postalCode.trim(),
    country: 'CA',
    companyName: companyName.trim(),
    businessNumber: businessNumber.trim(),
    roleTitle: roleTitle.trim(),
    owner,
    ownershipPercent: owner ? Number(ownershipPercent) || 0 : undefined,
    director,
    executive,
    ownersProvided: true,
    directorsProvided: true,
    executivesProvided: true,
  };
  const ready = draft.firstName && draft.lastName && draft.email && draft.phone && /^\d{4}-\d{2}-\d{2}$/.test(draft.dateOfBirth)
    && draft.addressLine1 && draft.city && draft.region && draft.postalCode
    && (businessType === 'individual' || (draft.companyName && draft.roleTitle));

  const later = async () => {
    try {
      const rows = await hostListListings();
      const listing = (Array.isArray(rows) ? rows : []).find((item) => item?.id === route.params?.listingId)
        || (Array.isArray(rows) ? rows : []).find((item) => item?.id);
      if (listing) {
        navigateToVehicleDetailFromRoot(navigation, listing);
        return;
      }
    } catch { /* Preview still leaves this form. */ }
    navigation.goBack();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <PayoutHeader navigation={navigation} inListing={inListing} title="Your details" />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: colors.text }]}>Where should we send your earnings?</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Rent Your Ride pays hosts through Stripe. By law, Stripe needs to confirm who you are before it can send money.</Text>
        <SecuredByStripe />
        <Text style={[styles.section, { color: colors.text }]}>Account type</Text>
        <ChoiceChips
          options={[{ key: 'individual', label: 'Individual' }, { key: 'company', label: 'Business' }]}
          value={businessType}
          onChange={setBusinessType}
        />
        <Text style={[styles.section, { color: colors.text }]}>About you</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>Use your legal name, exactly as on your ID.</Text>
        <View style={styles.pair}>
          <View style={styles.half}><TextField label="First name" value={firstName} onChangeText={setFirstName} /></View>
          <View style={styles.half}><TextField label="Last name" value={lastName} onChangeText={setLastName} /></View>
        </View>
        <DobField value={dateOfBirth} onChange={setDateOfBirth} />
        <TextField label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Text style={[styles.section, { color: colors.text }]}>Home address</Text>
        <TextField label="Street address" value={addressLine1} onChangeText={setAddressLine1} />
        <TextField label="Apartment, suite (optional)" value={addressLine2} onChangeText={setAddressLine2} />
        <View style={styles.pair}>
          <View style={styles.half}><TextField label="City" value={city} onChangeText={setCity} /></View>
          <ProvinceField value={region} onChange={setRegion} />
        </View>
        <TextField label="Postal code" value={postalCode} onChangeText={setPostalCode} autoCapitalize="characters" />
        {businessType === 'company' ? (
          <>
            <TextField label="Legal business name" value={companyName} onChangeText={setCompanyName} />
            <TextField label="Business number" value={businessNumber} onChangeText={setBusinessNumber} />
            <Text style={[styles.section, { color: colors.text }]}>Your role</Text>
            <TextField label="Title" value={roleTitle} onChangeText={setRoleTitle} />
            <Pressable onPress={() => setOwner((value) => !value)}><Text style={[styles.body, { color: colors.text }]}>{owner ? '✓' : '○'} I own 25% or more</Text></Pressable>
            {owner ? <TextField label="Ownership %" value={ownershipPercent} onChangeText={setOwnershipPercent} keyboardType="number-pad" /> : null}
            <Pressable onPress={() => setDirector((value) => !value)}><Text style={[styles.body, { color: colors.text }]}>{director ? '✓' : '○'} I'm a director</Text></Pressable>
            <Pressable onPress={() => setExecutive((value) => !value)}><Text style={[styles.body, { color: colors.text }]}>{executive ? '✓' : '○'} I'm an executive</Text></Pressable>
          </>
        ) : null}
        <Text style={[styles.section, { color: colors.text }]}>Your hosting</Text>
        <TextField label="Industry" value="Car rental (peer to peer)" editable={false} trailing={<LockIcon />} />
        <TextField label="What you do" value="Renting my vehicle to guests on Rent Your Ride" editable={false} trailing={<LockIcon />} />
        <Text style={[styles.body, { color: colors.textSecondary }]}>Stripe may also ask for your Social Insurance Number or a photo of your ID later.</Text>
      </HostingScroll>
      <View style={styles.footer}>
        <Button
          label="Continue to bank details"
          disabled={!ready}
          onPress={() => navigation.navigate('HostPayoutBankScreen', { draft, inListing, listingId: route.params?.listingId })}
        />
        <Pressable accessibilityRole="button" onPress={later} style={styles.later}>
          <Text style={styles.laterText}>I'll do this later</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 12 },
  footer: { padding: 20, gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  section: { fontFamily: fonts.heavy, fontSize: 16, marginTop: 4 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  later: { alignItems: 'center', paddingVertical: 8 },
  laterText: { fontFamily: fonts.heavy, fontSize: 15, color: palette.teal },
});
