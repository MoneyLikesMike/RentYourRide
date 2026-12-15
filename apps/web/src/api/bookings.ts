import { apiFetch } from './http';

export type BookingDatesInput = {
  start: number;
  end: number;
  startTime?: string;
  endTime?: string;
  startDate?: string;
  endDate?: string;
};

export type QuoteInput = {
  listingId: string;
  bookingDates: BookingDatesInput;
  extraUnlimitedKm?: boolean;
  extraPrepaidFuel?: boolean;
  extraPrepaidClean?: boolean;
  deliveryEnabled?: boolean;
};

export type BookingQuote = {
  tripDays: number;
  pricePerDay: number;
  baseTripSubtotal: number;
  discountedTripSubtotal: number;
  tripDiscountSavings: number;
  appliesWeeklyDiscount: boolean;
  appliesMonthlyDiscount: boolean;
  weeklyDiscountPct: number;
  monthlyDiscountPct: number;
  unlimitedKmFee: number;
  prepaidFuelFee: number;
  prepaidCleanFee: number;
  selectedDeliveryFee: number;
  subtotal: number;
  tripFee: number;
  grandTotal: number;
  hostReceiveTotal: number;
  /** Most travel credit this trip can use (never covers the trip fee). */
  travelCreditCap?: number;
  serviceFee?: number;
  serviceFeeRate?: number;
  serviceFeeBase?: 'discounted' | 'undiscounted';
  kmIncludedLabel: string;
  selectedExtras: Array<{ key: string; label: string; amount: number }>;
  canDeliver: boolean;
};

export type PaymentMethodRef = {
  id: string;
  type?: string;
  brand?: string;
  last4?: string;
  funding?: string | null;
  walletType?: 'apple_pay' | 'google_pay' | null;
};

export type CreateBookingBody = {
  listingId: string;
  listingSnapshot?: Record<string, unknown>;
  bookingDates: BookingDatesInput;
  pickupAddress?: string;
  dropoffAddress?: string;
  deliveryEnabled?: boolean;
  extras?: Array<{ key: string; label: string; amount: number }>;
  introMessage?: string;
  pricing?: Partial<BookingQuote> & Record<string, unknown>;
  selectedPaymentMethod: PaymentMethodRef;
  stripePaymentIntentId?: string | null;
  instantBooking?: boolean;
  guestName?: string;
  /**
   * Tells the API this client can run the bank's card verification (3D Secure).
   * Without it, cards that need verification fail the way they always did.
   */
  supportsAuthentication?: boolean;
  /** Spend referral / travel credit on the trip price. The server re-checks the cap. */
  useTravelCredit?: boolean;
  creditsToApply?: number;
  /** The guest agreed to extend the trip they still have instead of booking again (see previewAutoExtend). */
  autoExtend?: { tripId: string };
};

/** Checkout preview: do these dates extend a trip the guest still has? A `message` with `applies: false` says why not. */
export type AutoExtendPreview =
  | { applies: false; message: string | null }
  | {
      applies: true;
      tripId: string;
      tripNumber: string;
      mode: 'live' | 'upcoming';
      previousEndMs: number;
      newEndMs: number;
      days: number;
      total: number;
      needsHost: boolean;
      instant: boolean;
      message: string;
    };

/** What the server returns when the booking became an extension of an existing trip. */
export type AutoExtendedResult = {
  tripId: string;
  tripNumber: string;
  extensionId: string;
  outcome: 'approved' | 'requested';
  previousEndMs: number;
  newEndMs: number;
  days: number;
  amount: number;
};

export type BookingDates = {
  start?: number | string;
  end?: number | string;
  startTime?: string;
  endTime?: string;
  timeZone?: string;
};

export type ListingSnapshot = {
  id?: string;
  title?: string;
  hostName?: string;
  coverUri?: string;
  pickupAddress?: string;
  photos?: Array<{ uri?: string; url?: string }>;
  pricePerDay?: number;
  [key: string]: unknown;
};

