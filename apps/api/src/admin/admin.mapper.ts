import { BookingEntity } from '../entities/booking.entity';
import { ListingEntity } from '../entities/listing.entity';
import { UserEntity } from '../entities/user.entity';
import { diditConsoleSessionUrl } from '../didit/didit.constants';
import { findEmailDomainTypo } from '../common/email-domain-typos';
import { publicWebUrl } from '../common/public-web-origin';
import { hostEarningsForPricing, hostNetDollarsForPricing } from '../bookings/host-earnings';
import { getTripBillingDays } from '../bookings/trip-billing-days';
import { agreementSections } from '../notifications/booking-context';
import { honestHostRating } from '../common/listing-rating';
import { createdAtFromUploadUrl, photoStepTitle } from './admin-booking-detail';

export function fullName(user: UserEntity | null | undefined): string {
  if (!user) return '';
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;
}

function emailTypoFlag(email: string | null | undefined) {
  const hit = findEmailDomainTypo(email || '');
  if (!hit) return null;
  return {
    domain: hit.domain,
    suggestion: hit.suggestion,
    suggestedEmail: hit.suggestedEmail,
  };
}

function formatAdminGender(value: string | null | undefined): string {
  const key = (value || '').trim().toUpperCase();
  if (key === 'M' || key === 'MALE') return 'Male';
  if (key === 'F' || key === 'FEMALE') return 'Female';
  if (key === 'X' || key === 'U' || key === 'UNSPECIFIED') return 'Unspecified';
  return (value || '').trim();
}

/** Driver's licence is the only document this product checks. No document number. */
function licenceDocumentType(user: UserEntity): string | null {
  const started =
    user.licenseVerified ||
    !!(user.licenseVerificationStatus || '').trim() ||
    !!user.diditSessionId ||
    !!user.licenseExpiresAt;
  return started ? "Driver's licence" : null;
}

function formatAdminDate(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : value;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, '0');
    const day = String(value.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return '';
}

/** Legacy admin Contact Information reads `.address` / `.city` / `.country`. */
function adminContactAddress(user: UserEntity) {
  if (
    !user.addressLine &&
    !user.addressCity &&
    !user.addressCountry &&
    !user.addressProvince &&
    !user.addressPostalCode
  ) {
    return null;
  }
  return {
    address: user.addressLine ?? '',
    city: user.addressCity ?? '',
    country: user.addressCountry ?? '',
    province: user.addressProvince ?? '',
    postalCode: user.addressPostalCode ?? '',
  };
}

/** Human-readable license status for the legacy admin Verifications card. */
export function formatLicenseVerificationStatus(user: UserEntity): string {
  const raw = (user.licenseVerificationStatus || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  // Active / negative statuses win over a prior approval (re-verify in flight).
  switch (raw) {
    case 'declined':
      return 'Declined';
    case 'expired':
    case 'kyc_expired':
      return 'Expired';
    case 'in_progress':
      return 'In progress';
    case 'pending_review':
    case 'in_review':
      return 'In review';
    case 'awaiting_user':
      return 'Awaiting user';
    case 'resubmitted':
      return 'Resubmit required';
    default:
      break;
  }
  if (user.licenseVerified) return 'Verified';
  switch (raw) {
    case 'approved':
    case 'verified':
      return 'Verified';
    case 'not_started':
    case '':
      return 'Not verified';
    default:
      return user.licenseVerificationStatus || 'Not verified';
  }
}

export function toDashboardMember(
  user: UserEntity,
  counts?: { tripsCount?: number; ridesCount?: number },
) {
  return {
    id: user.id,
    fullName: fullName(user),
    email: user.email,
    phone: user.phone ?? '',
    phoneNumber: user.phone ?? '',
    emailDomainTypo: emailTypoFlag(user.email),
    signUpDate: user.createdAt,
    isActive: user.isActive !== false,
    loginsCount: 0,
    tripsCount: counts?.tripsCount ?? 0,
    ridesCount: counts?.ridesCount ?? 0,
    licenceStatus: formatLicenseVerificationStatus(user),
    deletionRequested: !!user.deletionRequestedAt,
    isBlocked: user.isActive === false,
  };
}

export function toAdminProfile(user: UserEntity) {
  const settings = user.notificationSettings ?? {};
  const stripeCustomerPath = 'https://dashboard.stripe.com/customers/';
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: fullName(user),
    email: user.email,
    emailDomainTypo: emailTypoFlag(user.email),
    about: user.aboutBio ?? '',
    phoneNumber: user.phone ?? '',
    isPhoneVerified: !!user.phoneVerified,
    isEmailVerified: !!user.emailVerified,
    licenceVerificationStatus: formatLicenseVerificationStatus(user),
    licenceDocumentType: licenceDocumentType(user),
    licenceExpiresAt: user.licenseExpiresAt ?? null,
    licenceDeclineReason: user.licenseDeclineReason ?? null,
    licenceVerificationUpdatedAt: user.licenseVerificationUpdatedAt ?? null,
    isConnectAccountCreated: !!user.stripeConnectAccountId,
    stripeCustomerLink: user.stripeCustomerId
      ? `${stripeCustomerPath}${user.stripeCustomerId}`
      : '',
    // Legacy admin field name; now points at Didit Business Console.
    matiDashboardUrl: diditConsoleSessionUrl(user.diditSessionId),
    referralLink: user.referralCode
      ? publicWebUrl(`/r/${user.referralCode}`)
      : '',
    avatar: adminAvatarDto(user.avatarUrl),
    role: user.role,
    isTextNotificationsTurnOn: settings.textNotif !== false,
    isEmailNotificationsTurnOn: settings.emailNotif !== false,
    isPushNotificationsTurnOn: settings.pushNotif !== false,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    hasPassword: !!user.passwordHash,
    isBanned: user.isActive === false,
    driverLicenseDateOfBirth: formatAdminDate(user.dateOfBirth),
    gender: formatAdminGender(user.gender),
    driverLicenseAddress: adminContactAddress(user),
    address: adminContactAddress(user),
    /** Null = platform default 25%. Fraction of daily-rate total RYR keeps (e.g. 0.1 = 10%). */
    hostServiceFeeRate: user.hostServiceFeeRate ?? null,
    receivedNotes: [],
  };
}

