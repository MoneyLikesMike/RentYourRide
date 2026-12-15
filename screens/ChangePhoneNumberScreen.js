import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Alert,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CountryPicker, { getCallingCode } from 'react-native-country-picker-modal';
import { TextInputMask } from 'react-native-masked-text';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import BottomActions from '../components/ui/BottomActions';
import TitleBlock from '../components/ui/TitleBlock';
import { fonts, radius, spacing, type, useThemeColors } from '../constants/theme';
import { OTP_ALLOWED_COUNTRY_CODES } from '../utils/otpAllowedCountries';
import {
  formatNationalPhone,
  isValidNationalPhone,
  placeholderForCountry,
  toE164,
  formatPhoneForDisplay,
  countryCodeToEmoji,
} from '../utils/phoneFormat';
import { startPhoneVerification } from '../services/phoneVerificationApi';
import { alertDevVerificationCode } from '../utils/phoneVerificationDev';
import { NUMBER_PAD_ACCESSORY_ID } from '../components/ui/NumberPadAccessory';

const DROPDOWN_ICON =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAi0lEQVRYR+3WuQ6AIBRE0eHL1T83FBqU5S1szdiY2NyTKcCAzU/Y3AcBXIALcIF0gRPAsehgugDEXnYQrUC88RIgfpuJ+MRrgFmILN4CjEYU4xJgFKIa1wB6Ec24FuBFiHELwIpQxa0ALUId9wAkhCnuBdQQ5ngP4I9wxXsBDyJ9m+8y/g9wAS7ABW4giBshQZji3AAAAABJRU5ErkJggg==';

export default function ChangePhoneNumberScreen({ navigation, onSave }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [countryCode, setCountryCode] = useState('CA');
  const [callingCode, setCallingCode] = useState('1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pickerVisible, setPickerVisible] = useState(false);
  const [isValid, setIsValid] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getCallingCode('CA').then((code) => setCallingCode(String(code)));
  }, []);

  const handleCountrySelect = useCallback(async (country) => {
    setCountryCode(country.cca2);
    const code = country.callingCode?.[0] || (await getCallingCode(country.cca2));
    setCallingCode(String(code));
    setPhoneNumber((prev) => formatNationalPhone(prev, country.cca2));
    setPickerVisible(false);
  }, []);

  const handlePhoneChange = useCallback(
    (text) => {
      setPhoneNumber(formatNationalPhone(text, countryCode));
      if (!isValid) setIsValid(true);
    },
    [countryCode, isValid],
  );

  const handleSave = async () => {
    const valid = isValidNationalPhone(phoneNumber, countryCode);
    setIsValid(valid);
    if (!valid) return;

    const e164 = toE164(phoneNumber, countryCode, callingCode);
    setSubmitting(true);
    try {
      const result = await startPhoneVerification(e164);
      const display = formatPhoneForDisplay(e164, countryCode);
      alertDevVerificationCode(result, display);
      if (onSave) {
        onSave(e164, display);
      } else {
        navigation.replace('PhoneVerificationScreen', {
          phoneE164: e164,
          phoneNumber: display,
        });
      }
    } catch (err) {
      Alert.alert('Could not send code', err?.message || 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const useNaPhoneMask = countryCode === 'CA' || countryCode === 'US';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          <TitleBlock
            title="New phone number"
            subtitle="We'll text a code to confirm it."
          />
          <Text style={[type.fieldLabel, { color: colors.textSecondary, marginBottom: 8 }]}>
            Phone number
          </Text>
          <View style={styles.phoneRow}>
            <Pressable
              style={[styles.countryBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}
              onPress={() => setPickerVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Select country code"
            >
              <Text style={styles.flagEmoji} allowFontScaling={false}>
                {countryCodeToEmoji(countryCode)}
              </Text>
              <Text style={[type.buttonSmall, { color: colors.text }]}>+{callingCode}</Text>
              <Image source={{ uri: DROPDOWN_ICON }} style={styles.dropdownIcon} resizeMode="contain" />
            </Pressable>
            <View style={[styles.phoneInputBox, { backgroundColor: colors.fill, borderColor: colors.separator }]}>
              {useNaPhoneMask ? (
                <TextInputMask
                  type="cel-phone"
                  options={{
                    maskType: 'BRL',
                    withDDD: true,
                    dddMask: '(999) 999-9999',
                  }}
                  style={[styles.phoneInput, { color: colors.text }]}
                  value={phoneNumber}
                  onChangeText={(text) => {
                    setPhoneNumber(text);
                    if (!isValid) setIsValid(true);
                  }}
                  keyboardType="phone-pad"
                  inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                  textContentType="telephoneNumber"
                  returnKeyType="done"
                  placeholder="(613) 555-0137"
                  placeholderTextColor={colors.textTertiary}
                />
              ) : (
                <TextInput
                  style={[styles.phoneInput, { color: colors.text }]}
                  value={phoneNumber}
                  onChangeText={handlePhoneChange}
                  keyboardType="phone-pad"
                  inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                  textContentType="telephoneNumber"
                  returnKeyType="done"
                  placeholder={placeholderForCountry(countryCode)}
                  placeholderTextColor={colors.textTertiary}
                  maxLength={20}
                />
              )}
            </View>
          </View>
          {!isValid ? (
            <Text style={[type.helper, { color: colors.error }]}>Please enter a valid phone number</Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
      <BottomActions>
        <Button label="Text me a code" loading={submitting} onPress={handleSave} />
      </BottomActions>
      <CountryPicker
        countryCode={countryCode}
        visible={pickerVisible}
        countryCodes={OTP_ALLOWED_COUNTRY_CODES}
        withFilter
        withFlag
        withCallingCode
        withEmoji
        withAlphaFilter
        renderFlagButton={() => null}
        onSelect={handleCountrySelect}
        onClose={() => setPickerVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: 12 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  countryBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 54,
    borderRadius: radius.field,
    borderWidth: 1,
  },
  flagEmoji: { fontSize: 18 },
  dropdownIcon: { width: 10, height: 10 },
  phoneInputBox: {
    flex: 1,
    height: 54,
    borderRadius: radius.field,
    borderWidth: 1,
    justifyContent: 'center',
  },
  phoneInput: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    paddingHorizontal: 12,
    height: 54,
  },
});