/** Nest booking DTO (mobile-flattened lifecycle fields included). */
export type BookingDto = {
  id: string;
  listingId: string;
  status: string;
  instantBooking?: boolean;
  guestUserId?: string;
  hostUserId?: string;
  guestName?: string;
  introMessage?: string;
  extras?: Array<{ key: string; label: string; amount: number }>;
  pricing?: Partial<BookingQuote>;
  bookingDates?: BookingDates;
  listingSnapshot?: ListingSnapshot;
  pickupAddress?: string;
  dropoffAddress?: string;
  guestCheckedInAt?: number | string | null;
  hostCheckedInAt?: number | string | null;
  rentalAgreementSignedAt?: number | string | null;
  hostRentalAgreementSignedAt?: number | string | null;
  guestTripStartedAt?: number | string | null;
  hostTripStartedAt?: number | string | null;
  guestCheckoutStartedAt?: number | string | null;
  hostCheckoutStartedAt?: number | string | null;
  guestCheckoutRentalAgreementSignedAt?: number | string | null;
  hostCheckoutRentalAgreementSignedAt?: number | string | null;
  guestCheckedOutAt?: number | string | null;
  hostCheckoutTripEndedAt?: number | string | null;
  tripExtended?: boolean;
  extensionApprovedByHost?: boolean;
  /** Terms version the booking was made under (also on `lifecycle`). Older bookings keep the previous rules. */
  termsVersion?: string | null;
  lifecycle?: { termsVersion?: string | null; [key: string]: unknown } | null;
  [key: string]: unknown;
};

export async function quoteBooking(body: QuoteInput): Promise<BookingQuote> {
  return apiFetch<BookingQuote>('v1/bookings/quote', {
    method: 'POST',
    json: body,
    auth: false,
  });
}

export async function createBooking(
  body: CreateBookingBody,
  idempotencyKey?: string,
): Promise<BookingDto> {
  return apiFetch<BookingDto>('v1/bookings', {
    method: 'POST',
    json: body,
    headers: idempotencyKey
      ? { 'Idempotency-Key': idempotencyKey }
      : undefined,
  });
}

export async function previewAutoExtend(listingId: string, bookingDates: BookingDatesInput): Promise<AutoExtendPreview> {
  return apiFetch<AutoExtendPreview>('v1/bookings/auto-extend/preview', {
    method: 'POST',
    json: { listingId, bookingDates },
  });
}

export async function listBookings(
  role: 'guest' | 'host' = 'guest',
  status?: string,
): Promise<BookingDto[]> {
  const qs = new URLSearchParams({ role });
  if (status) qs.set('status', status);
  return apiFetch<BookingDto[]>(`v1/bookings?${qs.toString()}`, {
    method: 'GET',
  });
}

export async function getBooking(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(`v1/bookings/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

const path = (id: string, rest = '') => `v1/bookings/${encodeURIComponent(id)}${rest}`;

export type CancelPreview = {
  refundDollars?: number;
  refundCents?: number;
  keptGuestDollars?: number;
  keptGuestCents?: number;
  reason?: string;
  [key: string]: unknown;
};

export async function cancelBookingPreview(id: string): Promise<CancelPreview> {
  return apiFetch<CancelPreview>(path(id, '/cancel-preview'), { method: 'GET' });
}

export async function cancelBooking(id: string, cancelReason?: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/cancel'), {
    method: 'POST',
    json: cancelReason ? { cancelReason } : {},
  });
}

export async function acceptBooking(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/accept'), { method: 'POST', json: {} });
}

export async function declineBooking(id: string, reason?: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/decline'), {
    method: 'POST',
    json: reason ? { reason } : {},
  });
}

export async function markGuestNoShow(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/no-show'), { method: 'POST', json: {} });
}

export type ReadingsBody = {
  phase: 'check-in' | 'return';
  fuel: string;
  odometerKm: number;
  photoCount: number;
};

export async function saveReadings(id: string, body: ReadingsBody): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/readings'), { method: 'POST', json: body });
}

export type ChargeType = 'extra_km' | 'fuel' | 'cleaning' | 'smoking' | 'late' | 'improper_return';

export type PricedCharge = {
  type: ChargeType;
  label: string;
  detail: string;
  guestCents: number;
  hostCents: number;
  defaultOn: boolean;
  needsPhoto: boolean;
  needsNote: boolean;
  needsAmount: boolean;
  photoUris?: string[];
  note?: string;
};

export type ChargeTotals = {
  items: PricedCharge[];
  hostCents: number;
  guestCents: number;
  processingCents: number;
  tripFeeCents: number;
};

export type ChargePreview = ChargeTotals & {
  bookingId: string;
  windowOpen: boolean;
  windowClosesAt: number;
  lateMinutes: number;
  sent: { status?: string; [key: string]: unknown } | null;
};

export type ChargeSelection = {
  type: ChargeType;
  photoUris?: string[];
  note?: string;
  amountCents?: number;
};

export type ChargeQuote = ChargeTotals & {
  bookingId: string;
  missing: Array<{ type: ChargeType; need: 'photo' | 'note' | 'amount' }>;
};

export async function previewAfterTripCharges(id: string): Promise<ChargePreview> {
  return apiFetch<ChargePreview>(path(id, '/after-trip-charges/preview'), { method: 'GET' });
}

export async function quoteAfterTripCharges(id: string, items: ChargeSelection[]): Promise<ChargeQuote> {
  return apiFetch<ChargeQuote>(path(id, '/after-trip-charges/quote'), { method: 'POST', json: { items } });
}

export async function submitAfterTripCharges(id: string, items: ChargeSelection[]): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/after-trip-charges'), { method: 'POST', json: { items } });
}

export async function requestAfterTripHelp(id: string): Promise<unknown> {
  return apiFetch<unknown>(path(id, '/after-trip-charges/help'), { method: 'POST' });
}

export async function submitReport(
  id: string,
  body: { issues: string[]; note: string; photoUris: string[] },
): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/reports'), { method: 'POST', json: body });
}

export type ReviewBody = {
  rating: number;
  text: string;
  role: 'guest' | 'host';
  compliments: string[];
  privateNote: string;
};

export async function submitReview(id: string, body: ReviewBody): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/reviews'), { method: 'POST', json: body });
}

export type ExtensionQuote = {
  available: boolean;
  maxExtraDays?: number;
  limitLabel?: string;
  kmAddedLabel?: string;
  pricePerDay: number;
  tripDays: number;
  totalTripDays?: number;
  baseTripSubtotal: number;
  tripDiscountSavings: number;
  appliesWeeklyDiscount?: boolean;
  appliesMonthlyDiscount?: boolean;
  weeklyDiscountPct?: number;
  monthlyDiscountPct?: number;
  tripFee: number;
  /** Extending after the return time and the grace period while the ride is still out. All in dollars. */
  lateExtensionApplies?: boolean;
  lateExtensionFee?: number;
  lateExtensionProcessing?: number;
  lateExtensionTotal?: number;
  /** Already includes the late extension fee and its processing. */
  grandTotal: number;
  [key: string]: unknown;
};

export async function quoteExtension(id: string, newEndMs: number): Promise<ExtensionQuote> {
  return apiFetch<ExtensionQuote>(path(id, '/extension/quote'), { method: 'POST', json: { newEndMs } });
}

export async function requestExtension(
  id: string,
  body: { newEndMs: number; stripePaymentIntentId?: string; supportsAuthentication?: boolean },
  idempotencyKey?: string,
): Promise<BookingDto> {
  return apiFetch<BookingDto>(path(id, '/extension'), {
    method: 'POST',
    json: body,
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
  });
}

export async function checkinStart(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/checkin/start`,
    { method: 'POST', json: {} },
  );
}

