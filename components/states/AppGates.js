import { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import Button from '../ui/Button';
import ResultScreen from '../ui/ResultScreen';
import StateArt from './StateArt';
import { OfflineScreen, SessionExpiredScreen, UpdateRequiredScreen } from './ProblemScreens';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { apiFetch } from '../../services/apiClient';
import {
  clearSessionExpired,
  subscribeSessionExpired,
} from '../../services/sessionGate';
import {
  markNotificationPrompt,
  maybeOpenNotificationPrompt,
  setNotificationPromptOpener,
} from '../../services/notificationPrompt';
import { turnOnNotifications } from '../../services/pushNotifications';
import { fonts, palette, useThemeColors } from '../../constants/theme';

function nativeBuild() {
  const value = Number(Constants.nativeBuildVersion || Constants.expoConfig?.ios?.buildNumber || 0);
  return Number.isFinite(value) ? value : 0;
}

export function UpdateRequiredGate() {
  const [config, setConfig] = useState(null);
  useEffect(() => {
    let live = true;
    apiFetch('/v1/app/config', { auth: false })
      .then((body) => { if (live) setConfig(body); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  if (!config) return null;
  const min = Platform.OS === 'ios' ? Number(config.minIosBuild) : Number(config.minAndroidBuild);
  if (!Number.isFinite(min) || min <= 0 || nativeBuild() >= min) return null;
  return (
    <View style={styles.cover}>
      <UpdateRequiredScreen storeUrl={config.iosStoreUrl} />
    </View>
  );
}

export function SessionExpiredGate() {
  const { signOut } = useAuth();
  const [open, setOpen] = useState(false);
  useEffect(() => subscribeSessionExpired(() => setOpen(true)), []);
  if (!open) return null;
  return (
    <View style={styles.cover}>
      <SessionExpiredScreen
        onLogin={() => {
          setOpen(false);
          clearSessionExpired();
          signOut();
        }}
      />
    </View>
  );
}

export function NotificationPromptGate() {
  const { isAuthenticated, isReady } = useAuth();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('login');

  useEffect(() => setNotificationPromptOpener((why) => {
    setReason(why || 'login');
    setOpen(true);
  }), []);

  useEffect(() => {
    if (!isAuthenticated || !isReady) return undefined;
    let live = true;
    Notifications.getPermissionsAsync()
      .then((perm) => {
        if (!live || perm.status === 'granted') return;
        maybeOpenNotificationPrompt('login');
      })
      .catch(() => {});
    return () => { live = false; };
  }, [isAuthenticated, isReady]);

  if (!open) return null;

  const close = async (value) => {
    await markNotificationPrompt(value);
    setOpen(false);
  };

  return (
    <View style={styles.cover}>
      <ResultScreen
        hideBack
        title="Never miss a reply"
        subtitle="Know the moment a host answers or it's time to check in."
        illustration={<StateArt name="notifications-outline" />}
      >
        <Button
          label="Turn on notifications"
          onPress={async () => {
            try {
              const result = await turnOnNotifications();
              // Dismiss as soon as iOS answers — never wait on push token registration.
              if (result === 'granted') await close('granted');
              else await close(reason === 'request' ? 'done' : 'later');
            } catch {
              await close(reason === 'request' ? 'done' : 'later');
            }
          }}
        />
        <Button label="Not now" variant="secondary" onPress={() => close(reason === 'request' ? 'done' : 'later')} />
      </ResultScreen>
    </View>
  );
}

export function OfflineBanner() {
  const colors = useThemeColors();
  const { online } = useNetwork();
  if (online) return null;
  return (
    <View style={[styles.banner, { backgroundColor: colors.dark }]} pointerEvents="none">
      <Text style={styles.bannerText}>You're offline</Text>
    </View>
  );
}

export function OfflineCover({ onRetry }) {
  return (
    <View style={styles.cover}>
      <OfflineScreen onRetry={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 40,
  },
  banner: {
    position: 'absolute',
    top: 54,
    alignSelf: 'center',
    zIndex: 30,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  bannerText: {
    fontFamily: fonts.heavy,
    fontSize: 13,
    color: palette.white,
  },
});

export async function openNotificationSettings() {
  await Linking.openSettings();
}
