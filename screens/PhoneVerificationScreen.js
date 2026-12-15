import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  View,
  Text,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import BottomActions from '../components/ui/BottomActions';
import TitleBlock from '../components/ui/TitleBlock';
import { radius, type, useThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import PhoneVerificationSuccessScreen from './PhoneVerificationSuccessScreen';
import {
  finishPhoneVerification,
  startPhoneVerification,
} from '../services/phoneVerificationApi';
import { alertDevVerificationCode } from '../utils/phoneVerificationDev';
import { formatPhoneForDisplay } from '../utils/phoneFormat';
import { NUMBER_PAD_ACCESSORY_ID } from '../components/ui/NumberPadAccessory';

const CELL_COUNT = 6;
const RESEND_SECONDS = 60;

function clock(seconds) {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function PhoneVerificationScreen({
  navigation,
  route,
  phoneNumber = '',
  phoneE164 = '',
  onPhoneVerified,
}) {
  const colors = useThemeColors();
  const { user } = useAuth();
  const [value, setValue] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [wrong, setWrong] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const inputRef = React.useRef(null);

  const rawPhone = phoneE164 || route?.params?.phoneE164 || phoneNumber || route?.params?.phoneNumber || '';
  const displayPhone = formatPhoneForDisplay(rawPhone) || rawPhone;
  const verifyTarget = phoneE164 || route?.params?.phoneE164 || displayPhone;
  const voiceAvailable = !!user?.voiceAvailable;

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus?.(), 250);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = setInterval(() => setSecondsLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const submitCode = useCallback(
    async (enteredCode) => {
      if (enteredCode.length !== CELL_COUNT || verifying) return;
      setVerifying(true);
      setWrong(false);
      try {
        const result = await finishPhoneVerification(enteredCode);
        setShowSuccess(true);
        if (onPhoneVerified) onPhoneVerified(result?.user || result);
      } catch {
        setWrong(true);
        setValue('');
        inputRef.current?.focus?.();
      } finally {
        setVerifying(false);
      }
    },
    [onPhoneVerified, verifying],
  );

  const sendAgain = async (channel) => {
    if (!verifyTarget || resending || secondsLeft > 0) return;
    setResending(true);
    try {
      const result = await startPhoneVerification(verifyTarget, channel);
      alertDevVerificationCode(result, displayPhone || verifyTarget);
      setValue('');
      setWrong(false);
      setSecondsLeft(RESEND_SECONDS);
      inputRef.current?.focus?.();
    } catch (err) {
      Alert.alert(
        channel === 'call' ? 'Could not call' : 'Could not resend',
        err?.message || 'Please try again.',
      );
    } finally {
      setResending(false);
    }
  };

  if (showSuccess) {
    return (
      <PhoneVerificationSuccessScreen
        phone={displayPhone || verifyTarget}
        onOk={() => {
          setShowSuccess(false);
          navigation.goBack();
        }}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          <TitleBlock
            title="Enter the code"
            subtitle={displayPhone ? `Sent to ${displayPhone}.` : 'Sent to your phone.'}
          />
          <Pressable style={styles.codeRow} onPress={() => inputRef.current?.focus()}>
            {Array.from({ length: CELL_COUNT }).map((_, index) => {
              const active = value.length === index;
              return (
                <View
                  key={index}
                  style={[
                    styles.cell,
                    {
                      backgroundColor: colors.fill,
                      borderColor: wrong ? colors.error : active ? colors.primary : colors.separator,
                      borderWidth: active || wrong ? 2 : 1.5,
                    },
                  ]}
                >
                  <Text style={[type.codeDigit, { color: colors.text }]}>{value[index] || ''}</Text>
                </View>
              );
            })}
            <TextInput
              ref={inputRef}
              value={value}
              onChangeText={(text) => {
                const next = text.replace(/\D/g, '').slice(0, CELL_COUNT);
                setValue(next);
                if (wrong) setWrong(false);
              }}
              keyboardType="number-pad"
              inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}
              textContentType="oneTimeCode"
              autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
              caretHidden
              editable={!verifying}
              style={styles.hiddenInput}
            />
          </Pressable>
          {wrong ? (
            <View style={styles.errorRow}>
              <Ionicons name="alert-circle" size={16} color={colors.error} />
              <Text style={[type.helper, { color: colors.error, flex: 1 }]}>
                That code didn&apos;t match. Try again.
              </Text>
            </View>
          ) : null}
          <View style={styles.resendRow}>
            {secondsLeft > 0 ? (
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                Resend in {clock(secondsLeft)}
              </Text>
            ) : (
              <Pressable onPress={() => sendAgain('sms')} disabled={resending} accessibilityRole="button">
                <Text style={[type.link, { color: colors.link }]}>
                  {resending ? 'Sending…' : 'Resend code'}
                </Text>
              </Pressable>
            )}
            {voiceAvailable ? (
              <Pressable
                onPress={() => sendAgain('call')}
                disabled={secondsLeft > 0 || resending}
                accessibilityRole="button"
              >
                <Text
                  style={[
                    type.link,
                    { color: secondsLeft > 0 ? colors.textTertiary : colors.link },
                  ]}
                >
                  Call me instead
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingView>
      <BottomActions>
        <Button
          label="Verify"
          loading={verifying}
          disabled={value.length !== CELL_COUNT}
          onPress={() => submitCode(value)}
        />
      </BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 16 },
  codeRow: { flexDirection: 'row', gap: 8 },
  cell: {
    flex: 1,
    height: 58,
    borderRadius: radius.codeBox,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
});
