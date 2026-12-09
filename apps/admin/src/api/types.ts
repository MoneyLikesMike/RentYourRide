export type SortOrder = 'ASC' | 'DESC';

export type UserSortField = 'createdAt' | 'fullName' | 'email';

export interface MemberListQuery {
  order: SortOrder;
  page: number;
  take: number;
  query?: string;
  field: UserSortField;
  emailTypo?: boolean;
  host?: boolean;
  guest?: boolean;
  verified?: boolean;
  blocked?: boolean;
  deletion?: boolean;
  test?: boolean;
  signupFrom?: string;
  signupTo?: string;
}

export interface PageMeta {
  page: number;
  take: number;
  itemCount: number;
  pageCount: number;
}

export interface EmailDomainTypoFlag {
  domain: string;
  suggestion: string;
  suggestedEmail: string;
}

export interface DashboardMember {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  phoneNumber?: string;
  emailDomainTypo?: EmailDomainTypoFlag | null;
  signUpDate: string;
  isActive: boolean;
  loginsCount: number;
  tripsCount?: number;
  ridesCount?: number;
  licenceStatus?: string;
  deletionRequested?: boolean;
  isBlocked?: boolean;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface LoginPayload {
  user: Record<string, unknown>;
  token: {
    accessToken: string;
    refreshToken: string;
  };
}

export interface RefreshPayload {
  accessToken: string;
  refreshToken: string;
}

export interface CompareMetric {
  value: number;
  previous: number | null;
  delta: number | null;
  deltaPct: number | null;
}

export interface AdminOverviewResponse {
  range: { from: string; to: string; timeZone: string };
  kpis: {
    bookingsMade: CompareMetric;
    tripsOnRoadNow: CompareMetric;
    tripsCompleted: CompareMetric;
    grossBookingValueCents: CompareMetric;
    ryrRevenueCents: CompareMetric;
    hostPayoutsSentCents: CompareMetric;
    hostPayoutsWaiting: CompareMetric;
    newMembers: CompareMetric;
    newListingsPublished: CompareMetric;
    licencesVerified: CompareMetric;
  };
  needsAttention: {
    requestsExpiringWithin2h: number;
    returnsOverdue: number;
    returnedAwaitingInspection24h: number;
    declinedAfterTripOrExtensionCharges: number;
    breakdownHoldsOpen: number;
    hostPayoutsFailedOrFlagged: number;
    stripeRequirementsPastDue: number;
    newSupportCases: number;
    tripReportsUnhandled: number;
    licencesStuckOver48h: number;
  };
  chart: Array<{ date: string; bookings: number; revenueCents: number }>;
  latestActivity: Array<Record<string, unknown>>;
}

export type AdminBookingStatusTab =
  | 'requests'
  | 'upcoming'
  | 'on_road'
  | 'returning'
  | 'completed'
  | 'cancelled'
  | 'declined'
  | 'no_show'
  | 'all';

export interface BookingListQuery {
  page: number;
  take: number;
  status?: AdminBookingStatusTab;
  q?: string;
  from?: string;
  to?: string;
  city?: string;
  hostId?: string;
  guestId?: string;
  hasReport?: boolean;
  payout?: string;
  sort?: string;
}

export interface AdminBookingListRow {
  id: string;
  tripNumber: string;
  listingId: string;
  listingTitle: string;
  listingCoverUrl: string;
  hostId: string;
  hostFullName: string;
  guestId: string;
  guestFullName: string;
  city: string;
  start: string;
  end: string;
  tripDays: number;
  guestTotalCents: number;
  status: string;
  payoutStatus: string;
}

export interface AdminBookingFull {
  summary: {
    id: string;
    tripNumber: string;
    status: string;
    listingTitle: string;
    listingCoverUrl: string;
    host: { id: string; fullName: string };
    guest: { id: string; fullName: string };
    stripePaymentIntentId: string | null;
    conversationId: string | null;
  };
  pricing: Record<string, unknown> & {
    guestTotalCents: number;
    hostEarningsDollars: number;
    tripDays: number;
  };
  paymentMethod: { brand?: string; last4?: string; label?: string } | null;
  chargeAttempts: Array<{
    id: string;
    chargeKey: string;
    chargeLabel?: string;
    status: string;
    amountCents: number;
    attemptCount: number;
    paymentIntentId: string | null;
    createdAt: string;
    updatedAt: string;
    canRefund?: boolean;
  }>;
  extensions: Array<Record<string, unknown>>;
  creditsUsed: Array<{
    id: string;
    amount: number;
    reason: string;
    createdAt: string;
  }>;
  breakdown: {
    hold: unknown;
    holdOpen: boolean;
    refund: unknown;
  };
  cancellation: Record<string, unknown> | null;
  hostPayout: Record<string, unknown>;
  timeline: Array<{ key: string; at: string | null; label: string }>;
  checkInAndReturn: {
    hostCheckIn: LifecycleRegistration | null;
    guestCheckIn: LifecycleRegistration | null;
    hostReturn: LifecycleRegistration | null;
    guestReturn: LifecycleRegistration | null;
    readings: Record<string, unknown>;
  };
  reports: Array<Record<string, unknown>>;
  agreement: Record<string, unknown>;
  conversation?: {
    id: string;
    messages: Array<{
      id: string;
      text: string | null;
      type?: string;
      createdAt: string;
      senderUserId?: string;
      senderFullName: string;
    }>;
  } | null;
  notifyAttempts: unknown[];
}

export interface LifecycleRegistration {
  id: number;
  role: string;
  takenBy?: string;
  damageNotes: string;
  conditionPhotos: Array<{
    photo: string;
    createdAt: string | null;
    takenBy?: string;
    step?: string;
  }>;
}

export interface AdminMemberProfile {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  licenceVerificationStatus: string;
  isBanned: boolean;
  createdAt: string;
  creditsBalance?: number;
  avatar?: { uri?: string } | null;
  isTextNotificationsTurnOn: boolean;
  isEmailNotificationsTurnOn: boolean;
  isPushNotificationsTurnOn: boolean;
  driverLicenseDateOfBirth: string;
  gender: string;
  address: {
    address: string;
    city: string;
    country: string;
    province: string;
    postalCode: string;
  } | null;
  referralLink: string;
  matiDashboardUrl: string;
  receivedNotes: AdminNote[];
}

export interface AdminNote {
  id: number;
  text: string;
  createdAt: string;
}

export interface MemberDevice {
  id: string;
  platform: string;
  appBuild: string | null;
  lastSeen: string;
}

export interface MemberCreditsResponse {
  balance: number;
  rows: Array<{
    id: string;
    amount: number;
    reason: string;
    bookingId: string | null;
    createdAt: string;
  }>;
}

export interface AdminMemberDetail extends AdminMemberProfile {
  isTestAccount?: boolean;
  creditsBalance: number;
  credits: MemberCreditsResponse;
  devices: MemberDevice[];
}

export interface AdminUserBookingRow {
  id: string;
  tripNumber?: string;
  status: string;
  vehicleInfo?: string;
  requestStart?: string;
  requestEnd?: string;
  role?: 'guest' | 'host' | string;
  guestTotalCents?: number;
}

export interface AdminUserListingRow {
  listingUrl?: string;
  id: string;
  title?: string;
  vehicleInfo?: string;
  status?: string;
  statusLabel?: string;
  city?: string;
  coverUrl?: string;
  isVerified?: boolean;
}

export interface AdminAuditRow {
  id: string;
  adminUserId: string;
  action: string;
  targetType: string;
  targetId: string | null;
  beforeJson: Record<string, unknown> | null;
  afterJson: Record<string, unknown> | null;
  createdAt: string;
}