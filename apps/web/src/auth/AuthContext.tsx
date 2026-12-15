import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as authApi from '../api/auth';
import {
  getAccessToken,
  getRefreshToken,
  getUserJson,
  SESSION_CLEARED_EVENT,
  setUserJson,
} from '../api/storage';
import type { AuthUser } from '../api/types';
import { getMe, type MeUser } from '../api/users';
import { trackEvent } from '../utils/analytics';
import { applyStoredReferralCode } from './referral';
import {
  isAppleSignInCancellation,
  signInWithAppleWeb,
} from './appleSignIn';
import {
  isGoogleSignInCancellation,
  signInWithGoogleWeb,
} from './googleSignIn';

export interface AuthContextValue {
  isAuthenticated: boolean;
  user: AuthUser | null;
  signIn: (email: string, password: string) => Promise<{ deletionCancelled?: boolean } | void>;
  /** The caller must have the terms checkbox ticked; acceptedTerms is always sent. */
  signUp: (input: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
  }) => Promise<void>;
  signInWithApple: () => Promise<SocialSignInResult | void>;
  signInWithGoogle: () => Promise<SocialSignInResult | void>;
  /** Records Terms/Privacy acceptance (Apple/Google first sign-in) and refreshes the profile. */
  acceptTerms: () => Promise<void>;
  signOut: () => void;
  /** Refresh full profile from GET /v1/users/me and update local session. */
  refreshProfile: () => Promise<MeUser | null>;
  /** Persist a MeUser into the auth session (after patch/avatar). */
  applyMeUser: (me: MeUser) => void;
}

export type SocialSignInResult = {
  deletionCancelled?: boolean;
  /** True when this sign-in created the account. */
  isNewUser?: boolean;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function hasSession(): boolean {
  return !!(getAccessToken() || getRefreshToken());
}

function meToAuthUser(me: MeUser): AuthUser {
  return {
    id: me.id,
    email: me.email,
    firstName: me.firstName,
    lastName: me.lastName,
    fullName: me.fullName,
    role: me.role,
    emailVerified: !!me.emailVerified,
    phone: me.phone,
    phoneVerified: me.phoneVerified,
    addressLine: me.addressLine,
    addressCity: me.addressCity,
    addressProvince: me.addressProvince,
    addressPostalCode: me.addressPostalCode,
    addressCountry: me.addressCountry,
    licenseNumber: me.licenseNumber,
    licenseVerified: me.licenseVerified,
    aboutBio: me.aboutBio,
    avatarUrl: me.avatarUrl,
    termsAcceptedAt: me.termsAcceptedAt,
    onboardingCompletedAt: me.onboardingCompletedAt,
    hostServiceFeeRate: me.hostServiceFeeRate ?? null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessionVersion, setSessionVersion] = useState(0);
  const bump = useCallback(() => setSessionVersion((v) => v + 1), []);

  useEffect(() => {
    const onCleared = () => bump();
    window.addEventListener(SESSION_CLEARED_EVENT, onCleared);
    return () => window.removeEventListener(SESSION_CLEARED_EVENT, onCleared);
  }, [bump]);

  const user = useMemo(() => getUserJson(), [sessionVersion]);
  const isAuthenticated = useMemo(() => hasSession(), [sessionVersion]);

  const applyMeUser = useCallback(
    (me: MeUser) => {
      setUserJson(meToAuthUser(me));
      bump();
    },
    [bump],
  );

  const refreshProfile = useCallback(async () => {
    if (!hasSession()) return null;
    try {
      const me = await getMe();
      applyMeUser(me);
      return me;
    } catch {
      return null;
    }
  }, [applyMeUser]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const data = await authApi.login(email, password);
      trackEvent('login', { method: 'email' });
      bump();
      await refreshProfile();
      return { deletionCancelled: !!data.deletionCancelled };
    },
    [bump, refreshProfile],
  );

  const signUp = useCallback(
    async (input: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
    }) => {
      await authApi.register({ ...input, acceptedTerms: true });
      trackEvent('sign_up', { method: 'email' });
      await applyStoredReferralCode();
      bump();
      await refreshProfile();
    },
    [bump, refreshProfile],
  );

  const signInWithApple = useCallback(async () => {
    try {
      const apple = await signInWithAppleWeb();
      const data = await authApi.loginWithApple(apple);
      trackEvent(data.isNewUser ? 'sign_up' : 'login', { method: 'apple' });
      if (data.isNewUser) await applyStoredReferralCode();
      bump();
      await refreshProfile();
      return { deletionCancelled: !!data.deletionCancelled, isNewUser: !!data.isNewUser };
    } catch (err) {
      if (isAppleSignInCancellation(err)) return;
      throw err;
    }
  }, [bump, refreshProfile]);

  const signInWithGoogle = useCallback(async () => {
    try {
      const google = await signInWithGoogleWeb();
      const data = await authApi.loginWithGoogle({
        idToken: google.idToken,
        firstName: google.firstName,
        lastName: google.lastName,
      });
      trackEvent(data.isNewUser ? 'sign_up' : 'login', { method: 'google' });
      if (data.isNewUser) await applyStoredReferralCode();
      bump();
      await refreshProfile();
      return { deletionCancelled: !!data.deletionCancelled, isNewUser: !!data.isNewUser };
    } catch (err) {
      if (isGoogleSignInCancellation(err)) return;
      throw err;
    }
  }, [bump, refreshProfile]);

  const acceptTerms = useCallback(async () => {
    await authApi.acceptTerms();
    await refreshProfile();
  }, [refreshProfile]);

  const signOut = useCallback(() => {
    authApi.logout();
    bump();
  }, [bump]);

  const value = useMemo(
    () => ({
      isAuthenticated,
      user,
      signIn,
      signUp,
      signInWithApple,
      signInWithGoogle,
      acceptTerms,
      signOut,
      refreshProfile,
      applyMeUser,
    }),
    [
      isAuthenticated,
      user,
      signIn,
      signUp,
      signInWithApple,
      signInWithGoogle,
      acceptTerms,
      signOut,
      refreshProfile,
      applyMeUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
