import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { postJson } from '../services/authApi';
import { apiFetch } from '../services/apiClient';
import * as tokens from '../services/authTokens';
import {
  configureGoogleSignIn,
  signInWithAppleNative,
  signInWithGoogleNative,
} from '../services/socialAuthNative';
import { PROFILE_STORAGE_KEYS, STORAGE_AUTH_USER } from '../constants/storageKeys';
import { resetToWelcome } from '../navigation/navigationRef';
import { clearGuestIntent } from '../utils/guestIntent';
import { clearSessionExpired } from '../services/sessionGate';

const AuthContext = createContext(null);

function compactUser(apiUser) {
  if (!apiUser || typeof apiUser !== 'object') return null;
  return {
    id: apiUser.id,
    email: apiUser.email,
    firstName: apiUser.firstName ?? '',
    lastName: apiUser.lastName ?? '',
    fullName: apiUser.fullName ?? '',
    role: apiUser.role,
    termsAcceptedAt: Object.prototype.hasOwnProperty.call(apiUser, 'termsAcceptedAt')
      ? apiUser.termsAcceptedAt
      : undefined,
    onboardingCompletedAt: Object.prototype.hasOwnProperty.call(apiUser, 'onboardingCompletedAt')
      ? apiUser.onboardingCompletedAt
      : undefined,
    voiceAvailable: !!apiUser.voiceAvailable,
    appleConnected: !!apiUser.appleConnected,
    googleConnected: !!apiUser.googleConnected,
  };
}

async function persistSession(loginPayload) {
  const { user: apiUser, token } = loginPayload;
  if (!token?.accessToken || !token?.refreshToken) {
    throw new Error('Sign-in response was missing tokens. Try again or contact support.');
  }
  const c = compactUser(apiUser);
  clearSessionExpired();
  await tokens.setTokenPair(token.accessToken, token.refreshToken);
  await AsyncStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(c));
  return c;
}

export function AuthProvider({ children }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(null);

  useEffect(() => {
    configureGoogleSignIn();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const access = await tokens.getAccessToken();
        const refresh = await tokens.getRefreshToken();
        const raw = await AsyncStorage.getItem(STORAGE_AUTH_USER);
        if (cancelled) return;
        if (access && refresh) {
          let stored = null;
          if (raw) {
            try {
              stored = JSON.parse(raw);
            } catch {
              stored = null;
            }
          }
          try {
            const me = await apiFetch('/v1/users/me');
            stored = compactUser(me);
            if (stored) {
              await AsyncStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(stored));
            }
          } catch {
            // Keep the saved account if the server cannot be reached.
          }
          if (!cancelled) setUser(stored);
        } else {
          setUser(null);
          await AsyncStorage.removeItem(STORAGE_AUTH_USER).catch(() => {});
        }
      } catch {
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const data = await postJson('/v1/auth/login', { email: email.trim(), password });
    const c = await persistSession(data);
    setUser(c);
    return data;
  }, []);

  const signInAsQa = useCallback(async (email) => {
    if (typeof __DEV__ === 'undefined' || !__DEV__) {
      throw new Error('QA sign-in is only in a development build');
    }
    const data = await postJson('/v1/auth/qa-login', { email: String(email || '').trim() });
    const c = await persistSession(data);
    setUser(c);
    return data;
  }, []);

  const signUp = useCallback(async ({ email, password, firstName, lastName, referralCode }) => {
    const body = {
      email: email.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      password,
      acceptedTerms: true,
    };
    if (referralCode?.trim()) body.referralCode = referralCode.trim();
    const data = await postJson('/v1/auth/register', body);
    const c = await persistSession(data);
    setUser(c);
  }, []);

  const signInWithGoogle = useCallback(async (referralCode) => {
    const native = await signInWithGoogleNative();
    const payload = {
      idToken: native.idToken,
      firstName: native.firstName || undefined,
      lastName: native.lastName || undefined,
    };
    if (referralCode?.trim()) payload.referralCode = referralCode.trim();
    const data = await postJson('/v1/auth/google', payload);
    const c = await persistSession(data);
    setUser(c);
    return { isNewUser: !!data.isNewUser, deletionCancelled: !!data.deletionCancelled, user: c };
  }, []);

  const signInWithApple = useCallback(async (referralCode) => {
    const native = await signInWithAppleNative();
    const payload = {
      identityToken: native.identityToken,
      firstName: native.firstName || undefined,
      lastName: native.lastName || undefined,
      email: native.email || undefined,
    };
    if (referralCode?.trim()) payload.referralCode = referralCode.trim();
    const data = await postJson('/v1/auth/apple', payload);
    const c = await persistSession(data);
    setUser(c);
    return { isNewUser: !!data.isNewUser, deletionCancelled: !!data.deletionCancelled, user: c };
  }, []);

  const signOut = useCallback(async () => {
    try {
      const push = await import('../services/pushNotifications');
      const token = push.getLastRegisteredPushToken() || (await push.readCachedPushToken());
      if (token) await push.unregisterPushToken(token);
    } catch (_) {
      /* ignore */
    }
    await tokens.clearTokens();
    await AsyncStorage.removeItem(STORAGE_AUTH_USER).catch(() => {});
    await AsyncStorage.multiRemove(PROFILE_STORAGE_KEYS).catch(() => {});
    // Also drop legacy device-wide payment cache (pre user-scoped keys).
    await AsyncStorage.removeItem('@ryr_payment_methods_v1').catch(() => {});
    await AsyncStorage.removeItem('@ryr/recent-searches').catch(() => {});
    await AsyncStorage.removeItem('@ryr_trips_role_v1').catch(() => {});
    setUser(null);
    clearGuestIntent();
    resetToWelcome();
  }, []);

  /** Merge fields from GET/PATCH /me (or confirm-email-change) into stored auth user. */
  const applyUser = useCallback(async (apiUser) => {
    const c = compactUser(apiUser);
    if (!c) return null;
    setUser((prev) => {
      const merged = { ...(prev || {}), ...c };
      AsyncStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
    return c;
  }, []);

  const acceptTerms = useCallback(async () => {
    const data = await apiFetch('/v1/auth/accept-terms', { method: 'POST', json: {} });
    return applyUser(data?.user);
  }, [applyUser]);

  const value = useMemo(
    () => ({
      isReady: ready,
      isAuthenticated: !!user,
      user,
      signIn,
      signInAsQa,
      signUp,
      signInWithGoogle,
      signInWithApple,
      signOut,
      applyUser,
      acceptTerms,
    }),
    [ready, user, signIn, signInAsQa, signUp, signInWithGoogle, signInWithApple, signOut, applyUser, acceptTerms],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