function parseBookingDate(value: unknown): Date | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) return value;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d+$/.test(trimmed)) return new Date(Number(trimmed));
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function toAdminBookingRow(booking: BookingEntity) {
  const snap = (booking.listingSnapshot ?? {}) as Record<string, unknown>;
  const pricing = (booking.pricing ?? {}) as Record<string, unknown>;
  const dates = (booking.bookingDates ?? {}) as Record<string, unknown>;
  const title = typeof snap.title === 'string' ? snap.title : 'Vehicle';
  const vehicleType = typeof snap.vehicleType === 'string' ? snap.vehicleType : '';
  const start = parseBookingDate(dates.start) ?? booking.createdAt;
  const end = parseBookingDate(dates.end) ?? start;

  return {
    id: booking.id,
    hostId: booking.hostUserId,
    hostFullName: fullName(booking.host),
    guestId: booking.guestUserId,
    guestFullName: fullName(booking.guest),
    vehicleInfo: vehicleType ? `${title} (${vehicleType})` : title,
    vehicleId: booking.listingId,
    requestTime: booking.createdAt,
    requestStart: start,
    requestEnd: end,
    subtotal: Number(pricing.total ?? pricing.subtotal ?? 0),
    tripFee: Number(pricing.tripFee ?? pricing.serviceFee ?? 0),
    hostEarnings: hostNetDollarsForPricing(pricing),
    serviceFee: hostEarningsForPricing(pricing).serviceFeeCents / 100,
    deliveryFee: Number(pricing.deliveryFee ?? 0),
    prePaidCleaningPrice: 0,
    prePaidFuelPrice: 0,
    unlimitedKilometersPrice: 0,
    declineReason: booking.declineReason ?? null,
  };
}

export function toAdminListingRow(
  listing: ListingEntity,
  extras?: { viewsThisWeek?: number; tripsCount?: number },
) {
  const vd = (listing.vehicleData ?? {}) as Record<string, unknown>;
  const status = listingAdminStatus(listing);
  const name = rideDisplayName({
    title: listing.title,
    vehicleData: vd,
    vehicleType: listing.vehicleType,
  });
  const pricePerDay = Number(listing.pricePerDay);
  const smart = listing.smartPricing;
  const smartMin = smart?.minDaily != null ? Number(smart.minDaily) : null;
  const smartMax = smart?.maxDaily != null ? Number(smart.maxDaily) : null;
  const rating = honestHostRating(listing.guestReviews);
  const trips =
    extras?.tripsCount != null
      ? Number(extras.tripsCount) || 0
      : Number(listing.hostTrips) || 0;

  return {
    id: listing.id,
    userId: listing.hostUserId,
    userFullName: fullName(listing.host),
    hostId: listing.hostUserId,
    hostName: fullName(listing.host),
    name,
    vehicleInfo: name,
    city: listing.city ?? '',
    coverUrl: listingCoverImageUrl(listing),
    pricePerDay: Number.isFinite(pricePerDay) ? pricePerDay : 0,
    priceLabel:
      smart?.enabled &&
      smartMin != null &&
      smartMax != null &&
      Number.isFinite(smartMin) &&
      Number.isFinite(smartMax)
        ? `$${smartMin.toFixed(0)}–$${smartMax.toFixed(0)}`
        : Number.isFinite(pricePerDay)
          ? `$${pricePerDay.toFixed(0)}`
          : '—',
    status: status.status,
    statusLabel: status.label,
    trips,
    rating: rating > 0 ? rating : null,
    viewsThisWeek: extras?.viewsThisWeek ?? 0,
    createdAt: listing.createdAt,
    uploadedTime: listing.createdAt,
    instantBook: !!listing.instantBooking,
    smartPricing: !!smart?.enabled,
    vehicleType: listing.vehicleType ?? '',
    listingUrl: publicWebUrl(`/find-your-car/${listing.id}`),
    isVerified: listing.published,
    isActivated: listing.active,
  };
}

