import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingsService } from './bookings.service';
import { extensionLimit, quoteExtensionStay } from './extension-quote';
import type { BookingEntity } from '../entities/booking.entity';

const DAY = 24 * 60 * 60 * 1000;
const END = Date.UTC(2026, 11, 2, 16, 0);

describe('extension price uses the whole trip', () => {
  it('5-day trip + 3 days at 10% weekly is $172.26', () => {
    const quote = quoteExtensionStay({
      pricePerDay: 58,
      extraDays: 3,
      totalDays: 8,
      weeklyDiscount: '10%',
      monthlyDiscount: '15%',
      dailyKm: '200 km/day',
    });
    assert.equal(quote.baseTripSubtotal, 174);
    assert.equal(quote.tripDiscountSavings, 17.4);
    assert.equal(quote.tripFee, 15.66);
    assert.equal(quote.grandTotal, 172.26);
    assert.equal(quote.appliesWeeklyDiscount, true);
    assert.equal(quote.kmAddedLabel, '600 km');
    assert.equal(quote.hostReceiveTotal, 117.45);
  });

  it('stays full price until the whole trip reaches 7 days', () => {
    const quote = quoteExtensionStay({
      pricePerDay: 58,
      extraDays: 1,
      totalDays: 6,
      weeklyDiscount: '10%',
      monthlyDiscount: '',
      dailyKm: '200 km/day',
    });
    assert.equal(quote.tripDiscountSavings, 0);
    assert.equal(quote.grandTotal, 63.8);
  });
});

describe('extension limit', () => {
  it('stops the day before the next booking', () => {
    const limit = extensionLimit({
      currentEndMs: END,
      originalDays: 5,
      longestTrip: '1 month',
      obstacles: [{ startMs: Date.UTC(2026, 11, 10, 16, 0), kind: 'booking' }],
    });
    assert.equal(limit.maxExtraDays, 7);
    assert.match(limit.limitLabel || '', /Available until .*Dec 9 · next booking/);
  });

  it('stops at the host longest trip for the whole stay', () => {
    const limit = extensionLimit({
      currentEndMs: END,
      originalDays: 5,
      longestTrip: '1 week',
      obstacles: [],
    });
    assert.equal(limit.maxExtraDays, 2);
    assert.equal(limit.limitLabel, 'Longest trip for this ride: 7 days');
  });

  it('stops on the blocked day itself, with no extra day left', () => {
    const limit = extensionLimit({
      currentEndMs: Date.UTC(2026, 11, 5, 16, 0),
      originalDays: 4,
      longestTrip: '1 month',
      obstacles: [{ startMs: Date.UTC(2026, 11, 6, 6, 0), kind: 'blocked' }],
    });
    assert.equal(limit.maxExtraDays, 0);
    assert.equal(limit.limitLabel, 'No more days available · Sun, Dec 6 is blocked');
  });

  it('uses the tighter of the two limits', () => {
    const limit = extensionLimit({
      currentEndMs: END,
      originalDays: 5,
      longestTrip: '1 week',
      obstacles: [{ startMs: Date.UTC(2026, 11, 6, 16, 0), kind: 'blocked' }],
    });
    assert.equal(limit.maxExtraDays, 2);
    assert.equal(limit.limitLabel, 'Longest trip for this ride: 7 days');
  });
});

describe('decline releases the extension hold', () => {
  it('cancels the uncaptured payment instead of paying the host', async () => {
    const ext = {
      id: 'ext-1',
      bookingId: 'booking-1',
      previousEndMs: String(END),
      newEndMs: String(END + 3 * DAY),
      status: 'pending',
      pricing: quoteExtensionStay({
        pricePerDay: 58,
        extraDays: 3,
        totalDays: 8,
        weeklyDiscount: '10%',
        monthlyDiscount: '',
        dailyKm: '200 km/day',
      }),
      stripePaymentIntentId: 'pi_hold',
      stripeChargeId: null,
      hostPayoutStatus: null,
    } as Record<string, unknown>;
    const booking = {
      id: 'booking-1',
      hostUserId: 'host-1',
      status: 'extension_pending',
      bookingDates: { end: END },
      pricing: {},
      host: {},
      toMobileDto() {
        return { listingSnapshot: {} };
      },
    } as unknown as BookingEntity;
    const released: string[] = [];
    const service = new BookingsService(
      { findOne: async () => booking, save: async (row: unknown) => row } as never,
      {} as never,
      { findOne: async () => ext, save: async (row: unknown) => row } as never,
      {} as never,
      {} as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      { extensionDenied: () => undefined } as never,
      {
        isConfigured: () => true,
        refundBookingPayment: async (id: string) => {
          released.push(id);
          return { refundId: null };
        },
      } as never,
    );
    await service.respondExtension('host-1', 'booking-1', false);
    assert.equal(ext.status, 'declined');
    assert.deepEqual(released, ['pi_hold']);
    assert.equal((booking.bookingDates as { end: number }).end, END);
  });
});
