import { apiFetch, apiUrl } from './http';

export type NotificationSettings = {
  textNotif: boolean;
  emailNotif: boolean;
  pushNotif: boolean;
  /** Topic switches. Unset means the API default (on, except news). */
  messages?: boolean;
  hosting?: boolean;
  reminders?: boolean;
  /** Email-only marketing. Off until the person opts in. */
  news?: boolean;
  newsConsentAt?: string | null;
};

/** Full profile from GET /v1/users/me */
export type MeUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  role: string;
  phone?: string | null;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  addressLine?: string | null;
  addressCity?: string | null;
  addressProvince?: string | null;
  addressPostalCode?: string | null;
  addressCountry?: string | null;
  licenseNumber?: string | null;
  licenseVerified?: boolean;
  licenseVerificationStatus?: string | null;
  aboutBio?: string | null;
  avatarUrl?: string | null;
  termsAcceptedAt?: string | null;
  onboardingCompletedAt?: string | null;
  referralCode?: string | null;
  creditsBalance?: number | string;
  notificationSettings?: Partial<NotificationSettings>;
  createdAt?: string | null;
  hasPassword?: boolean;
  passwordChangedAt?: string | null;
  dateOfBirth?: string | null;
  licenseExpiresAt?: string | null;
  /** True when the API can place a voice call for phone verification. */
  voiceAvailable?: boolean;
  googleConnected?: boolean;
  appleConnected?: boolean;
  /** Null = platform default 25%. Used for host earn estimates. */
  hostServiceFeeRate?: number | null;
};

export type PatchMeInput = {
  firstName?: string;
  lastName?: string;
  aboutBio?: string;
  phone?: string;
  addressLine?: string;
  addressCity?: string;
  addressProvince?: string;
  addressPostalCode?: string;
  addressCountry?: string;
  licenseNumber?: string;
};

export async function getMe(): Promise<MeUser> {
  return apiFetch<MeUser>('v1/users/me', { method: 'GET' });
}

/** Crisp identity-verification signature (HMAC). Never includes the secret. */
export async function getCrispSignature(): Promise<{
  email: string | null;
  signature: string | null;
}> {
  return apiFetch('v1/users/me/crisp-signature', { method: 'GET' });
}

export async function patchMe(body: PatchMeInput): Promise<MeUser> {
  return apiFetch<MeUser>('v1/users/me', { method: 'PATCH', json: body });
}

export async function patchPassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean }> {
  return apiFetch('v1/users/me/password', { method: 'PATCH', json: body });
}

/** First password for an Apple- or Google-only account. Needs a fresh provider sign-in. */
export async function setPassword(body: {
  newPassword: string;
  googleIdToken?: string;
  appleIdentityToken?: string;
}): Promise<MeUser> {
  return apiFetch<MeUser>('v1/users/me/password', { method: 'POST', json: body });
}

export async function linkGoogle(idToken: string): Promise<MeUser> {
  return apiFetch<MeUser>('v1/users/me/link/google', {
    method: 'POST',
    json: { idToken },
  });
}

export async function linkApple(identityToken: string): Promise<MeUser> {
  return apiFetch<MeUser>('v1/users/me/link/apple', {
    method: 'POST',
    json: { identityToken },
  });
}

export async function deleteAvatar(): Promise<MeUser> {
  return apiFetch<MeUser>('v1/users/me/avatar', { method: 'DELETE' });
}

export async function uploadAvatar(file: File): Promise<MeUser> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<MeUser>('v1/users/me/avatar', {
    method: 'POST',
    body: form,
  });
}

export async function startEmailVerification(): Promise<{
  ok?: boolean;
  alreadyVerified?: boolean;
  devCode?: string;
}> {
  return apiFetch('v1/auth/start-email-verification', {
    method: 'POST',
    json: {},
  });
}

export async function startEmailChange(email: string): Promise<{
  ok?: boolean;
  emailSent?: boolean;
  pendingEmail?: string;
}> {
  return apiFetch('v1/auth/change-email', {
    method: 'POST',
    json: { email: email.trim() },
  });
}

export async function finishEmailVerification(
  code: string,
): Promise<{ ok?: boolean; alreadyVerified?: boolean }> {
  return apiFetch('v1/auth/finish-email-verification', {
    method: 'POST',
    json: { code },
  });
}

export async function startPhoneVerification(
  phoneNumber: string,
  channel: 'sms' | 'call' = 'sms',
): Promise<{ ok?: boolean; phone?: string; smsSent?: boolean; devCode?: string }> {
  return apiFetch('v1/auth/start-phone-verification', {
    method: 'POST',
    json: { phoneNumber, channel },
  });
}

