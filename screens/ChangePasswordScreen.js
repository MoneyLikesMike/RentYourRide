import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import TextField from '../components/ui/TextField';
import TitleBlock from '../components/ui/TitleBlock';
import PasswordRuleList from '../components/profile/PasswordRuleList';
import { useRiseIn } from '../components/ui/useRiseIn';
import { spacing, useThemeColors } from '../constants/theme';
import { getMe, patchPassword, setPassword } from '../services/usersApi';
import {
  isSocialAuthCancellation,
  signInWithAppleNative,
  signInWithGoogleNative,
} from '../services/socialAuthNative';

export default function ChangePasswordScreen({ navigation: navProp, route: routeProp, onSave }) {
  const navigation = useNavigation();
  const route = useRoute();
  const nav = navProp || navigation;
  const rt = routeProp || route;
  const colors = useThemeColors();
  const settingFirst = rt?.params?.mode === 'set' || rt?.params?.setFirst;
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState({
    apple: !!rt?.params?.appleConnected,
    google: !!rt?.params?.googleConnected,
  });
  const [providersReady, setProvidersReady] = useState(!settingFirst);
  const [reauth, setReauth] = useState(null);
  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);

  useEffect(() => {
    if (!settingFirst) return undefined;
    let cancelled = false;
    getMe()
      .then((me) => {
        if (cancelled || !me) return;
        setProviders({
          apple: !!me.appleConnected,
          google: !!me.googleConnected,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setProvidersReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [settingFirst]);

  const lenOk = newPassword.length >= 8;
  const diffOk = settingFirst || !currentPassword || newPassword !== currentPassword;
  const canSave = lenOk && diffOk && (settingFirst || currentPassword.length > 0);

  const finish = () => {
    if (onSave) onSave();
    else nav.goBack();
  };

  const save = async () => {
    if (!canSave || busy) return;
    setBusy(true);
    try {
      if (settingFirst) {
        await setPassword({ newPassword, ...reauth });
      } else {
        await patchPassword({ currentPassword, newPassword });
      }
      if (settingFirst) {
        finish();
        setTimeout(() => {
          nav.navigate?.('PasswordChangeSuccessScreen');
        }, 200);
      } else {
        nav.navigate('PasswordChangeSuccessScreen');
      }
    } catch (e) {
      const message = e?.message || 'Try again.';
      if (settingFirst && /sign in again/i.test(message)) {
        setReauth(null);
      }
      Alert.alert('Could not update password', message);
    } finally {
      setBusy(false);
    }
  };

  const continueWith = async (provider) => {
    if (busy) return;
    setBusy(true);
    try {
      if (provider === 'apple') {
        const native = await signInWithAppleNative();
        setReauth({ appleIdentityToken: native.identityToken });
      } else {
        const native = await signInWithGoogleNative();
        setReauth({ googleIdToken: native.idToken });
      }
    } catch (e) {
      if (!isSocialAuthCancellation(e)) {
        Alert.alert(
          provider === 'apple' ? 'Could not continue with Apple' : 'Could not continue with Google',
          e?.message || 'Try again.',
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const onBack = () => {
    if (settingFirst && reauth) {
      setReauth(null);
      return;
    }
    nav.goBack();
  };

  if (settingFirst && !reauth) {
    const both = providers.apple && providers.google;
    const subtitle = both
      ? 'Continue with Apple or Google first, so we know it\'s you.'
      : providers.apple
        ? 'Continue with Apple first, so we know it\'s you.'
        : providers.google
          ? 'Continue with Google first, so we know it\'s you.'
          : 'Connect Apple or Google from Login and security, then add a password.';
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader onBack={onBack} />
        <ScrollView contentContainerStyle={styles.content}>
          <TitleBlock title="Add a password" subtitle={subtitle} />
          {!providersReady ? <ActivityIndicator color={colors.primary} /> : null}
        </ScrollView>
        {providersReady ? (
          <BottomActions>
            {providers.apple ? (
              <Button
                label="Continue with Apple"
                loading={busy}
                onPress={() => continueWith('apple')}
              />
            ) : null}
            {providers.google ? (
              <Button
                label="Continue with Google"
                variant={providers.apple ? 'secondary' : 'primary'}
                loading={busy}
                onPress={() => continueWith('google')}
              />
            ) : null}
            {!providers.apple && !providers.google ? (
              <Button label="Back" variant="secondary" onPress={onBack} />
            ) : null}
          </BottomActions>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={onBack} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Animated.View style={titleStyle}>
          <TitleBlock
            title={settingFirst ? 'Add a password' : 'New password'}
            subtitle="Type to see the checks update."
          />
        </Animated.View>
        <Animated.View style={fieldsStyle}>
          <View style={styles.fields}>
          {!settingFirst ? (
            <TextField
              label="Current password"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry={!showCurrent}
              autoCapitalize="none"
              textContentType="password"
              trailing={(
                <Eye shown={showCurrent} onPress={() => setShowCurrent((v) => !v)} color={colors.textTertiary} />
              )}
            />
          ) : null}
          <TextField
            label="New password"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry={!showNew}
            autoCapitalize="none"
            textContentType="newPassword"
            autoComplete="password-new"
            trailing={(
              <Eye shown={showNew} onPress={() => setShowNew((v) => !v)} color={colors.textTertiary} />
            )}
          />
          <PasswordRuleList
            newPassword={newPassword}
            currentPassword={currentPassword}
            settingFirst={settingFirst}
          />
          {!settingFirst ? (
            <Pressable
              onPress={() => nav.navigate('ForgotPasswordScreen')}
              accessibilityRole="link"
              style={styles.forgot}
            >
              <Text style={{ color: colors.link, fontFamily: 'Nunito_800ExtraBold', fontSize: 15 }}>
                Forgot your current password?
              </Text>
            </Pressable>
          ) : null}
          </View>
        </Animated.View>
      </ScrollView>
      <BottomActions>
        <Button
          label={settingFirst ? 'Save password' : 'Update password'}
          loading={busy}
          disabled={!canSave}
          onPress={save}
        />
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
  content: { paddingHorizontal: spacing.screen, paddingTop: 12, gap: 22 },
  fields: { gap: 14 },
  forgot: { marginTop: 8 },
});