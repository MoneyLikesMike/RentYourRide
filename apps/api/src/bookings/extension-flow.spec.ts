import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingsService } from './bookings.service';
import type { BookingEntity } from '../entities/booking.entity';
import type { ListingEntity } from '../entities/listing.entity';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 3, 16, 0);
const END = START + 2 * DAY;
const NEW_END = END + DAY;

function listing(overrides: Partial<ListingEntity> = {}): ListingEntity {
  return {
    id: 'listing-1',
    pricePerDay: '75',
    weeklyDiscount: '10',
    monthlyDiscount: '25',
    dailyKm: '200',
    smartPricing: null,
    dailyPrices: null,
    availability: [],
    extras: {},
    hours: null,
    noticeMinutes: null,
    turnoverMinutes: null,
    minTripDays: null,
    maxTripDays: null,
    city: 'Winnipeg',
    pickupAddress: 'Winnipeg, MB',
    ...overrides,
  } as ListingEntity;
}

function activeBooking(): BookingEntity {
  return {
    id: 'booking-1',
    guestUserId: 'guest-1',
    hostUserId: 'host-1',
    listingId: 'listing-1',
    status: 'active',
    bookingDates: { start: START, end: END, timeZone: 'America/Winnipeg' },
    pricing: { grandTotal: 150, hostReceiveTotal: 100 },
    extras: [],
    selectedPaymentMethod: { id: 'pm_test' },
    host: {},
    toMobileDto() {
      return {
        id: this.id,
        status: this.status,
        bookingDates: this.bookingDates,
        pricing: this.pricing,
        listingSnapshot: {},
      };
    },
  } as unknown as BookingEntity;
}

async function runExtensionFlow(listingRow: ListingEntity) {
  const booking = activeBooking();
  let savedExt: Record<string, unknown> | null = null;
  const service = new BookingsService(
    {
      findOne: async () => booking,
      find: async () => [],
      save: async (row: BookingEntity) => row,
    } as never,
      {} as never,
    {
      findOne: async () => (savedExt?.status === 'pending' ? savedExt : null),
      create: (row: Record<string, unknown>) => row,
      save: async (row: Record<string, unknown>) => {
        savedExt = { ...row, id: 'ext-1' };
        return savedExt;
      },
    } as never,
    { findOne: async () => listingRow } as never,
    {} as never,
    {} as never,
    { postBookingSystemMessage: async () => undefined } as never,
    {
      extensionCreated: () => undefined,
      extensionApproved: () => undefined,
    } as never,
    {
      isConfigured: () => true,
      createExtensionHold: async () => ({ paymentIntentId: 'pi_ext' }),
      captureManualHold: async () => ({ paymentIntentId: 'pi_ext', chargeId: 'ch_ext' }),
      chargeIdForPaymentIntent: async () => 'ch_ext',
    } as never,
  );

  await service.requestExtension('guest-1', 'booking-1', { newEndMs: NEW_END });
  assert.equal(booking.status, 'extension_pending');
  assert.ok(savedExt);
  assert.equal(savedExt.status, 'pending');
  assert.equal(Number(savedExt.newEndMs), NEW_END);

  // Host approve path looks up the pending row again.
  savedExt.status = 'pending';
  booking.status = 'extension_pending';
  const presented = await service.respondExtension('host-1', 'booking-1', true);
  assert.equal(booking.status, 'extended');
  assert.equal(Number((booking.bookingDates as { end: number }).end), NEW_END);
  assert.equal(Number((booking.pricing as { grandTotal: number }).grandTotal) > 150, true);
  assert.equal(savedExt.status, 'approved');
  assert.equal(presented.status, 'extended');
}

describe('extension create + approve', () => {
  it('works for an old listing with null hours / notice / turnover', async () => {
    await runExtensionFlow(listing());
  });

  it('works for a new listing with hours, notice, and turnover', async () => {
    await runExtensionFlow(
      listing({
        hours: { mode: '24h' },
        noticeMinutes: 30,
        turnoverMinutes: 120,
        minTripDays: 1,
        maxTripDays: 30,
        extras: { longestTrip: '1 month' },
      }),
    );
  });

  it('does not 500 when availability was wrongly stored as an hours object', async () => {
    await runExtensionFlow(
      listing({
        availability: { hours: { mode: '24h' }, bufferHours: 2 } as never,
        hours: { mode: '24h' },
        noticeMinutes: 0,
        turnoverMinutes: 120,
      }),
    );
  });
});
