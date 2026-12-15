import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import CountryPicker, { getCallingCode } from 'react-native-country-picker-modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import { useReduceMotion } from '../components/ui/useRiseIn';
import { fonts, radius, type, useThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { resetToMainTabs } from '../navigation/navigationRef';
import {
  finishPhoneVerification,
  startPhoneVerification,
} from '../services/phoneVerificationApi';
import { alertDevVerificationCode } from '../utils/phoneVerificationDev';
import { markFirstScreenReady } from '../utils/launchReady';
import {
  formatNationalPhone,
  formatPhoneForDisplay,
  isValidNationalPhone,
  toE164,
} from '../utils/phoneFormat';
import { OTP_ALLOWED_COUNTRY_CODES } from '../utils/otpAllowedCountries';
import { NUMBER_PAD_ACCESSORY_ID } from '../components/ui/NumberPadAccessory';

const DEMO = ['4', '8', '2', '9', '1', '3'];
const RESEND_SECONDS = 30;

export default function VerifyPhoneScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { user, applyUser, signOut } = useAuth();
  const fromContact = route?.params?.mode === 'contact';
  const resume = route?.params?.resume || (!route?.params?.fromSignup && !fromContact);

  const [step, setStep] = useState('number');
  const [countryCode, setCountryCode] = useState('CA');
  const [callingCode, setCallingCode] = useState('1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pickerVisible, setPickerVisible] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [sending, setSending] = useState(false);
  const [e164, setE164] = useState('');
  const [displayPhone, setDisplayPhone] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const [calling, setCalling] = useState(false);
  const codeRef = useRef(null);
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    getCallingCode('CA').then((value) => setCallingCode(String(value)));
  }, []);

  useEffect(() => {
    if (step !== 'code' || secondsLeft <= 0) return undefined;
    const timer = setInterval(() => setSecondsLeft((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft, step]);

  const sendCode = async (channel) => {
    const valid = isValidNationalPhone(phoneNumber, countryCode);
    setInvalid(!valid);
    if (!valid) return;
    const nextE164 = toE164(phoneNumber, countryCode, callingCode);
    const display = `+${callingCode} ${formatPhoneForDisplay(nextE164, countryCode)}`;
    setSending(true);
    try {
      const result = await startPhoneVerification(nextE164, channel);
      alertDevVerificationCode(result, display);
      setE164(nextE164);
      setDisplayPhone(display);
      setCalling(channel === 'call');
      setCode('');
      setWrong(false);
      setSecondsLeft(RESEND_SECONDS);
      setStep('code');
      setTimeout(() => codeRef.current?.focus(), 250);
    } catch (err) {
      Alert.alert('Could not send code', err?.message || 'Please try again.');
    } finally {
      setSending(false);
    }
  };

  const submitCode = async (entered) => {
    if (entered.length !== 6 || verifying) return;
    setVerifying(true);
    try {
      const result = await finishPhoneVerification(entered);
      if (result?.user) await applyUser(result.user);
      if (fromContact) {
        navigation.goBack();
        return;
      }
      resetToMainTabs();
    } catch {
      setWrong(true);
      setCode('');
      if (!reduce) {
        shake.setValue(0);
        Animated.sequence([
          Animated.timing(shake, { toValue: 1, duration: 80, useNativeDriver: true }),
          Animated.timing(shake, { toValue: -1, duration: 80, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 1, duration: 80, useNativeDriver: true }),
          Animated.timing(shake, { toValue: 0, duration: 80, useNativeDriver: true }),
        ]).start();
      }
      codeRef.current?.focus();
    } finally {
      setVerifying(false);
    }
  };

  const onCodeChange = (value) => {
    const digits = value.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setWrong(false);
    if (digits.length === 6) submitCode(digits);
  };

  const clock = `0:${String(secondsLeft).padStart(2, '0')}`;

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.background }]}
      onLayout={markFirstScreenReady}
    >
      {resume ? (
        <View style={{ paddingTop: insets.top, height: insets.top + 44 }} />
      ) : (
        <ScreenHeader
          onBack={() => (step === 'code' ? setStep('number') : navigation.goBack())}
          accessibilityLabel="Back"
        />
      )}
      <View style={[styles.content, { paddingTop: Math.max(12, 110 - (insets.top + 44)) }]}>
        {step === 'number' ? (
          <>
            <Text style={[type.screenTitle, { color: colors.text }]}>Verify your phone</Text>
            <Text style={[type.subtitle, styles.subtitle, { color: colors.textSecondary }]}>
              We text you a one-time code. It keeps every guest and host real.
            </Text>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Mobile number</Text>
            <Pressable
              onPress={() => {}}
              style={[
                styles.phoneBox,
                {
                  borderColor: invalid ? colors.error : colors.focus,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Country code"
                onPress={() => setPickerVisible(true)}
                style={[styles.calling, { borderRightColor: colors.separator }]}
              >
                <Text style={[styles.callingText, { color: colors.text }]}>+{callingCode}</Text>
              </Pressable>
              <TextInput
                value={phoneNumber}
                onChangeText={(value) => {
                  setPhoneNumber(formatNationalPhone(value, countryCode));
                  setInvalid(false);
                }}
                keyboardType="phone-pad"
                inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                placeholder="(204) 555-0142"
                placeholderTextColor={colors.textTertiary}
                style={[styles.phoneInput, { color: colors.text }]}
              />
            </Pressable>
            {invalid ? (
              <Text style={[styles.error, { color: colors.error }]}>Enter a valid mobile number.</Text>
            ) : null}
            <HowItWorks colors={colors} reduce={reduce} />
          </>
        ) : (
          <>
            <Text style={[type.screenTitle, { color: colors.text }]}>Enter the code</Text>
            <Text style={[type.subtitle, styles.subtitle, { color: colors.textSecondary }]}>
              {calling ? `Calling ${displayPhone}…` : `Sent to ${displayPhone}. `}
              {calling ? null : (
                <Text
                  accessibilityRole="link"
                  onPress={() => setStep('number')}
                  style={{ color: colors.link, fontFamily: fonts.heavy }}
                >
                  Edit
                </Text>
              )}
            </Text>
            <Animated.View
              style={{
                transform: [
                  {
                    translateX: shake.interpolate({
                      inputRange: [-1, 1],
                      outputRange: [-8, 8],
                    }),
                  },
                ],
              }}
            >
              <Pressable style={styles.codeRow} onPress={() => codeRef.current?.focus()}>
                {DEMO.map((_, index) => {
                  const active = code.length === index;
                  return (
                    <View
                      key={index}
                      style={[
                        styles.codeBox,
                        {
                          backgroundColor: colors.surface,
                          borderColor: wrong ? colors.error : active ? colors.focus : colors.separator,
                          borderWidth: active ? 2 : 1.5,
                        },
                      ]}
                    >
                      <Text style={[type.codeDigit, { color: colors.text }]}>{code[index] || ''}</Text>
                    </View>
                  );
                })}
                <TextInput
                  ref={codeRef}
                  value={code}
                  onChangeText={onCodeChange}
                  keyboardType="number-pad"
                  inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
                  textContentType="oneTimeCode"
                  autoComplete="sms-otp"
                  caretHidden
                  style={styles.hiddenInput}
                />
              </Pressable>
            </Animated.View>
            {wrong ? (
              <Text style={[styles.error, { color: colors.error }]}>That code didn't match. Try again.</Text>
            ) : null}
            <View style={styles.resendRow}>
              <Text style={[styles.resend, { color: colors.textSecondary }]}>
                {secondsLeft > 0 ? `Didn't get it? Resend in ${clock}` : "Didn't get it? "}
                {secondsLeft === 0 ? (
                  <Text
                    accessibilityRole="link"
                    onPress={() => sendCode('sms')}
                    style={{ color: colors.link, fontFamily: fonts.heavy }}
                  >
                    Resend code
                  </Text>
                ) : null}
              </Text>
              {user?.voiceAvailable ? (
                <Pressable
                  accessibilityRole="link"
                  onPress={() => secondsLeft === 0 && sendCode('call')}
                  disabled={secondsLeft > 0}
                >
                  <Text style={[styles.resend, { color: secondsLeft > 0 ? colors.textTertiary : colors.link, fontFamily: fonts.heavy }]}>
                    Call me instead
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </>
        )}
      </View>
      <BottomActions>
        {step === 'number' ? (
          <Button
            label="Text me a code"
            loading={sending}
            onPress={() => {
              Keyboard.dismiss();
              sendCode('sms');
            }}
          />
        ) : (
          <Button
            label="Verify and continue"
            loading={verifying}
            disabled={code.length !== 6}
            onPress={() => submitCode(code)}
          />
        )}
        {resume ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Log out" onPress={signOut} style={styles.logout}>
            <Text style={[styles.logoutLabel, { color: colors.textSecondary }]}>Log out</Text>
          </Pressable>
        ) : null}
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
        onSelect={async (country) => {
          setCountryCode(country.cca2);
          const codeValue = country.callingCode?.[0] || (await getCallingCode(country.cca2));
          setCallingCode(String(codeValue));
          setPhoneNumber((prev) => formatNationalPhone(prev, country.cca2));
          setPickerVisible(false);
        }}
        onClose={() => setPickerVisible(false)}
      />
    </View>
  );
}

function DemoDigit({ digit, index, colors, reduce }) {
  const opacity = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const shift = useRef(new Animated.Value(reduce ? 0 : -8)).current;
  useEffect(() => {
    if (reduce) {
      opacity.setValue(1);
      shift.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1200 + index * 120),
        Animated.parallel([
          Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
          Animated.timing(shift, { toValue: 0, duration: 200, useNativeDriver: true }),
        ]),
        Animated.delay(1600 - index * 120),
        Animated.parallel([
          Animated.timing(opacity, { toValue: 0, duration: 400, useNativeDriver: true }),
          Animated.timing(shift, { toValue: -8, duration: 400, useNativeDriver: true }),
        ]),
        Animated.delay(400),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [index, opacity, reduce, shift]);
  return (
    <Animated.View
      style={[
        styles.demoBox,
        { backgroundColor: colors.surface, borderColor: colors.separator, opacity, transform: [{ translateY: shift }] },
      ]}
    >
      <Text style={[styles.demoDigit, { color: colors.text }]}>{digit}</Text>
    </Animated.View>
  );
}

function HowItWorks({ colors, reduce }) {
  const progress = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      progress.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, { toValue: 1, duration: 1600, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }),
        Animated.delay(1200),
        Animated.timing(progress, { toValue: 0, duration: 700, useNativeDriver: true }),
        Animated.delay(500),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [progress, reduce]);

  return (
    <View style={styles.demoWrap}>
      <View style={[styles.demo, { backgroundColor: colors.fill }]}>
        <Animated.View
          style={[
            styles.bubble,
            { backgroundColor: colors.surface },
            {
              opacity: progress,
              transform: [
                {
                  translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }),
                },
              ],
            },
          ]}
        >
          <View style={[styles.bubbleIcon, { backgroundColor: colors.primary }]}>
            <Svg width={15} height={15} viewBox="0 0 24 24">
              <Path d="M5 18l-1 3 4-2h9a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v7" stroke={colors.onPrimary} strokeWidth={2} fill="none" />
            </Svg>
          </View>
          <View>
            <Text style={[styles.bubbleTitle, { color: colors.text }]}>Messages · now</Text>
            <Text style={[styles.bubbleBody, { color: colors.textSecondary }]}>Your Rent Your Ride code is 482 913</Text>
          </View>
        </Animated.View>
        <View style={styles.demoDigits}>
          {DEMO.map((digit, index) => (
            <DemoDigit key={digit + index} digit={digit} index={index} colors={colors} reduce={reduce} />
          ))}
        </View>
      </View>
      <Text style={[styles.caption, { color: colors.textSecondary }]}>The code fills in by itself from Messages.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, gap: 8 },
  subtitle: { marginTop: 8, marginBottom: 14 },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 13, marginBottom: 6 },
  phoneBox: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  calling: { paddingRight: 10, marginRight: 12, borderRightWidth: 1.5 },
  callingText: { fontFamily: fonts.heavy, fontSize: 17 },
  phoneInput: { flex: 1, fontFamily: fonts.semibold, fontSize: 17, paddingVertical: 12 },
  error: { fontFamily: fonts.bold, fontSize: 14, marginTop: 8 },
  codeRow: { flexDirection: 'row', gap: 8 },
  codeBox: {
    flex: 1,
    height: 58,
    borderRadius: radius.codeBox,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  resendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 12 },
  resend: { fontFamily: fonts.semibold, fontSize: 14, flexShrink: 1 },
  logout: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  logoutLabel: { fontFamily: fonts.bold, fontSize: 14 },
  demoWrap: { marginTop: 22, gap: 10 },
  demo: {
    height: 150,
    borderRadius: radius.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  bubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  bubbleIcon: { width: 26, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  bubbleTitle: { fontFamily: fonts.heavy, fontSize: 12 },
  bubbleBody: { fontFamily: fonts.semibold, fontSize: 13 },
  demoDigits: { flexDirection: 'row', gap: 8 },
  demoBox: {
    width: 34,
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoDigit: { fontFamily: fonts.heavy, fontSize: 20 },
  caption: { textAlign: 'center', fontFamily: fonts.semibold, fontSize: 13 },
});