export function toLicenseVerificationRow(user: UserEntity) {
  return {
    id: user.id,
    fullName: fullName(user),
    matiDashboardUrl: diditConsoleSessionUrl(user.diditSessionId),
    uploadDate: user.updatedAt,
  };
}

export function tidyRideName(text: string): string {
  const KEEP_UPPER = new Set([
    'GMC',
    'BMW',
    'BYD',
    'MG',
    'RAM',
    'AMC',
    'FCA',
    'VW',
    'CV',
    'SUV',
    'XL',
    'LT',
    'LX',
    'EX',
    'SE',
    'SL',
    'SV',
    'GT',
  ]);
  const tidyWord = (word: string) => {
    if (!word) return word;
    const bare = word.replace(/[()]/g, '');
    const upperBare = bare.toUpperCase();
    // Keep brand/body acronyms even when previously title-cased ("Suv" → "SUV").
    if (KEEP_UPPER.has(upperBare)) {
      return word.replace(bare, upperBare);
    }
    if (bare !== bare.toUpperCase()) return word;
    if (/\d/.test(bare)) return word;
    if (bare.length <= 2) return word;
    const lower = word.toLowerCase();
    const first = lower.search(/[a-z]/);
    return first < 0
      ? word
      : lower.slice(0, first) + lower.charAt(first).toUpperCase() + lower.slice(first + 1);
  };
  return text
    .trim()
    .split(/\s+/)
    .map((w) => w.split('-').map(tidyWord).join('-'))
    .join(' ');
}

export function rideDisplayName(input: {
  title?: string | null;
  vehicleData?: Record<string, unknown> | null;
  vehicleType?: string | null;
}): string {
  const vd = input.vehicleData ?? {};
  const str = (v: unknown) =>
    typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  const stripParens = (s: string) =>
    s.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const year = str(vd.year);
  const make = str(vd.make);
  const model = str(vd.model);
  const rawBase =
    make && model
      ? tidyRideName([year, make, model].filter(Boolean).join(' '))
      : tidyRideName(input.title || 'Ride');
  // One bracket set only — drop "(Granite)" before appending "(Pickup)".
  const base = stripParens(rawBase);
  const typeRaw = str(input.vehicleType || vd.vehicleType || vd.bodyType || vd.trim);
  if (!typeRaw) {
    // Keep a single parenthetical already on the title when we have no type.
    const existing = rawBase.match(/\(([^)]+)\)\s*$/);
    return existing ? `${base} (${tidyRideName(existing[1]!)})` : base;
  }
  let type = tidyRideName(typeRaw);
  // Prefer a short body class when the raw type is "4dr Pickup" etc.
  const short = type.match(
    /\b(Pickup|SUV|Sedan|Coupe|Hatchback|Van|Wagon|Convertible|Truck|Minivan|RAM|BMW|GMC)\b/i,
  );
  if (short) {
    const word = short[1]!;
    const upper = word.toUpperCase();
    type =
      upper === 'SUV' ||
      upper === 'RAM' ||
      upper === 'BMW' ||
      upper === 'GMC' ||
      upper === 'BYD' ||
      upper.length <= 3
        ? upper
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
  }
  if (!type || base.toLowerCase().includes(type.toLowerCase())) return base;
  return `${base} (${type})`;
}

export function listingAdminStatus(listing: ListingEntity): {
  status: 'draft' | 'listed' | 'snoozed' | 'unpublished';
  label: string;
} {
  const snoozedUntil = listing.snoozedUntil ? new Date(listing.snoozedUntil).getTime() : 0;
  if (listing.published === true && Number.isFinite(snoozedUntil) && snoozedUntil > Date.now()) {
    return { status: 'snoozed', label: 'Snoozed' };
  }
  if (listing.published === true && listing.active !== false) {
    return { status: 'listed', label: 'Listed' };
  }
  if (listing.draftStep != null && listing.published !== true) {
    return { status: 'draft', label: 'Draft' };
  }
  return { status: 'unpublished', label: 'Unpublished' };
}

export function toUserListingRow(listing: ListingEntity) {
  const vd = (listing.vehicleData ?? {}) as Record<string, unknown>;
  const status = listingAdminStatus(listing);
  const vehicleInfo = rideDisplayName({
    title: listing.title,
    vehicleData: vd,
    vehicleType: listing.vehicleType,
  });

  return {
    id: listing.id,
    title: listing.title,
    vehicleInfo,
    city: listing.city ?? '',
    coverUrl: listingCoverImageUrl(listing),
    status: status.status,
    statusLabel: status.label,
    uploadedTime: listing.createdAt,
    listingUrl: publicWebUrl(`/find-your-car/${listing.id}`),
    // Keep legacy field for older admin clients.
    isVerified: status.status === 'listed',
  };
}

