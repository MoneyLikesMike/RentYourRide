import React, { useState } from 'react';
import { Alert, Animated, Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';
import ScreenHeader from '../components/ui/ScreenHeader';
import TextField from '../components/ui/TextField';
import TitleBlock from '../components/ui/TitleBlock';
import { useRiseIn } from '../components/ui/useRiseIn';
import { spacing, useThemeColors } from '../constants/theme';
import { startEmailChange } from '../services/usersApi';
import { emailTypoUserMessage } from '../utils/emailDomainTypos';

export default function ChangeEmailScreen({ navigation: navProp, route: routeProp }) {
  const navigation = useNavigation();
  const route = useRoute();
  const nav = navProp || navigation;
  const rt = routeProp || route;
  const colors = useThemeColors();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [busy, setBusy] = useState(false);
  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);

  const onSend = async () => {
    if (busy) return;
    const next = email.trim();
    if (!next || !next.includes('@')) {
      Alert.alert('Invalid email', 'Enter a valid email address.');
      return;
    }
    const typo = emailTypoUserMessage(next);
    if (typo) {
      Alert.alert('Check email domain', typo);
      return;
    }
    setBusy(true);
    try {
      await startEmailChange(next);
      setSentTo(next);
    } catch (e) {
      Alert.alert('Could not start email change', e?.message || 'Try again later.');
    } finally {
      setBusy(false);
    }
  };

  const openMail = async () => {
    const url = Platform.OS === 'ios' ? 'message://' : 'mailto:';
    try {
      const can = await Linking.canOpenURL(url);
      if (!can) throw new Error('Mail is not available on this device.');
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert('Could not open Mail', e?.message || `Open the link we sent to ${sentTo}.`);
    }
  };

  if (sentTo) {
    return (
      <ResultScreen
        title="Check your inbox"
        subtitle={`Tap the link we sent to ${sentTo}.`}
        illustration={<Ionicons name="mail-open-outline" size={120} color={colors.primary} />}
        onBack={() => nav.goBack()}
      >
        <Button label="Open Mail" onPress={openMail} />
        <Button label="Resend link" variant="secondary" loading={busy} onPress={onSend} />
      </ResultScreen>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => nav.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Animated.View style={titleStyle}>
          <TitleBlock
            title="New email"
            subtitle="We'll send a link to confirm it. Your current email works until then."
          />
        </Animated.View>
        <Animated.View style={fieldsStyle}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoFocus
            autoCapitalize="none"
            keyboardType="email-address"
            textContentType="emailAddress"
            placeholder={rt?.params?.currentEmail || ''}
          />
        </Animated.View>
      </ScrollView>
      <BottomActions>
        <Button label="Send link" loading={busy} onPress={onSend} />
      </BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: spacing.screen, paddingTop: 12, gap: 22 },
});