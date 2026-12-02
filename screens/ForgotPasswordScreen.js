import { useState } from 'react';
import { Alert, Animated, ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import BottomActions from '../components/ui/BottomActions';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import TextField from '../components/ui/TextField';
import TitleBlock from '../components/ui/TitleBlock';
import { useRiseIn } from '../components/ui/useRiseIn';
import { useThemeColors } from '../constants/theme';
import { forgotPassword } from '../services/authApi';

export default function ForgotPasswordScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const colors = useThemeColors();
  const [email, setEmail] = useState(String(route.params?.email || ''));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const titleStyle = useRiseIn(0);
  const fieldsStyle = useRiseIn(1);

  const send = async () => {
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      setError(trimmed ? 'Enter a valid email' : 'Enter your email');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await forgotPassword(trimmed);
      navigation.navigate('ResetLinkSentScreen');
    } catch (err) {
      Alert.alert('Could not send the link', err?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader
        onBack={() => navigation.navigate('AuthScreen', { tab: 'login' })}
        accessibilityLabel="Back"
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Animated.View style={titleStyle}>
          <TitleBlock
            title="Forgot your password?"
            subtitle="We'll email you a link to set a new one."
          />
        </Animated.View>
        <Animated.View style={fieldsStyle}>
          <TextField
            label="Email"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setError('');
            }}
            autoFocus
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={send}
            error={error}
          />
        </Animated.View>
      </ScrollView>
      <BottomActions>
        <Button label="Send link" loading={busy} onPress={send} />
      </BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, gap: 22 },
});
