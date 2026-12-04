import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingsService } from './bookings.service';
import { PaymentsService } from '../payments/payments.service';
import { UserEntity } from '../entities/user.entity';
import type { ListingEntity } from '../entities/listing.entity';

/**
 * 10:00 to 10:00 two days later is exactly 48 hours. Checkout must price 2 days
 * and put that total on the PaymentIntent, through the same preauth the app uses.
 */
describe('checkout day count', () => {
  it('books 10:00 to 10:00 as 2 days plus the fee on the PaymentIntent', async () => {
    const start = Date.parse('2026-12-20T16:00:00.000Z');
    const end = Date.parse('2026-12-22T16:00:00.000Z');
    const guest = {
      id: 'guest-1',
      email: 'guest@example.com',
      firstName: 'Quinn',
      lastName: 'Guest',
      emailVerified: true,
      phoneVerified: true,
      licenseVerified: true,
      stripeCustomerId: 'cus_test',
    } as UserEntity;
    const listing = {
      id: 'listing-1',
      published: true,
      active: true,
      hostUserId: 'host-1',
      instantBooking: false,
      pricePerDay: 58,
      deliveryPrice: 0,
      dailyKm: '200 km/day',
      weeklyDiscount: null,
      monthlyDiscount: null,
      timeZone: 'America/Winnipeg',
      pickupAddress: '1 Main St',
      availability: null,
      hours: null,
      noticeMinutes: null,
      turnoverMinutes: null,
      minTripDays: null,
      maxTripDays: null,
      host: { firstName: 'Section', lastName: 'Host' },
      toDetailDto() {
        return { title: 'Ride', timeZone: 'America/Winnipeg', pricePerDay: 58 };
      },
    } as unknown as ListingEntity;

    const created: { amount?: number; metadata?: Record<string, string> }[] = [];
    const payments = new PaymentsService(
      { get: () => '' } as never,
      {
        requireById: async () => guest,
        ensureStripeCustomerId: async () => undefined,
      } as never,
      {} as never,
      {} as never,
    );
    (payments as unknown as { stripe: object }).stripe = {
      paymentMethods: {
        retrieve: async () => ({ card: { funding: 'debit', last4: '4242' }, customer: 'cus_test' }),
      },
      paymentIntents: {
        create: async (body: { amount: number; metadata?: Record<string, string> }) => {
          created.push(body);
          return { id: 'pi_48h', status: 'requires_capture', latest_charge: 'ch_48h', amount: body.amount };
        },
      },
    };

    const service = new BookingsService(
      { findOne: async () => guest } as never,
      {} as never,
      { findOne: async () => listing } as never,
      { findOne: async () => guest } as never,
      {
        transaction: async (run: (manager: unknown) => Promise<unknown>) => run({
          query: async () => undefined,
          findOne: async (entity: unknown) => (entity === UserEntity ? guest : null),
          find: async () => [],
          create: (_entity: unknown, data: Record<string, unknown>) => {
            const row = {
              id: 'booking-48',
              host: listing.host,
              guest,
              ...data,
            };
            return {
              ...row,
              toMobileDto() {
                return {
                  id: row.id,
                  status: row.status,
                  pricing: row.pricing,
                  bookingDates: row.bookingDates,
                  listingSnapshot: row.listingSnapshot || {},
                  lifecycle: row.lifecycle || {},
                  stripePaymentIntentId: row.stripePaymentIntentId,
                };
              },
            };
          },
          save: async (row: unknown) => row,
        }),
      } as never,
      {
        assertUsersNotBlocked: async () => undefined,
        findOrCreateForBooking: async () => undefined,
      } as never,
      { bookingCreated: () => undefined } as never,
      payments,
      {
        applyTravelCreditToPricing: (_guest: unknown, pricing: Record<string, unknown>) => pricing,
        deductTravelCreditForBooking: async () => undefined,
      } as never,
    );

    const dto = await service.createBooking('guest-1', {
      listingId: 'listing-1',
      bookingDates: { start, end, startTime: '10:00 AM', endTime: '10:00 AM' },
      selectedPaymentMethod: { id: 'pm_debit' },
    }) as { pricing?: { tripDays?: number; grandTotal?: number; tripFee?: number } };

    assert.equal(created.length, 1);
    assert.equal(dto.pricing?.tripDays, 2);
    assert.equal(Math.round(Number(dto.pricing?.tripFee) * 100), 1160);
    assert.equal(Math.round(Number(dto.pricing?.grandTotal) * 100), 12760);
    assert.equal(created[0].amount, 12760);
    assert.equal(created[0].metadata?.fullAmountCents, '12760');
  });
});
