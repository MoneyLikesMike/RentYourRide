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
    hostPayoutsOverdueOrHeld: number;
    stripeRequirementsPastDue: number;
    newSupportCases: number;
    tripReportsUnhandled: number;
    licencesStuckOver48h: number;
    crispChatsWaiting: number;
    crispOldestWaitingMs: number | null;
    crispOldestWaitingLabel: string | null;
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
  /** returns_overdue | awaiting_inspection */
  attention?: string;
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
    mergedInto?: {
      bookingId: string;
      tripNumber: string;
      extensionId: string | null;
      mergedAt: string | null;
      by: string;
      note: string;
    } | null;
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
  helpRequests?: AdminBookingHelpRequest[];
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
  licenceDocumentType?: string | null;
  licenceExpiresAt?: string | null;
  licenceDeclineReason?: string | null;
  licenceVerificationUpdatedAt?: string | null;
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
  /** Null = platform default 25%. Fraction of daily-rate total RYR keeps. */
  hostServiceFeeRate?: number | null;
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
  adminName?: string;
  action: string;
  actionLabel?: string;
  targetType: string;
  targetId: string | null;
  beforeJson: Record<string, unknown> | null;
  afterJson: Record<string, unknown> | null;
  createdAt: string;
}

export type ListingAdminStatus = 'draft' | 'listed' | 'snoozed' | 'unpublished';

export interface ListingListQuery {
  page: number;
  take: number;
  order?: SortOrder;
  query?: string;
  status?: ListingAdminStatus;
  city?: string;
  type?: string;
  instantBook?: boolean;
  smartPricing?: boolean;
  hostId?: string;
}

export interface AdminListingRow {
  id: string;
  hostId: string;
  hostName: string;
  name: string;
  vehicleInfo: string;
  city: string;
  coverUrl: string;
  priceLabel: string;
  status: ListingAdminStatus | string;
  statusLabel: string;
  trips: number;
  rating: number | null;
  viewsThisWeek: number;
  createdAt: string;
  listingUrl: string;
  isActivated: boolean;
  instantBook?: boolean;
  smartPricing?: boolean;
  vehicleType?: string;
}

export interface AdminRideTrip {
  id: string;
  tripNumber: string;
  status: string;
  guest: string;
  guestId: string;
  start: string | number | null;
  end: string | number | null;
}

export interface AdminRideSettings {
  pricePerDay: number;
  weeklyDiscount: string;
  monthlyDiscount: string;
  dailyKm: string;
  extras: Record<string, unknown> | null;
  hours: {
    mode: '24h' | 'same' | 'byDay' | string;
    pickup?: { from: string; until: string };
    return?: { from: string; until: string };
    byDay?: Record<string, { from: string; until: string } | null>;
  } | null;
  noticeMinutes: number | null;
  turnoverMinutes: number | null;
  minTripDays: number | null;
  maxTripDays: number | null;
  instantBooking: boolean;
  smartPricing: {
    enabled: boolean;
    belowPct?: number;
    minDaily: number | null;
    maxDaily: number | null;
  } | null;
  deliveryEnabled: boolean | null;
  deliveryPrice: number;
  deliveryRadiusKm: number | null;
}

export interface AdminRideDetail {
  id: string;
  make: string;
  model: string;
  year?: number;
  color?: string;
  description: string;
  vehicleType?: string;
  transmissionType?: string;
  fuelType?: string;
  odometer?: string;
  isActivated: boolean;
  isVerified?: boolean;
  dailyPrice: number;
  weeklyDiscount?: string;
  monthlyDiscount?: string;
  shortestPossibleTrip?: number;
  longestPossibleTrip?: number;
  kilometersLimit?: number;
  notionPeriodHours?: number;
  address?: { city?: string; address?: string };
  images: Array<{ id: number; imageUrl: string }>;
  coverImage?: { id: number; imageUrl: string } | null;
  carFeatures: Array<{ name: string }>;
  extras: Array<{ id: number; name: string; price: number }>;
  host: { id: string; fullName: string; email?: string } | null;
  name?: string;
  title?: string;
  calendar?: Array<{
    start?: string | number;
    end?: string | number;
    kind?: 'booked' | 'blocked' | string;
    tripNumber?: string;
    bookingId?: string;
    status?: string;
  }>;
  availability?: Array<{ start?: string | number; end?: string | number }>;
  adminStatus: { status: ListingAdminStatus | string; label: string };
  listingUrl: string;
  settings: AdminRideSettings;
  recentTrips?: AdminRideTrip[];
  tripsCount?: number;
}

export type PayoutAccountFilter = 'needs_info' | 'disabled' | 'not_custom' | 'past_due';

export type AdminPayoutStatus =
  | 'scheduled'
  | 'overdue'
  | 'held'
  | 'overdue_or_held'
  | 'no_account'
  | 'sent'
  | 'in_bank'
  | 'failed'
  | 'flagged'
  | 'amount_mismatch'
  | 'failed_or_flagged';

export interface AdminPayoutAccount {
  userId: string;
  hostName: string;
  accountId: string;
  accountType: string | null;
  isCustom: boolean | null;
  payoutsEnabled: boolean;
  currentlyDue: string[];
  pastDue: string[];
  disabledReason: string | null;
  bankName: string | null;
  bankLast4: string | null;
  /** Stripe Connect available+pending balance */
  stripeBalanceCents?: number;
  /** RYR trip/extension payouts still scheduled for this host */
  notSentYetCents?: number;
  /** @deprecated prefer stripeBalanceCents */
  balanceWaitingCents: number;
  lastPayout: {
    amountCents: number;
    status: string | null;
    createdAt: string;
    arrivalAt?: string | null;
    failureMessage?: string | null;
  } | null;
  stripeUnavailable: boolean;
}