export function toUserBookingRow(booking: BookingEntity, viewerUserId?: string) {
  const row = toAdminBookingRow(booking);
  const pricing = (booking.pricing ?? {}) as Record<string, unknown>;
  const snap = (booking.listingSnapshot ?? {}) as Record<string, unknown>;
  const snapVd =
    snap.vehicleData && typeof snap.vehicleData === 'object'
      ? (snap.vehicleData as Record<string, unknown>)
      : null;
  const role =
    viewerUserId && booking.hostUserId === viewerUserId
      ? 'host'
      : viewerUserId && booking.guestUserId === viewerUserId
        ? 'guest'
        : booking.guestUserId
          ? 'guest'
          : 'host';
  return {
    ...row,
    vehicleInfo: rideDisplayName({
      title:
        (typeof snap.title === 'string' && snap.title) ||
        booking.listing?.title ||
        row.vehicleInfo,
      vehicleData: snapVd ?? booking.listing?.vehicleData ?? null,
      vehicleType:
        (typeof snap.vehicleType === 'string' && snap.vehicleType) ||
        booking.listing?.vehicleType ||
        null,
    }),
    status: booking.status,
    tripNumber: tripNumber(booking.id),
    role,
    guestTotalCents: guestTotalCentsFromPricing(pricing),
    // Legacy member profile Trips tab (`UserProfileBookingDTO`).
    requestedDate: row.requestStart,
    submissionDate: booking.createdAt,
  };
}

function parseDiscountNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/(\d+)/);
    return match ? Number(match[1]) : 0;
  }
  return 0;
}

function mapBookingExtras(raw: unknown[] | null | undefined) {
  if (!Array.isArray(raw)) return [];
  let id = 1;
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const name =
        (typeof row.label === 'string' && row.label) ||
        (typeof row.name === 'string' && row.name) ||
        (typeof row.key === 'string' && row.key) ||
        'Extra';
      const amount = row.amount ?? row.price ?? 0;
      return { id: id++, name, price: dollarsToCents(amount) };
    })
    .filter(Boolean) as Array<{ id: number; name: string; price: number }>;
}

export function tripNumber(bookingId: string): string {
  const compact = String(bookingId || '').replace(/-/g, '');
  return compact ? `RYR-${compact.slice(0, 4).toUpperCase()}` : '';
}

function lifecyclePhotoCreatedAt(raw: unknown): Date | null {
  if (raw == null || raw === '') return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof raw === 'string') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function mapLifecyclePhotos(
  raw: unknown,
  opts?: { phase?: 'checkIn' | 'checkOut' },
): Array<{ photo: string; createdAt: Date | null; step?: string; stepIndex?: number }> {
  if (!Array.isArray(raw)) return [];
  const phase = opts?.phase ?? 'checkIn';
  return raw
    .map((item, index) => {
      const step = photoStepTitle(index, phase);
      if (typeof item === 'string' && item.trim()) {
        const photo = resolveImageUrl(item.trim());
        const fromUrl = createdAtFromUploadUrl(item.trim());
        return {
          photo,
          createdAt: fromUrl != null ? new Date(fromUrl) : (null as Date | null),
          step,
          stepIndex: index,
        };
      }
      if (item && typeof item === 'object') {
        const row = item as Record<string, unknown>;
        const photoRaw =
          (typeof row.photo === 'string' && row.photo) ||
          (typeof row.uri === 'string' && row.uri) ||
          (typeof row.url === 'string' && row.url) ||
          '';
        if (!photoRaw.trim()) return null;
        const createdAt =
          lifecyclePhotoCreatedAt(row.createdAt) ??
          lifecyclePhotoCreatedAt(row.at) ??
          (() => {
            const ms = createdAtFromUploadUrl(photoRaw.trim());
            return ms != null ? new Date(ms) : null;
          })();
        const named =
          (typeof row.step === 'string' && row.step) ||
          (typeof row.label === 'string' && row.label) ||
          (typeof row.slot === 'string' && row.slot) ||
          step;
        return {
          photo: resolveImageUrl(photoRaw.trim()),
          createdAt,
          step: tidyRideName(String(named).replace(/_/g, ' ')),
          stepIndex: index,
        };
      }
      return null;
    })
    .filter(Boolean) as Array<{
    photo: string;
    createdAt: Date | null;
    step?: string;
    stepIndex?: number;
  }>;
}

