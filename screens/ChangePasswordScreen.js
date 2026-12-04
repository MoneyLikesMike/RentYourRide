import React, { useState } from 'react';
import { Alert, Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { patchPassword, setPassword } from '../services/usersApi';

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
  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);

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
        await setPassword({ newPassword });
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
      Alert.alert('Could not update password', e?.message || 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => nav.goBack()} />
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