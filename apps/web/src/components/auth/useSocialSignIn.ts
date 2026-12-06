import { useState } from 'react';
import { ApiError } from '../../api/http';
import { useAuth } from '../../auth/AuthContext';
import { isAppleSignInConfigured } from '../../auth/appleSignIn';
import { isGoogleSignInConfigured } from '../../auth/googleSignIn';
import { useToast } from '../ui';

export const LAST_METHOD_KEY = 'ryr.lastSignInMethod';

function message(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

/** Apple and Google sign-in shared by the log in and sign up screens. */
export function useSocialSignIn() {
  const { signInWithApple, signInWithGoogle } = useAuth();
  const toast = useToast();
  const [appleBusy, setAppleBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = (result: { deletionCancelled?: boolean } | void, method: string) => {
    try {
      sessionStorage.setItem(LAST_METHOD_KEY, method);
    } catch {
      /* private mode */
    }
    if (result?.deletionCancelled) {
      toast.show('Signing in cancelled your scheduled account deletion. Your account is active again.');
    }
  };

  const apple = async () => {
    setError(null);
    if (!isAppleSignInConfigured()) {
      setError('Apple Sign In is not configured yet (set VITE_APPLE_CLIENT_ID).');
      return;
    }
    setAppleBusy(true);
    try {
      finish(await signInWithApple(), 'apple');
    } catch (err) {
      setError(message(err, 'Apple sign-in failed'));
    } finally {
      setAppleBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    if (!isGoogleSignInConfigured()) {
      setError('Google Sign In is not configured (set VITE_GOOGLE_CLIENT_ID).');
      return;
    }
    setGoogleBusy(true);
    try {
      finish(await signInWithGoogle(), 'google');
    } catch (err) {
      setError(message(err, 'Google sign-in failed'));
    } finally {
      setGoogleBusy(false);
    }
  };

  return { apple, google, appleBusy, googleBusy, error, setError, busy: appleBusy || googleBusy };
}
