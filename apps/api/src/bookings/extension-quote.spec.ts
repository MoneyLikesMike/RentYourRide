import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingsService } from './bookings.service';
import { extensionLimit, mergeExtensionIntoTrip, quoteExtensionStay } from './extension-quote';
import { RENTAL_POLICY } from '../policy/rental-policy.generated';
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

describe('late extension fee', () => {
  const base = {
    pricePerDay: 58,
    extraDays: 1,
    totalDays: 3,
    weeklyDiscount: '',
    monthlyDiscount: '',
    dailyKm: '200 km/day',
  };

  it('adds $20 + 10% processing to the normal price, and the host keeps the $20', () => {
    const normal = quoteExtensionStay(base);
    const late = quoteExtensionStay({ ...base, lateExtension: true });
    assert.equal(normal.lateExtensionApplies, false);
    assert.equal(normal.lateExtensionTotal, 0);
    assert.equal(late.lateExtensionApplies, true);
    assert.equal(late.lateExtensionFee, 20);
    assert.equal(late.lateExtensionProcessing, 2);
    assert.equal(late.lateExtensionTotal, 22);
    assert.equal(Math.round((late.grandTotal - normal.grandTotal) * 100), 2200);
    assert.equal(Math.round((late.hostReceiveTotal - normal.hostReceiveTotal) * 100), 2000);
    assert.equal(late.tripFee, normal.tripFee, 'the 10% trip fee is on the days, not on the late fee');
  });

  it('comes from the shared policy amounts', () => {
    const late = quoteExtensionStay({ ...base, lateExtension: true });
    assert.equal(late.lateExtensionFee * 100, RENTAL_POLICY.lateExtension.feeCents);
  });

  it('folds into the trip when approved, so the host is paid the fee once', () => {
    const trip = { tripDays: 2, grandTotal: 127.6, hostReceiveTotal: 87, discountedTripSubtotal: 116, baseTripSubtotal: 116, subtotal: 116, tripFee: 11.6 };
    const late = quoteExtensionStay({ ...base, lateExtension: true });
    const merged = mergeExtensionIntoTrip(trip, late as unknown as Record<string, unknown>);
    assert.equal(merged.lateExtensionFee, 20);
    assert.equal(merged.lateExtensionTotal, 22);
    assert.equal(Number(merged.hostReceiveTotal), Math.round((87 + late.hostReceiveTotal) * 100) / 100);
    assert.equal(Number(merged.grandTotal), Math.round((127.6 + late.grandTotal) * 100) / 100);
  });
});

describe('who can extend, and when', () => {
  const NEW_TERMS = { termsVersion: RENTAL_POLICY.terms.version };
  const OLD_TERMS = { termsVersion: RENTAL_POLICY.terms.previousVersion };

  function serviceFor(booking: Record<string, unknown>) {
    return new BookingsService(
      { findOne: async () => booking, save: async (row: unknown) => row } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
  }
  const call = (service: BookingsService, newEndMs: number) =>
    (service as unknown as {
      requireBookingForExtension(g: string, b: string, n: number, e: boolean, a?: boolean): Promise<unknown>;
    }).requireBookingForExtension('guest-1', 'booking-1', newEndMs, false);

  function booking(lifecycle: Record<string, unknown>, end: number) {
    return {
      id: 'booking-1',
      guestUserId: 'guest-1',
      status: 'active',
      bookingDates: { start: end - 2 * DAY, end },
      lifecycle,
    };
  }

  it('new terms: still allowed after the return time while the car is out', async () => {
    const end = Date.now() - 3 * 60 * 60 * 1000;
    const service = serviceFor(booking(NEW_TERMS, end));
    await call(service, Date.now() + DAY);
  });

  it('new terms: not once the guest has returned the ride, or for a time already past', async () => {
    const end = Date.now() - 3 * 60 * 60 * 1000;
    await assert.rejects(
      call(serviceFor(booking({ ...NEW_TERMS, guestCheckedOutAt: Date.now() - 1000 }, end)), Date.now() + DAY),
      /already been returned/,
    );
    await assert.rejects(call(serviceFor(booking(NEW_TERMS, end)), end + 60 * 60 * 1000), /hasn't passed/);
  });

  it('old terms keep the 1-hour rule', async () => {
    const end = Date.now() + 30 * 60 * 1000;
    await assert.rejects(call(serviceFor(booking(OLD_TERMS, end)), end + DAY), /at least 1 hour/);
    await assert.rejects(call(serviceFor(booking({}, Date.now() - 60 * 60 * 1000)), Date.now() + DAY), /at least 1 hour/);
  });
});
