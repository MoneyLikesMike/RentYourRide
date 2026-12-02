import { useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import TextField from '../components/ui/TextField';
import TitleBlock from '../components/ui/TitleBlock';
import { useRiseIn } from '../components/ui/useRiseIn';
import { useThemeColors } from '../constants/theme';
import { resetPassword } from '../services/authApi';
import PasswordChangeSuccessScreen from './PasswordChangeSuccessScreen';
import ResetLinkExpiredScreen from './ResetLinkExpiredScreen';

export default function ResetPasswordScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const colors = useThemeColors();
  const token = String(route.params?.token || '').trim();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [expired, setExpired] = useState(!token);
  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);

  const save = async () => {
    let valid = true;
    if (password.length < 8) {
      setPasswordError('Make it at least 8 characters.');
      valid = false;
    } else {
      setPasswordError('');
    }
    if (confirm !== password) {
      setConfirmError("Passwords don't match.");
      valid = false;
    } else {
      setConfirmError('');
    }
    if (!valid) return;

    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      const message = err?.message || '';
      if (/invalid or expired/i.test(message) || err?.status === 401) {
        setExpired(true);
      } else {
        setPasswordError(message || 'Could not save that password.');
      }
    } finally {
      setBusy(false);
    }
  };

  if (expired) return <ResetLinkExpiredScreen />;
  if (done) {
    return (
      <PasswordChangeSuccessScreen
        navigation={{ goBack: () => navigation.navigate('AuthScreen', { tab: 'login' }) }}
      />
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} accessibilityLabel="Back" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Animated.View style={titleStyle}>
          <TitleBlock title="Set a new password" subtitle="Make it at least 8 characters." />
        </Animated.View>
        <Animated.View style={[styles.fields, fieldsStyle]}>
          <TextField
            label="New password"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setPasswordError('');
            }}
            autoFocus
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            textContentType="newPassword"
            autoComplete="password-new"
            error={passwordError}
            trailing={
              <Eye
                shown={showPassword}
                onPress={() => setShowPassword((value) => !value)}
                color={colors.textTertiary}
              />
            }
          />
          <TextField
            label="Confirm password"
            value={confirm}
            onChangeText={(value) => {
              setConfirm(value);
              setConfirmError('');
            }}
            secureTextEntry={!showConfirm}
            autoCapitalize="none"
            textContentType="newPassword"
            autoComplete="password-new"
            error={confirmError || undefined}
            trailing={
              <Eye
                shown={showConfirm}
                onPress={() => setShowConfirm((value) => !value)}
                color={colors.textTertiary}
              />
            }
          />
        </Animated.View>
      </ScrollView>
      <BottomActions>
        <Button label="Save password" loading={busy} onPress={save} />
      </BottomActions>
    </View>
  );
}

function Eye({ shown, onPress, color }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={shown ? 'Hide password' : 'Show password'}
      onPress={onPress}
      hitSlop={8}
    >
      <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={20} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 22 },
  fields: { gap: 14 },
});