export async function finishPhoneVerification(
  code: string,
): Promise<{ ok?: boolean }> {
  return apiFetch('v1/auth/finish-phone-verification', {
    method: 'POST',
    json: { code },
  });
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  return apiFetch<NotificationSettings>('v1/users/me/notification-settings', {
    method: 'GET',
  });
}

export async function patchNotificationSettings(
  settings: Partial<NotificationSettings>,
): Promise<NotificationSettings> {
  return apiFetch<NotificationSettings>('v1/users/me/notification-settings', {
    method: 'PATCH',
    json: { settings },
  });
}

export type InAppNotification = {
  id: string;
  type: string;
  title: string;
  body: string;
  bookingId: string | null;
  listingId: string | null;
  routeData: Record<string, unknown> | null;
  readAt: number | null;
  createdAt: number;
};

export async function listInAppNotifications(): Promise<InAppNotification[]> {
  return apiFetch<InAppNotification[]>('v1/users/me/in-app-notifications', {
    method: 'GET',
  });
}

export async function getInAppNotificationUnreadCount(): Promise<{ count: number }> {
  return apiFetch<{ count: number }>('v1/users/me/in-app-notifications/unread-count', {
    method: 'GET',
  });
}

export async function markInAppNotificationRead(id: string): Promise<{ ok: boolean }> {
  return apiFetch(`v1/users/me/in-app-notifications/${encodeURIComponent(id)}/read`, {
    method: 'PATCH',
    json: {},
  });
}

export async function markAllInAppNotificationsRead(): Promise<{ ok: boolean; updated: number }> {
  return apiFetch('v1/users/me/in-app-notifications/read-all', {
    method: 'POST',
    json: {},
  });
}

export type PublicProfileReview = {
  id: string;
  rating: number;
  publicText: string;
  reviewerName: string;
  reviewerUserId?: string | null;
  reviewerRole: 'guest' | 'host';
  vehicleTitle: string;
  submittedAt: number | null;
};

export type PublicProfileListing = {
  id: string;
  title: string;
  city: string;
  photos: unknown[];
  pricePerDay: number;
  hostRating: number | null;
  guestReviewCount: number;
};

export type PublicProfile = {
  id: string;
  firstName: string;
  city: string | null;
  joinedYear: number | null;
  about: string;
  avatarUrl: string | null;
  verified: { email: boolean; phone: boolean; licence: boolean };
  tripCount: number;
  reviewCount: number;
  rating: number | null;
  listings: PublicProfileListing[];
  reviews: PublicProfileReview[];
};

/** Anyone can read this. It never includes contact details or a licence number. */
export async function getPublicProfile(id: string): Promise<PublicProfile> {
  return apiFetch<PublicProfile>(`v1/users/${encodeURIComponent(id)}/public-profile`, {
    method: 'GET',
    auth: false,
  });
}

export type AccountDeletionBlocker = {
  code: 'ACTIVE_TRIPS' | 'OUTSTANDING_BALANCE';
  title: string;
  detail: string;
  count?: number;
  amountCents?: number;
};

export type AccountDeletionEligibility = {
  canDelete: boolean;
  blockers: AccountDeletionBlocker[];
  gracePeriodDays?: number;
  hasPassword?: boolean;
  googleConnected?: boolean;
  appleConnected?: boolean;
};

export async function getDeletionEligibility(): Promise<AccountDeletionEligibility> {
  return apiFetch<AccountDeletionEligibility>('v1/users/me/deletion-eligibility', {
    method: 'GET',
  });
}

export async function deleteMyAccount(input: {
  password?: string;
  googleIdToken?: string;
  appleIdentityToken?: string;
}): Promise<{ ok: boolean; permanentlyDeletesAt?: string }> {
  return apiFetch('v1/users/me', {
    method: 'DELETE',
    json: { confirm: true, ...input },
  });
}

/**
 * Resolve avatar URL for <img src> (handles relative /v1/uploads paths).
 * Returns null when the user has no photo — use UserAvatar for initials fallback.
 * (Previously fell back to /no-avatar.jpg, a stock headshot.)
 */
export function resolveAvatarUrl(url?: string | null): string | null {
  const trimmed = typeof url === 'string' ? url.trim() : '';
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) {
    const origin = import.meta.env.VITE_API_ORIGIN?.replace(/\/$/, '') || '';
    return origin ? `${origin}${trimmed}` : trimmed;
  }
  return apiUrl(trimmed.replace(/^\//, ''));
}
