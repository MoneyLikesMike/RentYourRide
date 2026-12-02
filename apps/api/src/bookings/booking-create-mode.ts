export type CreatedBookingStatus = 'awaiting_verification' | 'confirmed' | 'pending_host';

/**
 * Instant book is a listing setting. A client cannot turn it on by sending
 * instantBooking: true on the booking request.
 */
export function resolveCreateBooking(input: {
  listingInstantBooking: boolean | null | undefined;
  bodyInstantBooking?: unknown;
  holdForLicence: boolean;
}): { instantBooking: boolean; status: CreatedBookingStatus } {
  const instantBooking = input.listingInstantBooking === true;
  const status: CreatedBookingStatus = input.holdForLicence
    ? 'awaiting_verification'
    : instantBooking
      ? 'confirmed'
      : 'pending_host';
  return { instantBooking, status };
}
