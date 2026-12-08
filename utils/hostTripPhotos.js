const TRIP_OVER = ['checkout_pending', 'completed', 'cancelled', 'declined', 'no_show'];
const UNDERWAY = ['active', 'extended', 'extension_pending', 'extension_declined'];
const CHECK_IN_WINDOW_MS = 2 * 60 * 60 * 1000;

export const CAR_STEP_TITLES = ['Front', 'Driver side', 'Rear', 'Passenger side', 'Front seats', 'Back seats', 'Fuel gauge', 'Odometer'];

function list(value) {
  return Array.isArray(value) ? value.filter(Boolean) : [];
}

/** Same rule as the API's readingsLocked for the host's check-in. */
export function hostCheckInLocked(booking) {
  if (!booking) return false;
  if (booking.hostCheckInReadings != null) return true;
  if (booking.guestCheckedOutAt != null || booking.hostCheckoutTripEndedAt != null) return true;
  return TRIP_OVER.includes(booking.status);
}

export function hostReturnLocked(booking) {
  return booking?.hostCheckoutTripEndedAt != null;
}

export function hostCheckInDone(booking) {
  return list(booking?.hostCheckInPhotos).length > 0 || booking?.hostCheckInReadings != null;
}

export function hostReturnPhotosSaved(booking) {
  return list(booking?.hostReturnPhotos).length > 0 || booking?.hostReturnReadings != null;
}

function tripStartMs(booking) {
  const booked = Number(booking?.bookingDates?.start);
  const actual = Number(booking?.guestTripStartedAt || booking?.tripStartedAt || booking?.hostTripStartedAt);
  const times = [booked, actual].filter((ms) => Number.isFinite(ms) && ms > 0);
  return times.length ? Math.max(...times) : null;
}

/** "Finish check-in" stays open for 2 hours after the trip starts (the later of the booked and the actual start). */
export function hostCheckInWindowOpen(booking, now = Date.now()) {
  const start = tripStartMs(booking);
  if (start == null) return true;
  return now < start + CHECK_IN_WINDOW_MS;
}

export function canFinishHostCheckIn(booking, now = Date.now()) {
  if (!booking || !UNDERWAY.includes(booking.status) || booking.status === 'extension_pending') return false;
  if (hostCheckInDone(booking) || hostCheckInLocked(booking)) return false;
  return hostCheckInWindowOpen(booking, now);
}

/** The trip went ahead without the host's check-in; the guest's photos are the record. */
export function hostSkippedCheckIn(booking, now = Date.now()) {
  if (!booking || hostCheckInDone(booking)) return false;
  const started = UNDERWAY.includes(booking.status) || ['checkout_pending', 'completed'].includes(booking.status);
  if (!started) return false;
  return !UNDERWAY.includes(booking.status) || !hostCheckInWindowOpen(booking, now);
}

/** Short reason the camera can't open, or '' when the host can take photos. */
export function hostPhotosBlockedReason(booking, flow) {
  if (flow === 'hostCheckout') {
    return hostReturnLocked(booking) ? 'You’ve already closed this trip, so return photos can’t be added.' : '';
  }
  if (booking?.hostCheckInReadings != null) return 'Your check-in photos and readings are already saved.';
  if (hostCheckInLocked(booking)) return 'This trip has ended, so check-in photos can’t be added.';
  return '';
}

/**
 * Check-in and return photos paired by car step. Guest check-in also has two licence photos
 * after the 8 car steps; those stay out of the comparison.
 */
export function photoPairs(booking, person) {
  const checkIn = list(person === 'host' ? booking?.hostCheckInPhotos : booking?.guestCheckInPhotos);
  const back = list(person === 'host' ? booking?.hostReturnPhotos : booking?.guestReturnPhotos);
  const before = person === 'guest' && checkIn.length >= 10 ? [...checkIn.slice(0, 8), ...checkIn.slice(10)] : checkIn;
  const count = Math.max(before.length, back.length);
  const pairs = [];
  for (let i = 0; i < count; i += 1) {
    pairs.push({
      key: `${person}-${i}`,
      label: i < CAR_STEP_TITLES.length ? CAR_STEP_TITLES[i] : `Close-up ${i - CAR_STEP_TITLES.length + 1}`,
      checkIn: before[i] || null,
      back: back[i] || null,
    });
  }
  return pairs;
}

export function readingsFor(booking, person) {
  return {
    checkIn: (person === 'host' ? booking?.hostCheckInReadings : booking?.guestCheckInReadings) || null,
    back: (person === 'host' ? booking?.hostReturnReadings : booking?.guestReturnReadings) || null,
  };
}
