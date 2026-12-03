import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import TermsCheckbox from '../components/ui/TermsCheckbox';
import TextField from '../components/ui/TextField';
import TitleBlock from '../components/ui/TitleBlock';
import { useRiseIn } from '../components/ui/useRiseIn';
import { fonts, spacing, type, useThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/authApi';
import { emailTypoUserMessage } from '../utils/emailDomainTypos';
import { consumePendingReferralCode } from '../constants/referralStorage';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignUpScreen() {
  const navigation = useNavigation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { signUp } = useAuth();
  const lastRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [firstNameError, setFirstNameError] = useState('');
  const [lastNameError, setLastNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [emailTaken, setEmailTaken] = useState(false);
  const [passwordInvalid, setPasswordInvalid] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [referralCode, setReferralCode] = useState('');

  useEffect(() => {
    consumePendingReferralCode().then((code) => {
      if (code) setReferralCode(code);
    });
  }, []);

  const passwordOk = password.length >= 8;
  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);
  const actionsStyle = useRiseIn(2);

  const handleSignUp = async () => {
    setSubmitError('');
    setEmailTaken(false);
    let valid = true;
    if (!firstName.trim()) {
      setFirstNameError('Enter your first name');
      valid = false;
    } else {
      setFirstNameError('');
    }
    if (!lastName.trim()) {
      setLastNameError('Enter your last name');
      valid = false;
    } else {
      setLastNameError('');
    }
    const typo = emailTypoUserMessage(email);
    if (!email.trim()) {
      setEmailError('Enter your email');
      valid = false;
    } else if (!EMAIL_RE.test(email.trim()) || typo) {
      setEmailError(typo || 'Enter a valid email');
      valid = false;
    } else {
      setEmailError('');
    }
    if (!passwordOk) {
      setPasswordInvalid(true);
      valid = false;
    } else {
      setPasswordInvalid(false);
    }
    if (!valid || !agreed) return;

    setSubmitting(true);
    try {
      await signUp({
        email: email.trim(),
        password,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        referralCode: referralCode.trim() || undefined,
      });
      navigation.navigate('VerifyPhone', { fromSignup: true });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err && typeof err.message === 'string'
            ? err.message
            : 'Could not create account. Try again.';
      if (/already registered|already in use/i.test(message)) {
        setEmailTaken(true);
        setEmailError('');
      } else {
        setSubmitError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.navigate('Welcome')} accessibilityLabel="Back" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(12, 110 - (insets.top + 44)) },
        ]}
      >
        <Animated.View style={titleStyle}>
          <TitleBlock title="Create your account" subtitle="Takes less than a minute." />
        </Animated.View>
        <Animated.View style={[styles.fields, fieldsStyle]}>
          <View style={styles.nameBlock}>
            <View style={styles.nameRow}>
              <View style={styles.nameField}>
                <TextField
                  label="First name"
                  value={firstName}
                  onChangeText={setFirstName}
                  autoCapitalize="words"
                  autoComplete="given-name"
                  textContentType="givenName"
                  returnKeyType="next"
                  error={firstNameError}
                  onSubmitEditing={() => lastRef.current?.focus()}
                />
              </View>
              <View style={styles.nameField}>
                <TextField
                  label="Last name"
                  value={lastName}
                  onChangeText={setLastName}
                  autoCapitalize="words"
                  autoComplete="family-name"
                  textContentType="familyName"
                  returnKeyType="next"
                  error={lastNameError}
                  inputRef={lastRef}
                  onSubmitEditing={() => emailRef.current?.focus()}
                />
              </View>
            </View>
            <Text style={[type.helper, styles.licence, { color: colors.textSecondary }]}>
              Exactly as it appears on your driver's licence.
            </Text>
          </View>
          <TextField
            label="Email"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setEmailTaken(false);
            }}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            error={emailTaken || emailError}
            inputRef={emailRef}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          {emailTaken ? (
            <Text style={[type.helper, { color: colors.error, marginTop: -8 }]}>
              That email's already in use.{' '}
              <Text
                accessibilityRole="link"
                onPress={() => navigation.navigate('AuthScreen', { tab: 'login' })}
                style={{ color: colors.link, fontFamily: fonts.heavy }}
              >
                Log in
              </Text>{' '}
              instead?
            </Text>
          ) : null}
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="password-new"
            textContentType="newPassword"
            returnKeyType="done"
            error={passwordInvalid && !passwordOk}
            inputRef={passwordRef}
            onSubmitEditing={handleSignUp}
            trailing={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                onPress={() => setShowPassword((shown) => !shown)}
                hitSlop={8}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={colors.textTertiary}
                />
              </Pressable>
            }
          />
          <View style={styles.rule}>
            {passwordOk ? (
              <Ionicons name="checkmark" size={14} color={colors.success} />
            ) : (
              <View style={[styles.dot, { backgroundColor: colors.textTertiary }]} />
            )}
            <Text style={[styles.ruleText, { color: passwordOk ? colors.success : colors.textTertiary }]}>
              At least 8 characters
            </Text>
          </View>
          {submitError ? (
            <Text style={[type.helper, { color: colors.error }]}>{submitError}</Text>
          ) : null}
        </Animated.View>
      </ScrollView>
      <BottomActions>
        <Animated.View style={[styles.actions, actionsStyle]}>
          <TermsCheckbox checked={agreed} onChange={setAgreed} />
          <Button
            label="Continue"
            disabled={!agreed}
            loading={submitting}
            onPress={handleSignUp}
          />
        </Animated.View>
      </BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingBottom: 220,
    gap: spacing.sectionGap,
  },
  fields: {
    gap: spacing.fieldGap,
  },
  nameBlock: {
    gap: 8,
  },
  nameRow: {
    flexDirection: 'row',
    gap: 10,
  },
  nameField: {
    flex: 1,
  },
  licence: {
    paddingHorizontal: 4,
  },
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -4,
    paddingHorizontal: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 3,
  },
  ruleText: {
    fontFamily: fonts.bold,
    fontSize: 13,
  },
  actions: {
    gap: spacing.buttonGap,
  },
});
