import { useState } from 'react';
import { Alert, Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AgreeTermsSheet from '../components/AgreeTermsSheet';
import { useSocialAuth } from '../components/useSocialAuth';
import { AppleMark, GoogleMark } from '../components/ui/BrandMarks';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import TextField from '../components/ui/TextField';
import TitleBlock from '../components/ui/TitleBlock';
import { useRiseIn } from '../components/ui/useRiseIn';
import { fonts, spacing, useThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { navigationRef, resetToMainTabs } from '../navigation/navigationRef';
import { peekGuestIntent } from '../utils/guestIntent';
import { signupRoute } from '../navigation/signupRoute';
import { ApiError } from '../services/authApi';

export default function LoginScreen() {
  const navigation = useNavigation();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { signIn, signOut, user, acceptTerms } = useAuth();
  const [termsProvider, setTermsProvider] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [savingTerms, setSavingTerms] = useState(false);
  const { busy, showApple, onApple, onGoogle } = useSocialAuth(setTermsProvider);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);
  const actionsStyle = useRiseIn(2);

  const handleLogin = async () => {
    setSubmitError('');
    setMismatch(false);
    let valid = true;
    if (!email.trim()) {
      setEmailError('Enter your email');
      valid = false;
    } else {
      setEmailError('');
    }
    if (!password) {
      setMismatch(false);
      setSubmitError('Enter your password');
      valid = false;
    }
    if (!valid) return;

    setSubmitting(true);
    try {
      const data = await signIn(email.trim(), password);
      if (data?.deletionCancelled) {
        Alert.alert(
          'Account restored',
          'Signing in cancelled your scheduled account deletion. Your account is active again.',
        );
      }
      if (peekGuestIntent()?.kind === 'hostStep') {
        resetToMainTabs();
        return;
      }
      const next = signupRoute(data?.user);
      if (next === 'phone' && navigationRef.isReady()) {
        navigationRef.reset({
          index: 0,
          routes: [{ name: 'VerifyPhone', params: { resume: true } }],
        });
        return;
      }
      if (next === 'terms') return;
      resetToMainTabs();
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : err && typeof err.message === 'string'
            ? err.message
            : 'Could not sign in. Check your connection and try again.';
      if (/invalid credentials/i.test(message)) {
        setMismatch(true);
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
          <TitleBlock
            title="Welcome back"
            subtitle="Log in to pick up where you left off."
            size="large"
          />
        </Animated.View>
        <Animated.View style={[styles.fields, fieldsStyle]}>
          <View style={styles.socialRow}>
            {showApple ? (
              <Button
                label="Apple"
                variant="dark"
                icon={<AppleMark color={colors.onDark} />}
                loading={busy === 'apple'}
                disabled={busy != null && busy !== 'apple'}
                onPress={onApple}
                style={styles.socialButton}
              />
            ) : null}
            <Button
              label="Google"
              variant="outline"
              icon={<GoogleMark />}
              loading={busy === 'google'}
              disabled={busy != null && busy !== 'google'}
              onPress={onGoogle}
              style={showApple ? styles.socialButton : styles.socialFull}
            />
          </View>
          <View style={styles.divider}>
            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
            <Text style={[styles.or, { color: colors.textTertiary }]}>or</Text>
            <View style={[styles.hairline, { backgroundColor: colors.separator }]} />
          </View>
          <TextField
            label="Email"
            testID="login-email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="username"
            returnKeyType="next"
            error={emailError || mismatch}
          />
          <TextField
            label="Password"
            testID="login-password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="password"
            textContentType="password"
            returnKeyType="done"
            error={mismatch}
            onSubmitEditing={handleLogin}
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
          {mismatch ? (
            <Text style={[styles.mismatch, { color: colors.error }]}>
              That email and password don't match.
            </Text>
          ) : null}
          {submitError ? (
            <Text style={[styles.mismatch, { color: colors.error }]}>{submitError}</Text>
          ) : null}
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Forgot password?"
            onPress={() => navigation.navigate('ForgotPasswordScreen', { email })}
            style={styles.forgot}
          >
            <Text style={[styles.forgotLabel, { color: colors.link }]}>Forgot password?</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
      <BottomActions>
        <Animated.View style={[styles.actions, actionsStyle]}>
          <Button label="Log in" testID="login-submit" loading={submitting} onPress={handleLogin} />
          <Text style={[styles.switchText, { color: colors.textSecondary }]}>
            New here?{' '}
            <Text
              accessibilityRole="link"
              onPress={() => navigation.navigate('AuthScreen', { tab: 'signup' })}
              style={{ color: colors.link, fontFamily: fonts.heavy }}
            >
              Create an account
            </Text>
          </Text>
        </Animated.View>
      </BottomActions>
      <AgreeTermsSheet
        visible={termsProvider != null}
        provider={termsProvider}
        email={user?.email}
        checked={agreed}
        onChange={setAgreed}
        agreeing={savingTerms}
        onAgree={async () => {
          setSavingTerms(true);
          try {
            await acceptTerms();
            setTermsProvider(null);
            setAgreed(false);
            navigation.reset({
              index: 0,
              routes: [{ name: 'VerifyPhone', params: { resume: true } }],
            });
          } catch {
            setSavingTerms(false);
          }
        }}
        onCancel={() => {
          setTermsProvider(null);
          setAgreed(false);
          signOut();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: spacing.screen,
    paddingBottom: 180,
    gap: spacing.sectionGap,
  },
  fields: {
    gap: spacing.fieldGap,
  },
  socialRow: {
    flexDirection: 'row',
    gap: 10,
  },
  socialButton: {
    flex: 1,
  },
  socialFull: {
    flex: 1,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  hairline: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  or: {
    fontFamily: fonts.bold,
    fontSize: 13,
  },
  mismatch: {
    fontFamily: fonts.bold,
    fontSize: 14,
    marginTop: -8,
    paddingHorizontal: 4,
  },
  forgot: {
    alignSelf: 'flex-end',
    minHeight: 44,
    justifyContent: 'center',
  },
  forgotLabel: {
    fontFamily: fonts.heavy,
    fontSize: 15,
  },
  actions: {
    gap: spacing.buttonGap,
  },
  switchText: {
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
  },
});
