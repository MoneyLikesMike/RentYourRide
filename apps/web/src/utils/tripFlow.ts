/**
 * Check-in, return and sign sequences. Same endpoints, bodies and order as the app
 * (screens/CheckInCamera.js, GuestRentalAgreementScreen.js, GuestCheckoutScreen.js).
 */
import {
  addConditionPhotos,
  checkinStart,
  checkoutStart,
  getBooking,
  patchBookingLifecycle,
  saveReadings,
  signAgreement,
  tripStart,
  type BookingDto,
} from '../api/bookings';

export type PhotoFlow = 'guestCheckIn' | 'hostCheckIn' | 'guestCheckout' | 'hostCheckout';

export function isReturnFlow(flow: PhotoFlow): boolean {
  return flow === 'guestCheckout' || flow === 'hostCheckout';
}

const DAMAGE_KEY: Record<PhotoFlow, string> = {
  guestCheckIn: 'guestCheckInDamageNotes',
  hostCheckIn: 'hostCheckInDamageNotes',
  guestCheckout: 'guestCheckoutDamageNotes',
  hostCheckout: 'hostCheckoutDamageNotes',
};

/**
 * After every photo is uploaded: move a confirmed trip to check-in, attach the photos in order, save the
 * readings, then the optional damage note.
 */
export async function submitConditionPhotos(
  bookingId: string,
  flow: PhotoFlow,
  input: { uris: string[]; fuel: string; odometerKm: number; damage: string },
): Promise<void> {
  const returnFlow = isReturnFlow(flow);
  if (!returnFlow) {
    const current = await getBooking(bookingId);
    if (current?.status === 'confirmed') await checkinStart(bookingId);
  }
  if (!input.uris.length) throw new Error('Take the check-in photos first');
  await addConditionPhotos(bookingId, { phase: returnFlow ? 'post' : 'pre', uris: input.uris });
  await saveReadings(bookingId, {
    phase: returnFlow ? 'return' : 'check-in',
    fuel: input.fuel,
    odometerKm: input.odometerKm,
    photoCount: input.uris.length,
  });
  const note = input.damage.trim();
  if (note) await patchBookingLifecycle(bookingId, { [DAMAGE_KEY[flow]]: note });
}

/** Sign the agreement, then start the trip. Resolves only when the trip is active. */
export async function signAndStart(bookingId: string, name: string): Promise<BookingDto> {
  let current: Record<string, any> = await getBooking(bookingId);
  if (current?.status === 'confirmed') {
    await checkinStart(bookingId);
    current = await getBooking(bookingId);
  }
  const photos = current?.guestCheckInPhotos;
  const photoCount = Array.isArray(photos) ? photos.length : Number(current?.guestCheckInReadings?.photoCount) || 0;
  if (!photoCount || !current?.guestCheckInReadings?.fuel) {
    throw new Error('Check-in photos and the fuel reading need to save before the trip can start.');
  }
  if (current?.status !== 'checkin_pending' && current?.status !== 'active') {
    throw new Error(
      current?.status
        ? `This trip is ${String(current.status).replace(/_/g, ' ')} and cannot start yet.`
        : 'This trip cannot start yet.',
    );
  }
  await signAgreement(bookingId, { name: name.trim() });
  const started: Record<string, any> = current.status === 'active' ? current : await tripStart(bookingId);
  if (started?.status !== 'active' && started?.status !== 'extended') {
    throw new Error('The trip did not start. Try again.');
  }
  return started as BookingDto;
}

/**
 * Guest ends the trip: checkout/start, then the guest's checked-out time. Never `complete`: the trip stays
 * checkout_pending until the host's step. The server withdraws a pending extension inside checkout/start.
 */
export async function guestEndTrip(bookingId: string, status: string | undefined): Promise<void> {
  try {
    await checkoutStart(bookingId);
  } catch (error) {
    if (status !== 'checkout_pending') throw error;
  }
  await patchBookingLifecycle(bookingId, { guestCheckedOutAt: Date.now() });
}
