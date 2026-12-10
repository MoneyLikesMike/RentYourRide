import { apiFetch } from './http';
import type { ListingDetail, ListingExtras } from './listings';
import { isListingVideo } from './listings';
import {
  apiRangesToCalendarData,
  calendarDataToApiRanges,
  type ListRideCalendarData,
} from '../utils/listingAvailability';
import { isVideoFile } from '../utils/listingMedia';

export type HostListingBody = {
  city?: string;
  title?: string;
  description?: string;
  vehicleType?: string;
  photos?: Array<{ uri?: string; url?: string; type?: 'image' | 'video' | string }>;
  pricePerDay?: number;
  weeklyDiscount?: string | null;
  monthlyDiscount?: string | null;
  deliveryPrice?: number | null;
  dailyKm?: string | null;
  instantBooking?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  pickupAddress?: string;
  vin?: string | null;
  carFeatures?: string[];
  extras?: ListingExtras;
  licensePlate?: string | null;
  licenseProvince?: string | null;
  vehicleData?: Record<string, unknown> | null;
  availability?: Array<{ start: string; end: string }>;
  active?: boolean;
  snoozedUntil?: string | null;
  smartPricing?: Record<string, unknown>;
  hours?: Record<string, unknown>;
  noticeMinutes?: number;
  turnoverMinutes?: number;
  minTripDays?: number;
  maxTripDays?: number;
  deliveryEnabled?: boolean;
  deliveryRadiusKm?: number | null;
  draftStep?: number | null;
  applyHostingDefaults?: boolean;
  checkInInstructions?: string | null;
  checkOutInstructions?: string | null;
  instantBookTermsAcceptedAt?: string | null;
};

export type VinDecodeResult = {
  exists: boolean;
  vehicleData: Record<string, unknown> | null;
  message?: string;
};

export async function listHostListings(): Promise<ListingDetail[]> {
  return apiFetch<ListingDetail[]>('v1/host/listings', { method: 'GET' });
}

export async function getHostListing(id: string): Promise<ListingDetail> {
  const rows = await listHostListings();
  const found = rows.find((r) => String(r.id) === String(id));
  if (!found) {
    throw new Error('Listing not found');
  }
  return found;
}

export async function createHostListing(
  body: HostListingBody,
): Promise<ListingDetail> {
  return apiFetch<ListingDetail>('v1/host/listings', {
    method: 'POST',
    json: body,
  });
}

