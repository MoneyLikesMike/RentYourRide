import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRoute, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';
import { STORAGE_AUTH_USER } from '../constants/storageKeys';
import { useAuth } from '../context/AuthContext';
import { confirmEmailChange } from '../services/authApi';
import { useThemeColors } from '../constants/theme';

export default function EmailChangeSuccessScreen({ navigation: navProp, route: routeProp }) {
  const navigation = useNavigation();
  const route = useRoute();
  const nav = navProp || navigation;
  const rt = routeProp || route;
  const colors = useThemeColors();
  const token = (rt?.params?.token || '').trim();
  const { applyUser } = useAuth();
  const [phase, setPhase] = useState('working');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const startedToken = useRef('');

  useEffect(() => {
    if (startedToken.current === token) return undefined;
    startedToken.current = token;
    let cancelled = false;
    (async () => {
      if (!token) {
        if (!cancelled) {
          setError('Open the confirmation link from your email again.');
          setPhase('error');
        }
        return;
      }
      try {
        const result = await confirmEmailChange(token);
        const next = result?.user;
        if (next && applyUser) {
          await applyUser(next);
        } else if (next?.email) {
          const raw = await AsyncStorage.getItem(STORAGE_AUTH_USER);
          if (raw) {
            try {
              const prev = JSON.parse(raw);
              await AsyncStorage.setItem(
                STORAGE_AUTH_USER,
                JSON.stringify({ ...prev, email: next.email }),
              );
            } catch {
              /* ignore */
            }
          }
        }
        if (cancelled) return;
        setEmail(next?.email || '');
        setPhase('done');
      } catch (e) {
        if (cancelled) return;
        setError(
          e?.message ||
            'This link is invalid or has expired. Request a new one from Login and security.',
        );
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyUser, token]);

  const leave = () => {
    if (nav?.canGoBack?.()) nav.goBack();
    else {
      nav.navigate('MainTabs', {
        screen: 'ProfileScreen',
        params: { screen: 'ContactInformationScreen', initial: false },
      });
    }
  };

  if (phase === 'working') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (phase === 'error') {
    return (
      <ResultScreen
        title="Could not update email"
        subtitle={error}
        illustration={<Ionicons name="mail-open-outline" size={120} color={colors.primary} />}
        onBack={leave}
      >
        <Button label="Back" onPress={leave} />
      </ResultScreen>
    );
  }

  return (
    <ResultScreen
      title="Email updated"
      subtitle={
        email
          ? `We'll use ${email} from now on.`
          : "We'll use your new email from now on."
      }
      illustration={<Ionicons name="mail-open-outline" size={120} color={colors.primary} />}
      onBack={leave}
    >
      <Button label="Done" onPress={leave} />
    </ResultScreen>
  );
}
