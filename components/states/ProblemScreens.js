import { useCallback, useState } from 'react';
import { Linking } from 'react-native';
import Button from '../ui/Button';
import ResultScreen from '../ui/ResultScreen';
import StateArt from './StateArt';
import { openCrispChat } from '../../services/crispChat';
import { QaWelcomeEntry } from '../dev/QaDevMenu';
import { navigationRef } from '../../navigation/navigationRef';

function resolveBackAction(onBack) {
  if (typeof onBack === 'function') return onBack;
  return () => {
    if (navigationRef.isReady() && navigationRef.canGoBack()) {
      navigationRef.goBack();
      return;
    }
    if (navigationRef.isReady()) {
      try {
        navigationRef.navigate('MainTabs', { screen: 'HomeTab' });
      } catch (_) {
        try {
          navigationRef.navigate('HomeTab');
        } catch (__) {
          /* nowhere safe to go */
        }
      }
    }
  };
}

function resolveBackIcon(backIcon, onBack) {
  if (backIcon) return backIcon;
  // Root / no history → close; otherwise back.
  if (navigationRef.isReady() && navigationRef.canGoBack()) return 'back';
  if (typeof onBack === 'function') return 'close';
  return 'close';
}

async function runRetry(onRetry, setRetrying, retrying) {
  if (!onRetry || retrying) return;
  setRetrying(true);
  try {
    await Promise.resolve(onRetry());
  } finally {
    // If the request fails again the parent keeps rendering this screen.
    setRetrying(false);
  }
}

export function OfflineScreen({ onRetry, onBack }) {
  const [retrying, setRetrying] = useState(false);
  const handleBack = useCallback(() => resolveBackAction(onBack)(), [onBack]);
  const handleRetry = useCallback(
    () => runRetry(onRetry, setRetrying, retrying),
    [onRetry, retrying],
  );

  return (
    <ResultScreen
      onBack={handleBack}
      backIcon={resolveBackIcon(undefined, onBack)}
      title="You're offline"
      subtitle="We'll reconnect automatically and pick up where you left off."
      illustration={<StateArt name="cloud-offline-outline" />}
    >
      <Button label="Try again" loading={retrying} onPress={handleRetry} />
    </ResultScreen>
  );
}

export function WentWrongScreen({ onRetry, onBack, backIcon }) {
  const [retrying, setRetrying] = useState(false);
  const icon = resolveBackIcon(backIcon, onBack);
  const handleBack = useCallback(() => resolveBackAction(onBack)(), [onBack]);
  const handleRetry = useCallback(
    () => runRetry(onRetry, setRetrying, retrying),
    [onRetry, retrying],
  );

  return (
    <ResultScreen
      onBack={handleBack}
      backIcon={icon}
      title="Something went wrong"
      subtitle="Please try again. If it keeps happening, we're here to help."
      illustration={<StateArt name="warning-outline" />}
    >
      <Button label="Try again" loading={retrying} onPress={handleRetry} />
      <Button label="Contact support" variant="secondary" onPress={() => openCrispChat()} />
    </ResultScreen>
  );
}

export function SessionExpiredScreen({ onLogin }) {
  return (
    <ResultScreen
      hideBack
      title="Please log in again"
      subtitle="You were signed out to keep your account safe."
      illustration={<StateArt name="shield-checkmark-outline" />}
    >
      <Button label="Log in" onPress={onLogin} />
      <QaWelcomeEntry />
    </ResultScreen>
  );
}

export function UpdateRequiredScreen({ storeUrl }) {
  return (
    <ResultScreen
      hideBack
      title="Time for an update"
      subtitle="Update to keep booking — it only takes a moment."
      illustration={<StateArt name="phone-portrait-outline" />}
    >
      <Button
        label="Update now"
        onPress={() => Linking.openURL(storeUrl || 'https://apps.apple.com/us/app/rent-your-ride/id1495074000')}
      />
    </ResultScreen>
  );
}

export function loadFailureKind(err, online) {
  if (!err || err?.body?.code === 'session_expired' || err?.code === 'session_expired') return null;
  const status = Number(err?.status);
  const message = String(err?.message || '');
  if (status >= 500 || /timeout|timed out/i.test(message)) return 'wrong';
  if (online === false || /network|failed to fetch|internet|offline/i.test(message)) return 'offline';
  return null;
}