export function mapLifecycleRegistration(
  lifecycle: Record<string, unknown>,
  role: 'host' | 'guest',
  phase: 'checkIn' | 'checkOut',
) {
  const rolePrefix = role === 'host' ? 'host' : 'guest';
  const legacyPhase = phase === 'checkIn' ? 'CheckIn' : 'Checkout';
  const photosKey = `${rolePrefix}${legacyPhase}ConditionPhotos`;
  const notesKey = `${rolePrefix}${legacyPhase}DamageNotes`;
  const fallbackNotesKey =
    role === 'host'
      ? phase === 'checkIn'
        ? 'hostRentalAgreementDamageNotes'
        : 'hostCheckoutDamageNotes'
      : phase === 'checkIn'
        ? 'rentalAgreementDamageNotes'
        : 'guestCheckoutDamageNotes';

  const damageNotes = String(lifecycle[notesKey] ?? lifecycle[fallbackNotesKey] ?? '').trim();

  const personListKey =
    phase === 'checkIn'
      ? role === 'host'
        ? 'hostCheckInPhotos'
        : 'guestCheckInPhotos'
      : role === 'host'
        ? 'hostReturnPhotos'
        : 'guestReturnPhotos';
  // Prefer the person-specific list. Shared pre/post keys mix host+guest and break "who".
  const photos = mapLifecyclePhotos(lifecycle[personListKey] ?? lifecycle[photosKey], {
    phase,
  });

  if (!damageNotes && !photos.length) return null;

  const takenBy = role === 'host' ? 'Host' : 'Guest';
  return {
    id: 1,
    role: role === 'host' ? 'host' : 'guest',
    takenBy,
    damageNotes,
    conditionPhotos: photos.map((p) => ({ ...p, takenBy })),
  };
}

/** Legacy admin rental agreement / check-in (`BookinRegistrationDTO`). */
export function toAdminBookingRegistration(booking: BookingEntity) {
  const pricing = (booking.pricing ?? {}) as Record<string, unknown>;
  const dates = (booking.bookingDates ?? {}) as Record<string, unknown>;
  const lifecycle = (booking.lifecycle ?? {}) as Record<string, unknown>;
  const listing = booking.listing;
  const tripSubtotal = Number(pricing.subtotal ?? 0);
  const tripFee = Number(pricing.tripFee ?? pricing.serviceFee ?? 0);
  const grandTotal = Number(pricing.grandTotal ?? tripSubtotal + tripFee);
  const hostEarnings = hostNetDollarsForPricing(pricing);
  const pricePerDay = Number(pricing.pricePerDay ?? listing?.pricePerDay ?? 0) || 0;
  const deliveryFee = booking.deliveryEnabled
    ? Number(listing?.deliveryPrice ?? pricing.selectedDeliveryFee ?? 0)
    : 0;
  const kmLimit = parseKmLimit(listing?.dailyKm) ?? 0;
  const tripDays =
    Number(pricing.tripDays) || getTripBillingDays(Number(dates.start), Number(dates.end));

  const registration = {
    id: booking.id,
    hostId: booking.hostUserId,
    hostFullName: fullName(booking.host),
    guestId: booking.guestUserId,
    guestFullName: fullName(booking.guest),
    requestedStartDate: parseBookingDate(dates.start) ?? booking.createdAt,
    requestedEndDate: parseBookingDate(dates.end) ?? booking.createdAt,
    tripDays,
    agreementSections: agreementSections(
      pricing,
      tripDays,
      typeof pricing.kmIncludedLabel === 'string' ? pricing.kmIncludedLabel : undefined,
    ),
    introduceYourSelfMessage: booking.introMessage ?? '',
    tripFee: dollarsToCents(tripFee),
    deliveryFee: dollarsToCents(deliveryFee),
    hostEarnings: dollarsToCents(hostEarnings),
    kilometersIncludedPerDay: kmLimit,
    kilomitersPerDay: kmLimit,
    pricePerDay: dollarsToCents(pricePerDay),
    weeklyDiscount: parseDiscountNumber(listing?.weeklyDiscount),
    monthlyDiscount: parseDiscountNumber(listing?.monthlyDiscount),
    subtotal: dollarsToCents(grandTotal),
    extras: mapBookingExtras(booking.extras),
  };

  const hostCheckIn = mapLifecycleRegistration(lifecycle, 'host', 'checkIn');
  const guestCheckIn = mapLifecycleRegistration(lifecycle, 'guest', 'checkIn');
  const hostCheckOut = mapLifecycleRegistration(lifecycle, 'host', 'checkOut');
  const guestCheckOut = mapLifecycleRegistration(lifecycle, 'guest', 'checkOut');

  return {
    ...registration,
    ...(hostCheckIn ? { hostCheckIn } : {}),
    ...(guestCheckIn ? { guestCheckIn } : {}),
    ...(hostCheckOut ? { hostCheckOut } : {}),
    ...(guestCheckOut ? { guestCheckOut } : {}),
  };
}

export type BookingPhase =
  | 'requests'
  | 'active'
  | 'history'
  | 'canceled'
  | 'successfullyFinished';

function parseDays(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/(\d+)/);
    if (match) return Number(match[1]);
  }
  return undefined;
}

function parseKmLimit(dailyKm: string | null | undefined): number | undefined {
  if (!dailyKm) return undefined;
  const match = String(dailyKm).match(/(\d+)/);
  return match ? Number(match[1]) : undefined;
}