export async function patchHostListing(
  id: string,
  body: HostListingBody,
): Promise<ListingDetail> {
  return apiFetch<ListingDetail>(`v1/host/listings/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    json: body,
  });
}

/** Blocked dates only change here (never through the general PATCH). Returns the saved ranges. */
export async function setHostListingAvailability(
  id: string,
  availability: Array<{ start: string; end: string }>,
): Promise<Array<{ start: string; end: string }>> {
  return apiFetch<Array<{ start: string; end: string }>>(
    `v1/host/listings/${encodeURIComponent(id)}/availability`,
    { method: 'PATCH', json: { availability } },
  );
}

export async function publishHostListing(id: string): Promise<ListingDetail> {
  return apiFetch<ListingDetail>(
    `v1/host/listings/${encodeURIComponent(id)}/publish`,
    { method: 'POST', json: {} },
  );
}

export async function unpublishHostListing(id: string): Promise<ListingDetail> {
  return apiFetch<ListingDetail>(
    `v1/host/listings/${encodeURIComponent(id)}/unpublish`,
    { method: 'POST', json: {} },
  );
}

export async function deleteHostListing(id: string): Promise<void> {
  await apiFetch(`v1/host/listings/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function uploadHostListingPhoto(
  id: string,
  file: File,
  mediaType?: 'image' | 'video',
  meta?: { slot?: string; order?: number; durationSec?: number },
): Promise<{ uri: string; listing: ListingDetail }> {
  const form = new FormData();
  form.append('file', file);
  const type =
    mediaType || (isVideoFile(file) ? 'video' : 'image');
  form.append('mediaType', type);
  if (meta?.slot) form.append('slot', meta.slot);
  if (meta?.order != null) form.append('order', String(meta.order));
  if (meta?.durationSec != null) form.append('durationSec', String(meta.durationSec));
  return apiFetch(`v1/host/listings/${encodeURIComponent(id)}/photos`, {
    method: 'POST',
    body: form,
  });
}

export async function previewHostListing(id: string): Promise<ListingDetail> {
  return apiFetch<ListingDetail>(
    `v1/host/listings/${encodeURIComponent(id)}/preview`,
    { method: 'GET' },
  );
}

export async function hostListingCalendar(
  id: string,
  month: string,
): Promise<unknown> {
  const qs = new URLSearchParams({ month });
  return apiFetch(
    `v1/host/listings/${encodeURIComponent(id)}/calendar?${qs}`,
    { method: 'GET' },
  );
}

export async function hostBlockedDays(
  id: string,
  body: { add?: string[]; remove?: string[] },
): Promise<ListingDetail | { availability?: Array<{ start: string; end: string }> }> {
  return apiFetch(
    `v1/host/listings/${encodeURIComponent(id)}/blocked-days`,
    { method: 'PUT', json: body },
  );
}

/** Snooze / unsnooze via the same PATCH the app uses. */
export async function snoozeHostListing(
  id: string,
  snoozedUntil: string | null,
): Promise<ListingDetail> {
  return patchHostListing(id, snoozedUntil
    ? { snoozedUntil, active: false }
    : { snoozedUntil: null, active: true });
}

/**
 * Sync draft media to a listing: remove dropped items, upload new Files, pin
 * video first. Matches mobile `syncListingPhotos` ordering.
 */
export async function syncHostListingMedia(
  listingId: string,
  draft: Pick<ListRideDraft, 'photos' | 'video'>,
): Promise<Array<{ uri: string; type: 'image' | 'video' }>> {
  const keepers: Array<{ uri: string; type: 'image' | 'video' }> = [];
  if (typeof draft.video === 'string' && draft.video) {
    keepers.push({ uri: draft.video, type: 'video' });
  }
  for (const photo of draft.photos) {
    if (typeof photo === 'string' && photo) {
      keepers.push({ uri: photo, type: 'image' });
    }
  }
  // Drop removed media (including an old video) before uploading a replacement.
  await patchHostListing(listingId, { photos: keepers });

  const final: Array<{ uri: string; type: 'image' | 'video' }> = [];
  if (draft.video) {
    if (typeof draft.video === 'string') {
      final.push({ uri: draft.video, type: 'video' });
    } else {
      const uploaded = await uploadHostListingPhoto(
        listingId,
        draft.video,
        'video',
      );
      final.push({ uri: uploaded.uri, type: 'video' });
    }
  }
  for (const photo of draft.photos) {
    if (!photo) continue;
    if (typeof photo === 'string') {
      final.push({ uri: photo, type: 'image' });
    } else {
      const uploaded = await uploadHostListingPhoto(listingId, photo, 'image');
      final.push({ uri: uploaded.uri, type: 'image' });
    }
  }
  await patchHostListing(listingId, { photos: final });
  return final;
}

export async function decodeVin(vin: string): Promise<VinDecodeResult> {
  const normalized = vin.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  return apiFetch<VinDecodeResult>(
    `v1/listings/vin/${encodeURIComponent(normalized)}/decode`,
    { method: 'GET', auth: false },
  );
}

export type ListRideDraft = {
  pickupAddress: string;
  city: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  vin: string;
  make: string;
  model: string;
  year: string;
  vehicleType: string;
  trim: string;
  color: string;
  transmission: string;
  fuelType: string;
  odometer: string;
  licensePlate: string;
  licenseProvince: string;
  neverHadSalvageTitle: boolean;
  vehicleData: Record<string, unknown> | null;
  advanceNotice: string;
  shortestTrip: string;
  longestTrip: string;
  dailyKm: string;
  pricePerDay: string;
  weeklyDiscount: string;
  monthlyDiscount: string;
  kmOverageFee: number;
  deliveryEnabled: boolean;
  deliveryPrice: string;
  extrasUnlimitedKmOn: boolean;
  extrasFuelOn: boolean;
  extrasCleaningOn: boolean;
  extrasUnlimitedKmPrice: string;
  extrasFuelPrice: string;
  extrasCleaningPrice: string;
  description: string;
  checkInInstructions: string;
  checkOutInstructions: string;
  carFeatures: string[];
  /** Slot-ordered listing photos (images only); null = empty. File = new upload; string = existing URL. */
  photos: Array<File | string | null>;
  /** Optional short clip (max 1). File = new upload; string = existing URL. */
  video: File | string | null;
  /** Host blocked dates + hours (CalendarScreen parity). */
  calendarData: ListRideCalendarData | null;
  /** W5 wizard fields (app Host* screens). */
  smartPricingOn: boolean;
  smartBelowPct: 5 | 10 | 15;
  smartFloor: string;
  smartCeiling: string;
  noticeMinutes: number;
  turnoverMinutes: number;
  hoursMode: 'always' | 'set' | 'by_day';
  hoursOpen: string;
  hoursClose: string;
  instantBooking: boolean;
  deliveryRadiusKm: number;
};

/** Default shown on Price step and listing km copy when extras.kmOverageFee is unset. */
export const DEFAULT_KM_OVERAGE_FEE = 0.25;

export function emptyListRideDraft(): ListRideDraft {
  return {
    pickupAddress: '',
    city: '',
    country: '',
    latitude: null,
    longitude: null,
    vin: '',
    make: '',
    model: '',
    year: '',
    vehicleType: '',
    trim: '',
    color: '',
    transmission: '',
    fuelType: '',
    odometer: '',
    licensePlate: '',
    licenseProvince: '',
    neverHadSalvageTitle: false,
    vehicleData: null,
    advanceNotice: '1 day',
    shortestTrip: '1 day',
    longestTrip: '2 weeks',
    dailyKm: '200 km',
    pricePerDay: '65',
    weeklyDiscount: '10%',
    monthlyDiscount: '20%',
    kmOverageFee: DEFAULT_KM_OVERAGE_FEE,
    deliveryEnabled: false,
    deliveryPrice: '50',
    extrasUnlimitedKmOn: false,
    extrasFuelOn: false,
    extrasCleaningOn: false,
    extrasUnlimitedKmPrice: '150',
    extrasFuelPrice: '80',
    extrasCleaningPrice: '50',
    description: '',
    checkInInstructions: '',
    checkOutInstructions: '',
    carFeatures: [],
    photos: [null, null, null, null, null, null],
    video: null,
    calendarData: null,
    smartPricingOn: true,
    smartBelowPct: 10,
    smartFloor: '',
    smartCeiling: '',
    noticeMinutes: 30,
    turnoverMinutes: 120,
    hoursMode: 'always',
    hoursOpen: '09:00',
    hoursClose: '21:00',
    instantBooking: true,
    deliveryRadiusKm: 10,
  };
}

/**
 * `includeAvailability` is for create only. Edits must not send blocked dates
 * here; they go through setHostListingAvailability when the host changed them.
 */
export function draftToListingBody(
  draft: ListRideDraft,
  { includeAvailability = false }: { includeAvailability?: boolean } = {},
): HostListingBody {
  const extras: ListingExtras = {
    fuel: {
      enabled: draft.extrasFuelOn,
      price: Number(draft.extrasFuelPrice) || 80,
    },
    cleaning: {
      enabled: draft.extrasCleaningOn,
      price: Number(draft.extrasCleaningPrice) || 50,
    },
    unlimitedKm: {
      enabled: draft.extrasUnlimitedKmOn,
      price: Number(draft.extrasUnlimitedKmPrice) || 150,
    },
    advanceNotice: draft.advanceNotice,
    shortestTrip: draft.shortestTrip,
    longestTrip: draft.longestTrip,
    kmOverageFee: draft.kmOverageFee,
    checkInInstructions: draft.checkInInstructions.trim() || undefined,
    checkOutInstructions: draft.checkOutInstructions.trim() || undefined,
  };

  const title =
    [draft.year, draft.make, draft.model].filter(Boolean).join(' ') ||
    'My vehicle';

  const noticeMinutes = Number(draft.noticeMinutes);
  const turnoverMinutes = Number(draft.turnoverMinutes);
  const minTripDays = Number(String(draft.shortestTrip).replace(/\D/g, '')) || 1;
  const maxRaw = String(draft.longestTrip || '');
  const maxTripDays = /month/i.test(maxRaw)
    ? 30
    : /week/i.test(maxRaw)
      ? (Number(maxRaw.replace(/\D/g, '')) || 1) * 7
      : Number(maxRaw.replace(/\D/g, '')) || 14;

  return {
    city: draft.city || 'Winnipeg',
    title,
    description: draft.description.trim(),
    vehicleType: draft.vehicleType || 'Car',
    pricePerDay: Number(draft.pricePerDay) || 40,
    weeklyDiscount: draft.weeklyDiscount || null,
    monthlyDiscount: draft.monthlyDiscount || null,
    deliveryPrice: draft.deliveryEnabled
      ? Number(draft.deliveryPrice) || 0
      : 0,
    deliveryEnabled: draft.deliveryEnabled,
    deliveryRadiusKm: draft.deliveryEnabled ? draft.deliveryRadiusKm : null,
    dailyKm: draft.dailyKm || null,
    instantBooking: draft.instantBooking,
    noticeMinutes: Number.isFinite(noticeMinutes) ? noticeMinutes : 30,
    turnoverMinutes: Number.isFinite(turnoverMinutes) ? turnoverMinutes : 120,
    minTripDays,
    maxTripDays,
    hours:
      draft.hoursMode === 'always'
        ? { mode: '24h' }
        : draft.hoursMode === 'by_day'
          ? {
              mode: 'byDay',
              byDay: {
                mon: { from: draft.hoursOpen, until: draft.hoursClose },
                tue: { from: draft.hoursOpen, until: draft.hoursClose },
                wed: { from: draft.hoursOpen, until: draft.hoursClose },
                thu: { from: draft.hoursOpen, until: draft.hoursClose },
                fri: { from: draft.hoursOpen, until: draft.hoursClose },
                sat: { from: draft.hoursOpen, until: draft.hoursClose },
                sun: { from: draft.hoursOpen, until: draft.hoursClose },
              },
            }
          : {
              mode: 'same',
              pickup: { from: draft.hoursOpen, until: draft.hoursClose },
              return: { from: draft.hoursOpen, until: draft.hoursClose },
            },
    smartPricing: {
      enabled: draft.smartPricingOn,
      belowPct: draft.smartBelowPct || 10,
      minDaily: draft.smartFloor ? Number(draft.smartFloor) : null,
      maxDaily: draft.smartCeiling ? Number(draft.smartCeiling) : null,
    },
    latitude: draft.latitude,
    longitude: draft.longitude,
    pickupAddress:
      draft.pickupAddress ||
      [draft.city, draft.country].filter(Boolean).join(', '),
    vin: draft.vin.trim() || null,
    carFeatures: draft.carFeatures,
    extras,
    checkInInstructions: draft.checkInInstructions.trim() || null,
    checkOutInstructions: draft.checkOutInstructions.trim() || null,
    licensePlate: draft.licensePlate.trim() || null,
    licenseProvince: draft.licenseProvince.trim() || null,
    vehicleData: {
      ...(draft.vehicleData || {}),
      make: draft.make,
      model: draft.model,
      year: draft.year,
      color: draft.color,
      transmission: draft.transmission,
      fuelType: draft.fuelType,
      odometer: draft.odometer,
      trim: draft.trim,
      neverHadSalvageTitle: draft.neverHadSalvageTitle,
      vin: draft.vin.trim(),
    },
    ...(includeAvailability
      ? { availability: calendarDataToApiRanges(draft.calendarData) }
      : {}),
  };
}

function str(v: unknown, fallback = ''): string {
  if (v == null) return fallback;
  return String(v);
}

/** Map an existing host listing into the List Your Ride draft shape. */
export function listingToDraft(listing: ListingDetail): ListRideDraft {
  const vd = listing.vehicleData ?? {};
  const extras = listing.extras ?? {};
  const fuel = extras.fuel ?? {};
  const cleaning = extras.cleaning ?? {};
  const unlimitedKm = extras.unlimitedKm ?? {};
  const pickup = listing.pickupAddress || '';
  const parts = pickup.split(',').map((p) => p.trim()).filter(Boolean);
  const countryGuess =
    parts.length >= 2 ? parts[parts.length - 1] : '';

  const media = listing.photos ?? [];
  const videoEntry = media.find((p) => isListingVideo(p));
  const videoUri = videoEntry
    ? typeof videoEntry === 'string'
      ? videoEntry
      : videoEntry.uri || videoEntry.url || null
    : null;
  const photoUrls = media
    .filter((p) => !isListingVideo(p))
    .map((p) => (typeof p === 'string' ? p : p.uri || p.url || ''))
    .filter(Boolean);
  const photos: Array<File | string | null> = [
    null,
    null,
    null,
    null,
    null,
    null,
  ];
  photoUrls.forEach((url, i) => {
    if (i < photos.length) photos[i] = url;
    else photos.push(url);
  });

  const deliveryPrice = Number(listing.deliveryPrice) || 0;

  return {
    ...emptyListRideDraft(),
    pickupAddress: pickup,
    city: listing.city || '',
    country: countryGuess,
    latitude: listing.latitude ?? null,
    longitude: listing.longitude ?? null,
    vin: str(listing.vin || vd.vin),
    make: str(vd.make),
    model: str(vd.model),
    year: str(vd.year),
    vehicleType: listing.vehicleType || str(vd.vehicleType) || '',
    trim: str(vd.trim),
    color: str(vd.color),
    transmission: str(vd.transmission),
    fuelType: str(vd.fuelType),
    odometer: str(vd.odometer),
    licensePlate: str(listing.licensePlate),
    licenseProvince: str(listing.licenseProvince),
    neverHadSalvageTitle: vd.neverHadSalvageTitle === true,
    vehicleData: { ...vd },
    advanceNotice: listing.instantBooking
      ? 'Instant booking'
      : str(extras.advanceNotice, '1 day'),
    shortestTrip: str(extras.shortestTrip, '1 day'),
    longestTrip: str(extras.longestTrip, '2 weeks'),
    dailyKm: (() => {
      const raw = String(listing.dailyKm || '200 km');
      const match = raw.match(/(\d+)\s*km/i);
      return match ? `${match[1]} km` : raw || '200 km';
    })(),
    pricePerDay: String(Math.round(Number(listing.pricePerDay) || 65)),
    weeklyDiscount: listing.weeklyDiscount || '10%',
    monthlyDiscount: listing.monthlyDiscount || '20%',
    kmOverageFee: (() => {
      const n = Number(extras.kmOverageFee);
      return Number.isFinite(n) && n >= 0 ? n : DEFAULT_KM_OVERAGE_FEE;
    })(),
    deliveryEnabled: deliveryPrice > 0,
    deliveryPrice: String(deliveryPrice || 50),
    extrasUnlimitedKmOn: Boolean(unlimitedKm.enabled),
    extrasFuelOn: Boolean(fuel.enabled),
    extrasCleaningOn: Boolean(cleaning.enabled),
    extrasUnlimitedKmPrice: String(Number(unlimitedKm.price) || 150),
    extrasFuelPrice: String(Number(fuel.price) || 80),
    extrasCleaningPrice: String(Number(cleaning.price) || 50),
    description: listing.description || '',
    checkInInstructions: str(
      listing.checkInInstructions ?? extras.checkInInstructions,
    ),
    checkOutInstructions: str(
      listing.checkOutInstructions ?? extras.checkOutInstructions,
    ),
    carFeatures: Array.isArray(listing.carFeatures)
      ? [...listing.carFeatures]
      : [],
    photos,
    video: videoUri,
    calendarData: apiRangesToCalendarData(listing.availability),
    smartPricingOn:
      listing.smartPricing === true ||
      (listing.smartPricing != null &&
        typeof listing.smartPricing === 'object' &&
        listing.smartPricing.enabled === true),
    smartBelowPct: (() => {
      const pct =
        listing.smartPricing != null &&
        typeof listing.smartPricing === 'object' &&
        Number(listing.smartPricing.belowPct);
      return pct === 5 || pct === 15 ? pct : 10;
    })(),
    smartFloor: String(
      listing.smartPricing != null &&
        typeof listing.smartPricing === 'object' &&
        listing.smartPricing.minDaily != null
        ? listing.smartPricing.minDaily
        : '',
    ),
    smartCeiling: String(
      listing.smartPricing != null &&
        typeof listing.smartPricing === 'object' &&
        listing.smartPricing.maxDaily != null
        ? listing.smartPricing.maxDaily
        : '',
    ),
    noticeMinutes:
      listing.noticeMinutes == null ? 30 : Number(listing.noticeMinutes),
    turnoverMinutes:
      listing.turnoverMinutes == null ? 120 : Number(listing.turnoverMinutes),
    hoursMode: (() => {
      const mode = listing.hours != null && typeof listing.hours === 'object'
        ? String(listing.hours.mode || '')
        : '';
      if (mode === 'same' || mode === 'set') return 'set';
      if (mode === 'byDay' || mode === 'by_day') return 'by_day';
      return 'always';
    })(),
    hoursOpen: (() => {
      const h = listing.hours != null && typeof listing.hours === 'object' ? listing.hours : null;
      const pickup = h && typeof h.pickup === 'object' && h.pickup ? (h.pickup as Record<string, unknown>) : null;
      return String(pickup?.from || h?.open || '09:00');
    })(),
    hoursClose: (() => {
      const h = listing.hours != null && typeof listing.hours === 'object' ? listing.hours : null;
      const pickup = h && typeof h.pickup === 'object' && h.pickup ? (h.pickup as Record<string, unknown>) : null;
      return String(pickup?.until || h?.close || '21:00');
    })(),
    instantBooking: listing.instantBooking !== false,
    deliveryRadiusKm: Number(listing.deliveryRadiusKm) || 10,
  };
}
