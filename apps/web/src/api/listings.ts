import { apiFetch } from './http';
import { resolveAvatarUrl } from './users';

export type ListingPhoto = {
  uri?: string;
  url?: string;
  type?: 'image' | 'video' | string;
  thumbnailUri?: string;
  cover?: boolean;
};

export type ListingMediaItem = {
  url: string;
  type: 'image' | 'video';
  thumbnailUrl?: string | null;
};

export type ListingSummary = {
  id: string;
  city: string;
  title: string;
  description?: string;
  vehicleType?: string;
  photos?: Array<ListingPhoto | string>;
  pricePerDay: number;
  pickupAddress?: string;
  timeZone?: string;
  hostName?: string;
  hostTrips?: number;
  hostRating?: number;
  /** Listing-scoped completed trips when search/detail returns them. */
  listingTrips?: number;
  hostTrustRating?: number;
  instantBooking?: boolean;
  latitude?: number;
  longitude?: number;
  carFeatures?: string[];
  vehicleData?: Record<string, unknown>;
  guestReviews?: GuestListingReview[];
  weeklyDiscount?: string;
  monthlyDiscount?: string;
};

export type ListingExtras = {
  fuel?: { enabled?: boolean; price?: number | string };
  cleaning?: { enabled?: boolean; price?: number | string };
  unlimitedKm?: { enabled?: boolean; price?: number | string };
  advanceNotice?: string;
  shortestTrip?: string;
  longestTrip?: string;
  kmOverageFee?: number;
  [key: string]: unknown;
};

export type GuestListingReview = {
  bookingId: string;
  rating: number;
  publicText: string;
  guestName: string;
  guestUserId?: string | null;
  guestPhotoUri?: string | null;
  submittedAt?: number;
};

export type ListingDetail = ListingSummary & {
  description: string;
  weeklyDiscount: string;
  monthlyDiscount: string;
  deliveryPrice: number;
  dailyKm: string;
  instantBooking: boolean;
  pickupAddress: string;
  active: boolean;
  published: boolean;
  vin?: string;
  licensePlate?: string;
  licenseProvince?: string;
  carFeatures: string[];
  extras: ListingExtras;
  availability?: Array<{ start: string; end: string }>;
  hostName: string;
  /** Host-wide completed trips (Hosted by card). */
  hostTrips: number;
  /** Listing-scoped average when guestReviews are for this ride. */
  hostRating: number;
  /** Host-wide average for the Hosted by card when provided. */
  hostTrustRating?: number;
  guestReviews: GuestListingReview[];
  hostPhotoUri?: string;
  hostUserId?: string;
  /** Calendar year the host account was created */
  hostJoinedYear?: number;
  /** Host about / bio text shown under “Hosted by” */
  hostBio?: string;
  vehicleData?: {
    make?: string;
    model?: string;
    year?: string | number;
    color?: string;
    transmission?: string;
    fuelType?: string;
    [key: string]: unknown;
  };
  blockedRanges?: Array<{ start: string; end: string }>;
  checkInInstructions?: string | null;
  checkOutInstructions?: string | null;
  /** Host rules for pickup and return (see utils/guestPickupTimes). */
  hours?: Record<string, unknown> | null;
  noticeMinutes?: number | null;
  turnoverMinutes?: number | null;
  minTripDays?: number | null;
  maxTripDays?: number | null;
  deliveryRadiusKm?: number | null;
  deliveryEnabled?: boolean | null;
  /** Mobile-shaped blocked ranges (ms) from Nest toPublicDetailDto. */
  calendarData?: {
    blockedRanges?: Array<{ start: number; end: number }>;
  } | null;
  /** Wizard progress 0–8; null/undefined once published. */
  draftStep?: number | null;
  /** Host preview only — completed trips on this ride (gates title “New”). */
  listingTrips?: number;
  snoozedUntil?: string | null;
  smartPricing?: boolean | { enabled?: boolean; belowPct?: number; minDaily?: number; maxDaily?: number };
  dailyPrices?: Record<string, number>;
  /** Host list only — from listing_views over the last 7 days. */
  viewsThisWeek?: number;
};