export async function tripStart(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/trip/start`,
    { method: 'POST', json: {} },
  );
}

export async function checkoutStart(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/checkout/start`,
    { method: 'POST', json: {} },
  );
}

export async function completeBooking(id: string): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/complete`,
    { method: 'POST', json: {} },
  );
}

export async function patchBookingLifecycle(
  id: string,
  body: Record<string, unknown>,
): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/lifecycle`,
    { method: 'POST', json: body },
  );
}

export async function signAgreement(id: string, body: { name: string }): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/agreement/sign`,
    { method: 'POST', json: body },
  );
}

export async function addConditionPhotos(
  id: string,
  body: { phase?: 'pre' | 'post'; uris: string[] },
): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/condition-photos`,
    { method: 'POST', json: body },
  );
}

export async function uploadConditionPhoto(
  id: string,
  file: File,
): Promise<{ uri: string }> {
  const form = new FormData();
  form.append('file', file);
  return apiFetch<{ uri: string }>(
    `v1/bookings/${encodeURIComponent(id)}/condition-photos/file`,
    { method: 'POST', body: form },
  );
}

export async function updateBookingPaymentMethod(
  bookingId: string,
  paymentMethodId: string,
): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(bookingId)}/payment-method`,
    { method: 'PATCH', json: { paymentMethodId } },
  );
}

export async function respondExtension(
  id: string,
  approved: boolean,
): Promise<BookingDto> {
  return apiFetch<BookingDto>(
    `v1/bookings/${encodeURIComponent(id)}/extension/respond`,
    { method: 'POST', json: { approved } },
  );
}

/** Merge guest + host lists by id (mobile GuestBookingsContext pattern). */
export async function fetchAllBookings(): Promise<BookingDto[]> {
  const [guest, host] = await Promise.all([
    listBookings('guest').catch(() => [] as BookingDto[]),
    listBookings('host').catch(() => [] as BookingDto[]),
  ]);
  const byId = new Map<string, BookingDto>();
  for (const b of [...guest, ...host]) {
    if (b?.id) byId.set(String(b.id), b);
  }
  return [...byId.values()];
}

export const ACTIVE_BOOKING_STATUSES = new Set([
  'confirmed',
  'checkin_pending',
  'active',
  'checkout_pending',
  'extended',
  'extension_pending',
  'extension_declined',
]);
