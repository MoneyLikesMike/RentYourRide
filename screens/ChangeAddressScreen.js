import React, { useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import BottomActions from '../components/ui/BottomActions';
import TitleBlock from '../components/ui/TitleBlock';
import GooglePlacesAutocompleteField from '../components/GooglePlacesAutocompleteField';
import { spacing, useThemeColors } from '../constants/theme';
import { getMe, patchMe } from '../services/usersApi';

function formatAddressLine(parts) {
  return [
    parts.addressLine,
    parts.addressCity,
    parts.addressProvince,
    parts.addressPostalCode,
    parts.addressCountry,
  ]
    .map((p) => (p && String(p).trim()) || '')
    .filter(Boolean)
    .join(', ');
}

export default function ChangeAddressScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [display, setDisplay] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [addressCity, setAddressCity] = useState('');
  const [addressProvince, setAddressProvince] = useState('');
  const [addressPostalCode, setAddressPostalCode] = useState('');
  const [addressCountry, setAddressCountry] = useState('');
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [placesKey, setPlacesKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const me = await getMe();
          if (cancelled) return;
          const next = {
            addressLine: me.addressLine || '',
            addressCity: me.addressCity || '',
            addressProvince: me.addressProvince || '',
            addressPostalCode: me.addressPostalCode || '',
            addressCountry: me.addressCountry || '',
          };
          setAddressLine(next.addressLine);
          setAddressCity(next.addressCity);
          setAddressProvince(next.addressProvince);
          setAddressPostalCode(next.addressPostalCode);
          setAddressCountry(next.addressCountry);
          setDisplay(formatAddressLine(next));
          setPlacesKey((k) => k + 1);
        } catch {
          /* offline */
        } finally {
          if (!cancelled) setLoaded(true);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const onPlaceSelected = ({ selection }) => {
    const street =
      selection.street ||
      selection.query.split(',')[0]?.trim() ||
      selection.query ||
      '';
    const next = {
      addressLine: street,
      addressCity: selection.city || '',
      addressProvince: selection.province || selection.region || '',
      addressPostalCode: selection.postalCode || '',
      addressCountry: selection.country || '',
    };
    setAddressLine(next.addressLine);
    setAddressCity(next.addressCity);
    setAddressProvince(next.addressProvince);
    setAddressPostalCode(next.addressPostalCode);
    setAddressCountry(next.addressCountry);
    setDisplay(selection.query || formatAddressLine(next));
  };

  const handleSave = async () => {
    if (!addressLine.trim() && !display.trim()) {
      Alert.alert('Address required', 'Search and select an address to continue.');
      return;
    }
    setBusy(true);
    try {
      await patchMe({
        addressLine: addressLine.trim() || display.trim(),
        addressCity: addressCity.trim(),
        addressProvince: addressProvince.trim(),
        addressPostalCode: addressPostalCode.trim(),
        addressCountry: addressCountry.trim(),
      });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Save failed', e?.message || 'Could not update address.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          <TitleBlock
            title="Your address"
            subtitle="Used as your default pickup spot if you host."
          />
          {loaded ? (
            <GooglePlacesAutocompleteField
              key={placesKey}
              initialValue={display}
              placeholder="Search your address"
              onPlaceSelected={onPlaceSelected}
            />
          ) : (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
          )}
        </View>
      </KeyboardAvoidingView>
      <BottomActions>
        <Button label="Save address" loading={busy} onPress={handleSave} />
      </BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: {
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
    gap: 18,
  },
});