export async function searchListings(params: {
  city?: string;
  q?: string;
  latitude?: number | null;
  longitude?: number | null;
  radiusKm?: number;
  /** Trip window (epoch ms). Rides booked or blocked in it are dropped by the API. */
  start?: number | null;
  end?: number | null;
  signal?: AbortSignal;
}): Promise<ListingSummary[]> {
  const qs = new URLSearchParams();
  if (params.city?.trim()) qs.set('city', params.city.trim());
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (typeof params.latitude === 'number' && Number.isFinite(params.latitude)) {
    qs.set('latitude', String(params.latitude));
  }
  if (typeof params.longitude === 'number' && Number.isFinite(params.longitude)) {
    qs.set('longitude', String(params.longitude));
  }
  if (typeof params.radiusKm === 'number' && Number.isFinite(params.radiusKm)) {
    qs.set('radiusKm', String(params.radiusKm));
  }
  if (
    typeof params.start === 'number' &&
    typeof params.end === 'number' &&
    Number.isFinite(params.start) &&
    Number.isFinite(params.end) &&
    params.end > params.start
  ) {
    qs.set('start', String(Math.round(params.start)));
    qs.set('end', String(Math.round(params.end)));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  // auth true so a logged-in guest's own trip skips the turnover buffer in search
  return apiFetch<ListingSummary[]>(`v1/listings/search${suffix}`, {
    method: 'GET',
    auth: true,
    signal: params.signal,
  });
}

export async function getListing(id: string): Promise<ListingDetail> {
  return apiFetch<ListingDetail>(`v1/listings/${encodeURIComponent(id)}`, {
    method: 'GET',
    auth: false,
  });
}

/** Card/cover image: cover still first (same as guest listing), never a video URL. */
export function listingPhotoUrl(
  listing: Pick<ListingSummary, 'photos'> & {
    coverPhotoUri?: string | null;
    photoUri?: string | null;
  },
): string | null {
  const items = listingMediaItems(listing);
  const cover = (listing.photos ?? []).find(
    (p) => typeof p === 'object' && p && (p as ListingPhoto).cover === true,
  );
  const coverUrl =
    cover && typeof cover === 'object'
      ? cover.uri || cover.url || cover.thumbnailUri || null
      : null;
  const image = items.find((m) => m.type === 'image');
  const raw =
    (coverUrl && !isListingVideo(cover) ? coverUrl : null) ||
    image?.url ||
    items.find((m) => m.thumbnailUrl)?.thumbnailUrl ||
    (typeof listing.coverPhotoUri === 'string' ? listing.coverPhotoUri : null) ||
    (typeof listing.photoUri === 'string' ? listing.photoUri : null) ||
    null;
  if (!raw) return null;
  // Same media URL helper as listing detail — relative uploads need the API origin.
  return resolveAvatarUrl(raw) || raw;
}

export function isListingVideo(photo: ListingPhoto | string | null | undefined): boolean {
  if (!photo) return false;
  if (typeof photo === 'object' && photo.type === 'video') return true;
  const uri =
    typeof photo === 'string' ? photo : photo.uri || photo.url || '';
  if (!uri) return false;
  return /\.(mp4|mov|m4v|webm)(\?|$)/i.test(uri) || uri.includes('/video');
}

export function listingMediaItems(
  listing: Pick<ListingSummary, 'photos'>,
): ListingMediaItem[] {
  return (listing.photos ?? [])
    .map((p): ListingMediaItem | null => {
      // Host DTOs sometimes still have bare string URIs; public listings normalize them.
      const url =
        typeof p === 'string'
          ? p
          : p?.uri || p?.url || '';
      if (!url) return null;
      return {
        url,
        type: isListingVideo(p) ? ('video' as const) : ('image' as const),
        thumbnailUrl:
          typeof p === 'object' && p ? p.thumbnailUri || null : null,
      };
    })
    .filter((x): x is ListingMediaItem => x != null);
}

export function listingPhotoUrls(listing: Pick<ListingSummary, 'photos'>): string[] {
  return listingMediaItems(listing).map((m) => m.url);
}

export const CAR_FEATURE_LABELS: Record<string, string> = {
  navigation: 'Navigation',
  remoteStart: 'Remote start',
  backUpCamera: 'Back up camera',
  audioInput: 'Audio input',
  usb: 'USB',
  bluetooth: 'Bluetooth',
  petFriendly: 'Pet friendly',
  convertible: 'Convertible',
  sunroof: 'Sunroof',
  heatedSeats: 'Heated seats',
  snowTires: 'Snow tires',
  allWheelDrive: 'All-wheel drive',
};

export const CAR_FEATURE_ICONS: Record<string, string> = {
  navigation: '/fyc/features/feature1.png',
  remoteStart: '/fyc/features/feature2.png',
  backUpCamera: '/fyc/features/feature3.png',
  audioInput: '/fyc/features/feature4.png',
  usb: '/fyc/features/feature5.png',
  bluetooth: '/fyc/features/feature6.png',
  petFriendly: '/fyc/features/feature7.png',
  convertible: '/fyc/features/feature8.png',
  sunroof: '/fyc/features/feature9.png',
  heatedSeats: '/fyc/features/feature10.png',
  snowTires: '/fyc/features/feature11.png',
  allWheelDrive: '/fyc/features/feature12.png',
};
