import { availabilityForListingBody } from './listingAvailability';
import { isLocalPhotoUri } from './listingPhotos';

/**
 * Map list-ride draft fields to host create/patch body for the API.
 * Do not send `published` — create defaults unpublished; patches must preserve
 * verification (legacy UpdateRide did not clear isVerified).
 */
export function draftToListingBody(draft, { includeAvailability = false } = {}) {
  const extras = {
    ...(draft.extras && typeof draft.extras === 'object' ? draft.extras : {}),
  };
  if (draft.extrasFuelOn != null) extras.fuel = { enabled: !!draft.extrasFuelOn, price: draft.extrasFuelPrice };
  if (draft.extrasCleaningOn != null) {
    extras.cleaning = { enabled: !!draft.extrasCleaningOn, price: draft.extrasCleaningPrice };
  }
  if (draft.extrasUnlimitedKmOn != null) {
    extras.unlimitedKm = { enabled: !!draft.extrasUnlimitedKmOn, price: draft.extrasUnlimitedKmPrice };
  }
  if (draft.advanceNotice || draft.shortestTrip || draft.longestTrip) {
    extras.advanceNotice = draft.advanceNotice || '';
    extras.shortestTrip = draft.shortestTrip || '';
    extras.longestTrip = draft.longestTrip || '';
  }
  if (draft.checkInInstructions) extras.checkInInstructions = draft.checkInInstructions;
  if (draft.checkOutInstructions) extras.checkOutInstructions = draft.checkOutInstructions;
  if (draft.kmOverageFee != null) extras.kmOverageFee = draft.kmOverageFee;

  const vehicleData =
    draft.vehicleData && typeof draft.vehicleData === 'object'
      ? Object.fromEntries(Object.entries(draft.vehicleData).filter(([key]) => key !== 'fieldOptions'))
      : null;
  const vinRaw =
    (typeof draft.vin === 'string' && draft.vin.trim()) ||
    (vehicleData && typeof vehicleData.vin === 'string' && vehicleData.vin.trim()) ||
    '';

  const body = {
    city: draft.city || 'Winnipeg',
    title: draft.title || 'My vehicle',
    description: draft.description ?? '',
    vehicleType: draft.vehicleType || 'SEDAN',
    photos: (Array.isArray(draft.photos) ? draft.photos : [])
      .filter((photo) => photo && typeof photo === 'object' && photo.type !== 'video' && photo.uri)
      .map((photo, index) => ({
        uri: photo.uri,
        slot: photo.slot || null,
        order: photo.order ?? index,
        cover: photo.cover === true,
      })),
    pricePerDay: draft.pricePerDay != null && draft.pricePerDay !== '' ? Number(draft.pricePerDay) : 40,
    weeklyDiscount: draft.weeklyDiscount ?? null,
    monthlyDiscount: draft.monthlyDiscount ?? null,
    deliveryPrice:
      draft.deliveryPrice != null && draft.deliveryPrice !== '' ? Number(draft.deliveryPrice) : null,
    dailyKm: draft.dailyKm ?? null,
    instantBooking: draft.instantBooking === true || draft.advanceNotice === 'Instant booking',
    latitude: draft.latitude ?? null,
    longitude: draft.longitude ?? null,
    pickupAddress: draft.pickupAddress || `${draft.city || 'Winnipeg'}, MB`,
    vin: vinRaw ? vinRaw.toUpperCase() : null,
    carFeatures: draft.carFeatures ?? [],
    extras,
    licensePlate: draft.licensePlate ?? null,
    licenseProvince: draft.licenseProvince ?? null,
    vehicleData,
  };
  if (draft.draftStep != null) body.draftStep = draft.draftStep;
  if (draft.hours != null) body.hours = draft.hours;
  if (draft.noticeMinutes != null || draft.noticeMinutes === 0) body.noticeMinutes = draft.noticeMinutes;
  if (draft.turnoverMinutes != null) body.turnoverMinutes = draft.turnoverMinutes;
  if (draft.minTripDays != null) body.minTripDays = draft.minTripDays;
  if (draft.maxTripDays != null) body.maxTripDays = draft.maxTripDays;
  if (draft.deliveryRadiusKm != null) body.deliveryRadiusKm = draft.deliveryRadiusKm;
  if (draft.deliveryEnabled != null) body.deliveryEnabled = draft.deliveryEnabled;
  if (draft.smartPricing && typeof draft.smartPricing === 'object') {
    body.smartPricing = draft.smartPricing;
  }
  if (draft.checkInInstructions != null) body.checkInInstructions = draft.checkInInstructions;
  if (draft.checkOutInstructions != null) body.checkOutInstructions = draft.checkOutInstructions;
  if (draft.video?.uri && !isLocalPhotoUri(draft.video.uri)) {
    body.video = { uri: draft.video.uri, durationSec: draft.video.durationSec ?? null, muted: true };
  }
  // Blocked dates are saved on their own (PATCH /availability or PUT /blocked-days).
  // A step save must never re-send them from a cached listing: if the host removed
  // a block since that copy was made, the old range would come back.
  const availability = availabilityForListingBody(draft, includeAvailability);
  if (availability) body.availability = availability;
  return body;
}