export interface AdminPayoutRow {
  id: string;
  kind?: 'trip' | 'charges' | 'extension' | 'late_cancel';
  partKind?: string;
  partLabel?: string | null;
  partNumber?: number | null;
  bookingId: string;
  tripId?: string;
  extensionId?: string | null;
  status: AdminPayoutStatus | string;
  statusLabel?: string;
  amountCents: number;
  /** Present on amount_mismatch — Stripe transfer amount vs row amountCents. */
  transferAmountCents?: number | null;
  hostId: string;
  hostName: string;
  tripNumber: string;
  scheduledAt: string | null;
  sentAt: string | null;
  transferId: string | null;
  reason: string | null;
  failureReason?: string | null;
  failureAt?: string | null;
  nextRetry?: string | null;
  nextRetryAt?: string | null;
  amountReturned?: number | null;
  amountReturnedCents?: number | null;
}

export interface UnmatchedAdminTransfer {
  id: string;
  amountCents: number;
  createdAt: string;
  bookingId: string | null;
  extensionId: string | null;
  tripNumber?: string | null;
  bookingFound?: boolean;
  kind: string | null;
  part: string | null;
  partKind: string;
  description: string | null;
  destination: string | null;
}

export interface PayoutListQuery {
  page: number;
  take: number;
  status?: AdminPayoutStatus | '';
}

export interface PaginatedPayouts extends Paginated<AdminPayoutRow> {
  unmatchedTransfers?: UnmatchedAdminTransfer[];
}

export interface AdminStripeEvent {
  id: string;
  type: string;
  label?: string;
  accountId: string | null;
  userId: string | null;
  hostName: string | null;
  amountCents: number | null;
  status: string | null;
  createdAt: string;
}

export type LicenceGroup =
  | 'needs_action'
  | 'in_review'
  | 'not_finished'
  | 'declined'
  | 'expiring'
  | 'stuck';

export interface LicenceListQuery {
  page: number;
  take: number;
  group: LicenceGroup;
  query?: string;
}

export type AdminSupportCaseStatus = 'new' | 'in_progress' | 'handled';

export interface AdminSupportCaseRow {
  id: string;
  caseNumber: string;
  /** Display label e.g. Case #5392 (never RYR-…). */
  caseLabel: string;
  topic: string;
  kind: string | null;
  status: AdminSupportCaseStatus;
  statusLabel: string;
  memberId: string;
  memberName: string;
  bookingId: string | null;
  tripNumber: string | null;
  createdAt: string;
  listingTitle: string | null;
}

export interface AdminSupportCaseDetail extends AdminSupportCaseRow {
  message: string;
  photos: string[];
  adminNote: string | null;
  handledAt: string | null;
  handledByUserId: string | null;
  userEmail: string;
  replyMailto: string;
  crispSessionId: string | null;
  crispInboxUrl: string | null;
}

export interface AdminCrispConversation {
  sessionId: string;
  state: string;
  subject: string | null;
  nickname: string | null;
  email: string | null;
  segments: string[];
  updatedAt: string | null;
  waitingSince: string | null;
  waitingMs: number | null;
  waitingLabel: string | null;
  inboxUrl: string;
}

export interface AdminCrispConversationsResponse {
  configured: boolean;
  inboxUrl: string;
  state: 'waiting' | 'unresolved';
  items: AdminCrispConversation[];
}

export interface AdminMemberCrisp {
  configured: boolean;
  isTestAccount: boolean;
  bedevSafety: boolean;
  peopleId: string | null;
  email: string | null;
  lastChatAt: string | null;
  lastChatLabel: string | null;
  lastSessionId: string | null;
  totalConversations: number;
  waitingConversations: number;
  inboxUrl: string;
  conversationUrl: string | null;
}

export interface SendCrispMessagePayload {
  template?: string;
  text: string;
}

export interface SendCrispMessageResult {
  ok: boolean;
  sessionId: string;
  inboxUrl: string;
}

export interface SupportCaseListQuery {
  page: number;
  take: number;
  status?: AdminSupportCaseStatus | '';
  topic?: string;
}

export interface PaginatedSupportCases extends Paginated<AdminSupportCaseRow> {
  topics: string[];
}

export interface AdminTripReportRow {
  id: string;
  bookingId: string;
  tripNumber: string;
  reporterRole: string | null;
  reporterId: string | null;
  reporterName: string | null;
  issues: string[];
  note: string;
  photos: string[];
  createdAt: string | null;
  handledAt: string | null;
  handledBy: string | null;
}

export interface TripReportListQuery {
  page: number;
  take: number;
  handled?: 'open' | 'handled' | '';
}

export interface AdminBookingHelpRequest {
  id: string;
  text: string | null;
  createdAt: string;
  event: string;
}

export interface AdminLicenceRow {
  id: string;
  name: string;
  status: string;
  ageInStatus: string;
  nextBookedTrip: {
    id: string;
    tripNumber: string;
    status: string;
    start: string | number | null;
    end: string | number | null;
  } | null;
  lastDiditUpdate: string | null;
  hasDiditSession?: boolean;
  diditUrl: string | null;
  licenceExpiresAt: string | null;
  licenceDeclineReason: string | null;
}