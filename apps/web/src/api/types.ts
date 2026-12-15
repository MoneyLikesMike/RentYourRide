export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: string;
  emailVerified: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  addressLine?: string | null;
  addressCity?: string | null;
  addressProvince?: string | null;
  addressPostalCode?: string | null;
  addressCountry?: string | null;
  licenseNumber?: string | null;
  licenseVerified?: boolean;
  aboutBio?: string | null;
  avatarUrl?: string | null;
  /** Null until the person agrees to the Terms of Service and Privacy Policy. */
  termsAcceptedAt?: string | null;
  /** Null until phone verification finishes (sign-up isn't complete before that). */
  onboardingCompletedAt?: string | null;
  /** Null = platform default 25%. Used for host earn estimates. */
  hostServiceFeeRate?: number | null;
}

export interface LoginPayload {
  isNewUser?: boolean;
  deletionCancelled?: boolean;
  user: AuthUser;
  token: {
    accessToken: string;
    refreshToken: string;
  };
}

export interface RefreshPayload {
  accessToken: string;
  refreshToken: string;
}