function parseNoticeHours(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return undefined;
  const lower = value.toLowerCase();
  if (lower.includes('instant')) return 0;
  const match = value.match(/(\d+)/);
  return match ? Number(match[1]) : undefined;
}

function dollarsToCents(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** Legacy admin UI appends its own `%` to discount fields. */
function stripPercentSuffix(value: unknown): string {
  if (value == null || value === '') return '';
  return String(value).replace(/%/g, '').trim();
}

export function resolveImageUrl(uri: string | undefined): string {
  if (!uri) return '';
  if (/^https?:\/\//i.test(uri)) return uri;
  const base = (process.env.PUBLIC_BASE_URL || 'https://bedev.rentyourride.ca').replace(
    /\/$/,
    '',
  );
  return `${base}${uri.startsWith('/') ? '' : '/'}${uri}`;
}

/** Legacy admin UI reads `avatar.imageUrl` (not `uri`). */
function adminAvatarDto(url: string | null | undefined): { imageUrl: string } | null {
  const imageUrl = resolveImageUrl(url ?? undefined);
  return imageUrl ? { imageUrl } : null;
}

function mapListingImages(photos: ListingEntity['photos']) {
  const list = Array.isArray(photos) ? photos : [];
  return list
    .map((photo, index) => {
      const uri = typeof photo?.uri === 'string' ? photo.uri : '';
      const imageUrl = resolveImageUrl(uri);
      if (!imageUrl) return null;
      return { id: index + 1, imageUrl };
    })
    .filter(Boolean) as Array<{ id: number; imageUrl: string }>;
}

function mapCarFeatures(features: string[] | null | undefined) {
  if (!Array.isArray(features)) return [];
  return features
    .filter((name) => typeof name === 'string' && name.trim())
    .map((name) => ({ name }));
}

function mapExtrasForAdmin(extras: Record<string, unknown> | null | undefined) {
  if (!extras || typeof extras !== 'object') return [];
  const rows: Array<{ id: number; name: string; price: number }> = [];
  let id = 1;
  const push = (name: string, raw: unknown, enabled?: boolean) => {
    if (enabled === false) return;
    const price =
      raw && typeof raw === 'object' && 'price' in (raw as object)
        ? (raw as { price?: unknown }).price
        : raw;
    rows.push({ id: id++, name, price: dollarsToCents(price) });
  };
  push('PrePaidFuel', extras.fuel, (extras.fuel as { enabled?: boolean })?.enabled);
  push('PrePaidCleaning', extras.cleaning, (extras.cleaning as { enabled?: boolean })?.enabled);
  push(
    'UnlimitedKilometers',
    extras.unlimitedKm,
    (extras.unlimitedKm as { enabled?: boolean })?.enabled,
  );
  return rows;
}

function toAdminHostDto(host: UserEntity | null | undefined) {
  if (!host) return null;
  return {
    id: host.id,
    firstName: host.firstName,
    lastName: host.lastName,
    fullName: fullName(host),
    email: host.email,
    about: host.aboutBio ?? '',
    phoneNumber: host.phone ?? '',
    isPhoneVerified: !!host.phoneVerified,
    isEmailVerified: !!host.emailVerified,
    createdAt: host.createdAt,
    updatedAt: host.updatedAt,
    avatar: adminAvatarDto(host.avatarUrl),
    address:
      host.addressLine || host.addressCity || host.addressCountry
        ? {
            country: host.addressCountry ?? '',
            city: host.addressCity ?? '',
            address: host.addressLine ?? '',
          }
        : null,
    driverLicenseAddress: null,
  };
}

/** Legacy admin car detail (`GET /v1/admin/rides/:id`) shape. */
export function toAdminRideDetail(listing: ListingEntity) {
  const vd = (listing.vehicleData ?? {}) as Record<string, unknown>;
  const extras = (listing.extras ?? {}) as Record<string, unknown>;
  const images = mapListingImages(listing.photos);
  const coverImage = images[0] ?? null;

  const name = rideDisplayName({
    title: listing.title,
    vehicleData: vd,
    vehicleType: listing.vehicleType,
  });
  return {
    id: listing.id,
    name,
    title: name,
    make: typeof vd.make === 'string' ? vd.make : '',
    model: typeof vd.model === 'string' ? vd.model : '',
    year: vd.year != null ? Number(vd.year) : undefined,
    trim: typeof vd.trim === 'string' ? vd.trim : '',
    style: typeof vd.style === 'string' ? vd.style : '',
    color: typeof vd.color === 'string' ? vd.color : '',
    VIN: typeof vd.vin === 'string' ? vd.vin : listing.vin ?? '',
    description: listing.description ?? '',
    vehicleType: listing.vehicleType,
    transmissionType:
      typeof vd.transmission === 'string'
        ? vd.transmission
        : typeof vd.transmissionType === 'string'
          ? vd.transmissionType
          : '',
    fuelType: typeof vd.fuelType === 'string' ? vd.fuelType : '',
    odometer:
      typeof vd.odometerReading === 'string'
        ? vd.odometerReading
        : typeof vd.odometer === 'string'
          ? vd.odometer
          : '',
    licensePlateNumber: listing.licensePlate ?? '',
    licensePlateState: listing.licenseProvince ?? '',
    isSalvageTitleExists: vd.salvageTitle === true,
    isDeliveryIncluded: listing.deliveryPrice != null && Number(listing.deliveryPrice) > 0,
    isActivated: listing.active,
    isVerified: listing.published,
    isDeleted: false,
    dailyPrice: dollarsToCents(listing.pricePerDay),
    deliveryPrice: dollarsToCents(listing.deliveryPrice ?? 0),
    pricePerKilometerOverLimit: dollarsToCents(extras.kmOverageFee ?? 0),
    weeklyDiscount: stripPercentSuffix(listing.weeklyDiscount),
    monthlyDiscount: stripPercentSuffix(listing.monthlyDiscount),
    shortestPossibleTrip: parseDays(extras.shortestTrip),
    longestPossibleTrip: parseDays(extras.longestTrip),
    kilometersLimit: parseKmLimit(listing.dailyKm),
    notionPeriodHours: parseNoticeHours(extras.advanceNotice),
    address: {
      country: listing.city ? 'Canada' : '',
      city: listing.city ?? '',
      address: listing.pickupAddress ?? '',
      latitude: listing.latitude ?? undefined,
      longitude: listing.longitude ?? undefined,
    },
    images,
    coverImage,
    carFeatures: mapCarFeatures(listing.carFeatures),
    extras: mapExtrasForAdmin(extras),
    host: toAdminHostDto(listing.host),
    bookings: [],
    reviews: [],
    availability: listing.availability ?? [],
    calendar: listing.availability ?? [],
    adminStatus: listingAdminStatus(listing),
    listingUrl: publicWebUrl(`/find-your-car/${listing.id}`),
    settings: {
      pricePerDay: Number(listing.pricePerDay),
      weeklyDiscount: listing.weeklyDiscount ?? '',
      monthlyDiscount: listing.monthlyDiscount ?? '',
      dailyKm: listing.dailyKm ?? '',
      extras: listing.extras ?? null,
      hours: listing.hours ?? null,
      noticeMinutes: listing.noticeMinutes ?? null,
      turnoverMinutes: listing.turnoverMinutes ?? null,
      minTripDays: listing.minTripDays ?? null,
      maxTripDays: listing.maxTripDays ?? null,
      instantBooking: !!listing.instantBooking,
      smartPricing: listing.smartPricing ?? null,
      deliveryEnabled: listing.deliveryEnabled,
      deliveryPrice: listing.deliveryPrice != null ? Number(listing.deliveryPrice) : 0,
      deliveryRadiusKm: listing.deliveryRadiusKm ?? null,
    },
  };
}

export function toAdminRideTrip(booking: BookingEntity) {
  const dates = (booking.bookingDates ?? {}) as Record<string, unknown>;
  return {
    id: booking.id,
    tripNumber: tripNumber(booking.id),
    status: booking.status,
    guest: fullName(booking.guest),
    guestId: booking.guestUserId,
    start: parseBookingDate(dates.start),
    end: parseBookingDate(dates.end),
  };
}

export function ageInStatus(from: Date | string | null | undefined, now = Date.now()): {
  ms: number;
  label: string;
} {
  if (!from) return { ms: 0, label: '—' };
  const at = from instanceof Date ? from.getTime() : new Date(from).getTime();
  if (!Number.isFinite(at)) return { ms: 0, label: '—' };
  const ms = Math.max(0, now - at);
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return { ms, label: 'Just now' };
  if (minutes < 60) return { ms, label: minutes === 1 ? '1 minute' : `${minutes} minutes` };
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return { ms, label: hours === 1 ? '1 hour' : `${hours} hours` };
  const days = Math.floor(hours / 24);
  return { ms, label: days === 1 ? '1 day' : `${days} days` };
}

export function toAdminLicenceRow(
  user: UserEntity,
  nextTrip: BookingEntity | null,
  now = Date.now(),
  opts?: { diditDecisionAt?: Date | string | null },
) {
  const hasDiditSession = !!(user.diditSessionId && String(user.diditSessionId).trim());
  const fromOpts = opts?.diditDecisionAt
    ? opts.diditDecisionAt instanceof Date
      ? opts.diditDecisionAt
      : new Date(opts.diditDecisionAt)
    : null;
  const lastDiditUpdate =
    user.licenseVerificationUpdatedAt ??
    (fromOpts && !Number.isNaN(fromOpts.getTime()) ? fromOpts : null) ??
    (hasDiditSession ? user.updatedAt : null);
  const since = lastDiditUpdate ?? user.updatedAt ?? null;
  const age = ageInStatus(since, now);
  const dates = (nextTrip?.bookingDates ?? {}) as Record<string, unknown>;
  return {
    id: user.id,
    name: fullName(user),
    status: formatLicenseVerificationStatus(user),
    ageInStatus: age.label,
    ageInStatusMs: age.ms,
    nextBookedTrip: nextTrip
      ? {
          id: nextTrip.id,
          tripNumber: tripNumber(nextTrip.id),
          status: nextTrip.status,
          start: parseBookingDate(dates.start),
          end: parseBookingDate(dates.end),
        }
      : null,
    lastDiditUpdate: lastDiditUpdate && !Number.isNaN(new Date(lastDiditUpdate).getTime())
      ? lastDiditUpdate
      : null,
    hasDiditSession,
    diditUrl: hasDiditSession ? diditConsoleSessionUrl(user.diditSessionId) : null,
    licenceExpiresAt: user.licenseExpiresAt ?? null,
    licenceDeclineReason: user.licenseDeclineReason ?? null,
  };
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

export function statusesForAdminTab(tab: AdminBookingStatusTab): string[] | null {
  switch (tab) {
    case 'requests':
      return ['pending_host', 'awaiting_verification'];
    case 'upcoming':
      return ['confirmed'];
    case 'on_road':
      return [
        'checkin_pending',
        'active',
        'extended',
        'extension_pending',
        'extension_declined',
      ];
    case 'returning':
      return ['checkout_pending'];
    case 'completed':
      return ['completed'];
    case 'cancelled':
      return ['cancelled'];
    case 'declined':
      return ['declined'];
    case 'no_show':
      return ['no_show'];
    case 'all':
      return null;
    default:
      return null;
  }
}

export function listingCoverImageUrl(listing: ListingEntity | null | undefined): string {
  const photos = Array.isArray(listing?.photos) ? listing!.photos : [];
  const first = photos.find((p) => typeof p?.uri === 'string' && p.uri.trim());
  return first?.uri ? resolveImageUrl(first.uri) : '';
}

export function guestTotalCentsFromPricing(pricing: Record<string, unknown>): number {
  const n = Number(pricing.grandTotal ?? pricing.guestTotal ?? pricing.total ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function hostPayoutStatusLabel(lifecycle: Record<string, unknown> | null | undefined): string {
  const status = String(lifecycle?.hostPayoutStatus ?? '').trim();
  if (!status) return '—';
  if (status === 'paid') return 'Paid';
  if (status === 'pending') return 'Waiting';
  if (status === 'support') return 'Flagged';
  return status;
}

export function toAdminBookingListRow(booking: BookingEntity) {
  const snap = (booking.listingSnapshot ?? {}) as Record<string, unknown>;
  const pricing = (booking.pricing ?? {}) as Record<string, unknown>;
  const dates = (booking.bookingDates ?? {}) as Record<string, unknown>;
  const lifecycle = (booking.lifecycle ?? {}) as Record<string, unknown>;
  const snapVd =
    snap.vehicleData && typeof snap.vehicleData === 'object'
      ? (snap.vehicleData as Record<string, unknown>)
      : null;
  const title = rideDisplayName({
    title:
      (typeof snap.title === 'string' && snap.title) ||
      booking.listing?.title ||
      'Ride',
    vehicleData: snapVd ?? booking.listing?.vehicleData ?? null,
    vehicleType:
      (typeof snap.vehicleType === 'string' && snap.vehicleType) ||
      booking.listing?.vehicleType ||
      null,
  });
  const start = parseBookingDate(dates.start) ?? booking.createdAt;
  const end = parseBookingDate(dates.end) ?? start;
  const tripDays =
    Number(pricing.tripDays) || getTripBillingDays(Number(dates.start), Number(dates.end));

  return {
    id: booking.id,
    tripNumber: tripNumber(booking.id),
    listingId: booking.listingId,
    listingTitle: title,
    listingCoverUrl: listingCoverImageUrl(booking.listing ?? null),
    hostId: booking.hostUserId,
    hostFullName: fullName(booking.host),
    guestId: booking.guestUserId,
    guestFullName: fullName(booking.guest),
    city: booking.listing?.city ?? (typeof snap.city === 'string' ? snap.city : ''),
    start,
    end,
    tripDays,
    guestTotalCents: guestTotalCentsFromPricing(pricing),
    status: booking.status,
    payoutStatus: hostPayoutStatusLabel(lifecycle),
  };
}

export function statusesForPhase(phase: BookingPhase): string[] {
  switch (phase) {
    case 'requests':
      return ['pending_host', 'awaiting_verification'];
    case 'active':
      return [
        'confirmed',
        'checkin_pending',
        'active',
        'extended',
        'extension_pending',
        'extension_declined',
        'checkout_pending',
      ];
    case 'successfullyFinished':
      return ['completed'];
    case 'history':
      return ['declined', 'cancelled'];
    case 'canceled':
      return ['cancelled'];
    default:
      return [];
  }
}
