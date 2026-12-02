import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/authApi';
import { isAppleSignInAvailable, isSocialAuthCancellation } from '../services/socialAuthNative';
import { navigationRef, resetToMainTabs } from '../navigation/navigationRef';
import { signupRoute } from '../navigation/signupRoute';

/**
 * Apple and Google sign-in used by Welcome and Log in.
 * New accounts are handed to `onNewUser` ('apple' or 'google'). Returning people go Home.
 */
export function useSocialAuth(onNewUser) {
  const { signInWithApple, signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(null);
  const showApple = isAppleSignInAvailable();

  const finish = useCallback(
    (provider, result) => {
      if (result?.deletionCancelled) {
        Alert.alert(
          'Account restored',
          'Signing in cancelled your scheduled account deletion. Your account is active again.',
        );
      }
      const next = signupRoute(result?.user);
      if (next === 'terms') {
        onNewUser(provider);
        return;
      }
      if (next === 'phone' && navigationRef.isReady()) {
        navigationRef.reset({
          index: 0,
          routes: [{ name: 'VerifyPhone', params: { resume: true } }],
        });
        return;
      }
      resetToMainTabs();
    },
    [onNewUser],
  );

  const handleError = useCallback((err) => {
    if (isSocialAuthCancellation(err)) return;
    const message =
      err instanceof ApiError
        ? err.message
        : err && typeof err.message === 'string'
          ? err.message
          : 'Could not sign in. Try again.';
    Alert.alert('Sign in failed', message);
  }, []);

  const onApple = useCallback(async () => {
    setBusy('apple');
    try {
      finish('apple', await signInWithApple());
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  }, [finish, handleError, signInWithApple]);

  const onGoogle = useCallback(async () => {
    setBusy('google');
    try {
      finish('google', await signInWithGoogle());
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(null);
    }
  }, [finish, handleError, signInWithGoogle]);

  return { busy, showApple, onApple, onGoogle };
}
