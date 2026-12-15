import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingsService } from './bookings.service';
import {
  computeHostEarnings,
  hostEarningsPricingFields,
  hostNetCentsForPricing,
  countedHostCents,
  lateCancellationKeep,
  planExtensionHostPayout,
  resolveServiceFeeRate,
  SERVICE_FEE_RATE,
} from './host-earnings';
import { extensionPaymentDetails, hostBreakdownVars, serviceFee, hostReceiveTotal } from '../notifications/booking-context';
import { toAdminBookingRegistration, toAdminBookingRow } from '../admin/admin.mapper';
import type { BookingEntity } from '../entities/booking.entity';
import type { ListingEntity } from '../entities/listing.entity';
import { getHostEarningsBreakdown } from '../../../web/src/utils/hostBookingEarnings';
import {
  getHostNetEarnings,
  getHostServiceFee,
} from '../../../../utils/hostBookingEarnings.js';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 20, 16, 0);

function listing(over: Partial<ListingEntity> = {}): ListingEntity {
  return {
    id: 'listing-1',
    pricePerDay: 100,
    deliveryPrice: 35,
    dailyKm: '200 km/day',
    weeklyDiscount: '10%',
    monthlyDiscount: '20%',
    ...over,
  } as unknown as ListingEntity;
}

function quote(days: number, extras: { clean?: boolean; fuel?: boolean; km?: boolean; delivery?: boolean } = {}) {
  return BookingsService.prototype.quote.call({}, listing(), {
    listingId: 'listing-1',
    bookingDates: { start: START, end: START + days * DAY },
    extraPrepaidClean: extras.clean,
    extraPrepaidFuel: extras.fuel,
    extraUnlimitedKm: extras.km,
    deliveryEnabled: extras.delivery,
  });
}

describe('same-day quote past check', () => {
  it('accepts a tonight pickup when the date stamp is local midnight', () => {
    const realNow = Date.now;
    Date.now = () => Date.parse('2026-10-28T22:15:00.000Z'); // 5:15 PM Winnipeg
    try {
      const q = BookingsService.prototype.quote.call({}, listing({ city: 'Winnipeg' }), {
        listingId: 'listing-1',
        bookingDates: {
          start: Date.parse('2026-10-28T05:00:00.000Z'),
          end: Date.parse('2026-10-31T05:00:00.000Z'),
          startTime: '8:00 PM',
          endTime: '2:00 PM',
        },
      });
      assert.equal(q.tripDays, 3);
    } finally {
      Date.now = realNow;
    }
  });
});

function bookingFrom(pricing: Record<string, unknown>, extras: unknown[]): BookingEntity {
  return {
    id: 'booking-1',
    hostUserId: 'host-1',
    guestUserId: 'guest-1',
    listingId: 'listing-1',
    deliveryEnabled: true,
    pricing,
    extras,
    bookingDates: { start: START, end: START + 3 * DAY },
    lifecycle: {},
    listingSnapshot: {},
    createdAt: new Date(START),
  } as unknown as BookingEntity;
}

const transferCents = (b: BookingEntity): number =>
  (BookingsService.prototype as unknown as { hostReceiveCents(b: BookingEntity): number })
    .hostReceiveCents.call({}, b);

describe('host earnings rule', () => {
  it('$100/day × 3 + $35 delivery + $50 clean: host $310, RYR service fee $75, guest trip fee $30', () => {
    const q = quote(3, { clean: true, delivery: true });
    assert.equal(q.tripDays, 3);
    assert.equal(q.hostReceiveTotal, 310);
    assert.equal(q.serviceFee, 75);
    assert.equal(q.serviceFeeRate, 0.25);
    assert.equal(q.serviceFeeBase, 'discounted');
    assert.equal(q.tripFee, 30);
    assert.equal(q.grandTotal, 415);
  });

  it('weekly discount: fee on the discounted daily total by default; undiscounted flag flips it', () => {
    const q = quote(7);
    assert.equal(q.appliesWeeklyDiscount, true);
    assert.equal(q.discountedTripSubtotal, 630);
    assert.equal(q.serviceFee, 157.5);
    assert.equal(q.hostReceiveTotal, 472.5);
    const undiscounted = computeHostEarnings(q, { base: 'undiscounted' });
    assert.equal(undiscounted.serviceFeeCents, 17500);
    assert.equal(undiscounted.hostNetCents, 45500);
  });

  it('monthly discount: fee on the discounted daily total by default; undiscounted flag flips it', () => {
    const q = quote(30);
    assert.equal(q.appliesMonthlyDiscount, true);
    assert.equal(q.discountedTripSubtotal, 2400);
    assert.equal(q.serviceFee, 600);
    assert.equal(q.hostReceiveTotal, 1800);
    const undiscounted = computeHostEarnings(q, { base: 'undiscounted' });
    assert.equal(undiscounted.serviceFeeCents, 75000);
    assert.equal(undiscounted.hostNetCents, 165000);
  });

  it('extras and delivery are never part of the fee base', () => {
    const q = quote(3, { clean: true, fuel: true, km: true, delivery: true });
    assert.equal(q.serviceFee, 75);
    assert.equal(q.hostReceiveTotal, 225 + 50 + 80 + 150 + 35);
  });

  it('works in integer cents without float drift', () => {
    const e = computeHostEarnings({ discountedTripSubtotal: 0.1 + 0.2, subtotal: 0.3 });
    assert.equal(e.serviceFeeCents, 8);
    assert.equal(e.hostNetCents, 22);
  });

  it('old bookings (hostReceiveTotal = full subtotal, no serviceFeeRate) are recomputed under the rule', () => {
    const legacy = {
      discountedTripSubtotal: 300,
      selectedDeliveryFee: 35,
      prepaidCleanFee: 50,
      subtotal: 385,
      hostReceiveTotal: 385,
    };
    assert.equal(hostNetCentsForPricing(legacy), 31000);
  });

  it('old bookings without extra fields derive extras from subtotal', () => {
    assert.equal(hostNetCentsForPricing({ discountedTripSubtotal: 300, subtotal: 385 }), 31000);
  });
});

describe('extension host payout', () => {
  const ext = quote(2);

  it('prices an extension with the same rule', () => {
    assert.equal(ext.serviceFee, 50);
    assert.equal(ext.hostReceiveTotal, 150);
    assert.equal(ext.tripFee, 20);
  });

  it('approved extension schedules exactly one payout for the host share', () => {
    const plan = planExtensionHostPayout({ approved: true, pricing: ext, sourceChargeId: 'ch_ext' });
    assert.deepEqual(plan, {
      kind: 'extension',
      status: 'scheduled',
      amountCents: 15000,
      sourceChargeId: 'ch_ext',
    });
    assert.equal(
      planExtensionHostPayout({
        approved: true,
        pricing: ext,
        sourceChargeId: 'ch_ext',
        existingPayoutStatus: plan!.status,
      }),
      null,
    );
  });

  it('declined extension schedules no payout', () => {
    assert.equal(planExtensionHostPayout({ approved: false, pricing: ext, sourceChargeId: 'ch_ext' }), null);
  });

  it('unpaid ($0) extension schedules no payout', () => {
    assert.equal(planExtensionHostPayout({ approved: true, pricing: {}, sourceChargeId: null }), null);
  });

  it('extension email shows the host share and service fee', () => {
    assert.equal(extensionPaymentDetails(ext), 'Trip days: 2\nYour earnings: $150.00\nService Fee: $50.00');
  });
});

describe('hostBreakdownVars', () => {
  it('no discount row, only the selected extra shown, fee in parentheses', () => {
    const v = hostBreakdownVars(
      {
        pricePerDay: 50,
        baseTripSubtotal: 150,
        discountedTripSubtotal: 150,
        unlimitedKmFee: 0,
        prepaidFuelFee: 0,
        prepaidCleanFee: 20,
        selectedDeliveryFee: 25,
      },
      3,
    );
    assert.deepEqual(v['Booking.TripDaysLabel'], ['3 days']);
    assert.deepEqual(v['Booking.PricePerDay'], ['$50.00']);
    assert.deepEqual(v['Booking.BaseTripSubtotal'], ['$150.00']);
    assert.deepEqual(v['Booking.DiscountAmount'], ['']);
    assert.deepEqual(v['Booking.ExtraKms'], ['']);
    assert.deepEqual(v['Booking.ExtraFuel'], ['']);
    assert.deepEqual(v['Booking.ExtraClean'], ['$20.00']);
    assert.deepEqual(v['Booking.ExtraDelivery'], ['$25.00']);
    assert.deepEqual(v['Booking.HasExtras'], ['yes']);
    assert.deepEqual(v['Booking.Subtotal'], ['$195.00']);
    assert.deepEqual(v['Booking.ServiceFeeLabel'], ['Service fee (25%)']);
    assert.deepEqual(v['Booking.ServiceFeeDeduction'], ['($37.50)']);
    assert.deepEqual(v['Booking.HostRecieveTotal'], ['$157.50']);
  });

  it('weekly discount shown as a deduction, no extras section', () => {
    const v = hostBreakdownVars(
      {
        pricePerDay: 50,
        baseTripSubtotal: 400,
        discountedTripSubtotal: 360,
        weeklyDiscountPct: 10,
        appliesMonthlyDiscount: false,
      },
      8,
    );
    assert.deepEqual(v['Booking.TripDaysLabel'], ['8 days']);
    assert.deepEqual(v['Booking.DiscountLabel'], ['Weekly discount (10%)']);
    assert.deepEqual(v['Booking.DiscountAmount'], ['($40.00)']);
    assert.deepEqual(v['Booking.HasExtras'], ['']);
    assert.deepEqual(v['Booking.Subtotal'], ['$360.00']);
    assert.deepEqual(v['Booking.ServiceFeeDeduction'], ['($90.00)']);
    assert.deepEqual(v['Booking.HostRecieveTotal'], ['$270.00']);
  });

  it('single day uses singular label', () => {
    const v = hostBreakdownVars({ pricePerDay: 50, discountedTripSubtotal: 50 }, 1);
    assert.deepEqual(v['Booking.TripDaysLabel'], ['1 day']);
  });
});

describe('respondExtension', () => {
  function harness() {
    const ext = {
      id: 'ext-1',
      bookingId: 'booking-1',
      previousEndMs: String(START + 3 * DAY),
      newEndMs: String(START + 5 * DAY),
      status: 'pending',
      pricing: quote(2),
      stripePaymentIntentId: 'pi_ext',
      stripeChargeId: null,
      hostPayoutStatus: null,
      hostPayoutCents: null,
      hostPayoutScheduledAt: null,
      hostTransferId: null,
    } as Record<string, unknown>;
    const booking = {
      ...bookingFrom(quote(3), []),
      status: 'extension_pending',
      host: {},
      toMobileDto() {
        return { listingSnapshot: {} };
      },
    } as unknown as BookingEntity;
    const savedExtensions: Record<string, unknown>[] = [];
    const calls = { transfers: 0, refunds: 0 };
    const service = new BookingsService(
      { findOne: async () => booking, find: async () => [], save: async (b: unknown) => b } as never,
      {} as never,
      {
        findOne: async () => (ext.status === 'pending' ? ext : null),
        save: async (e: Record<string, unknown>) => {
          savedExtensions.push({ ...e });
          return e;
        },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      { extensionApproved: () => undefined, extensionDenied: () => undefined } as never,
      {
        isConfigured: () => true,
        captureManualHold: async () => ({
          paymentIntentId: 'pi_ext',
          chargeId: 'ch_ext',
          amountCents: 0,
          funding: null,
        }),
        chargeIdForPaymentIntent: async () => 'ch_ext',
        refundBookingPayment: async () => {
          calls.refunds += 1;
          return { refundId: 're_1' };
        },
        transferToHost: async () => {
          calls.transfers += 1;
          return null;
        },
      } as never,
    );
    return { service, ext, savedExtensions, calls };
  }

  it('approve schedules exactly one host payout from the extension charge, with no transfer yet', async () => {
    const { service, savedExtensions, calls } = harness();
    await service.respondExtension('host-1', 'booking-1', true);
    assert.equal(savedExtensions.length, 1);
    const saved = savedExtensions[0];
    assert.equal(saved.status, 'approved');
    assert.equal(saved.stripeChargeId, 'ch_ext');
    assert.equal(saved.hostPayoutStatus, 'scheduled');
    assert.equal(saved.hostPayoutCents, 15000);
    assert.ok(saved.hostPayoutScheduledAt instanceof Date);
    assert.equal(calls.transfers, 0);
    await assert.rejects(service.respondExtension('host-1', 'booking-1', true));
    assert.equal(savedExtensions.filter((e) => e.hostPayoutStatus === 'scheduled').length, 1);
  });

  it('a 2-day trip extended by 2 days saves 4 days, the totals, and the host payout', async () => {
    const original = quote(2);
    const extra = quote(2);
    const ext = {
      id: 'ext-2',
      bookingId: 'booking-1',
      previousEndMs: String(START + 2 * DAY),
      newEndMs: String(START + 4 * DAY),
      status: 'pending',
      pricing: extra,
      stripePaymentIntentId: 'pi_ext',
      stripeChargeId: null,
      hostPayoutStatus: null,
      hostPayoutCents: null,
      hostPayoutScheduledAt: null,
      hostTransferId: null,
    } as Record<string, unknown>;
    const booking = {
      ...bookingFrom(original, []),
      status: 'extension_pending',
      bookingDates: { start: START, end: START + 2 * DAY },
      host: {},
      toMobileDto() {
        return { listingSnapshot: {} };
      },
    } as unknown as BookingEntity;
    const savedExtensions: Record<string, unknown>[] = [];
    const service = new BookingsService(
      { findOne: async () => booking, find: async () => [], save: async (b: unknown) => b } as never,
      {} as never,
      {
        findOne: async () => (ext.status === 'pending' ? ext : null),
        save: async (e: Record<string, unknown>) => {
          savedExtensions.push({ ...e });
          return e;
        },
      } as never,
      {} as never,
      {} as never,
      {} as never,
      { postBookingSystemMessage: async () => undefined } as never,
      { extensionApproved: () => undefined, extensionDenied: () => undefined } as never,
      {
        isConfigured: () => true,
        captureManualHold: async () => ({
          paymentIntentId: 'pi_ext',
          chargeId: 'ch_ext',
          amountCents: 0,
          funding: null,
        }),
        chargeIdForPaymentIntent: async () => 'ch_ext',
        refundBookingPayment: async () => ({ refundId: 're_1' }),
        transferToHost: async () => null,
      } as never,
    );
    await service.respondExtension('host-1', 'booking-1', true);
    const saved = booking.pricing as Record<string, number>;
    assert.equal(saved.tripDays, 4);
    assert.equal(saved.baseTripSubtotal, original.baseTripSubtotal + extra.baseTripSubtotal);
    assert.equal(saved.discountedTripSubtotal, original.discountedTripSubtotal + extra.discountedTripSubtotal);
    assert.equal(saved.tripFee, original.tripFee + extra.tripFee);
    assert.equal(saved.grandTotal, original.grandTotal + extra.grandTotal);
    assert.equal(saved.hostReceiveTotal, original.hostReceiveTotal + extra.hostReceiveTotal);
    assert.equal(saved.serviceFee, original.serviceFee + extra.serviceFee);
    assert.equal(savedExtensions[0].hostPayoutCents, Math.round(extra.hostReceiveTotal * 100));
    assert.equal(savedExtensions[0].hostPayoutStatus, 'scheduled');
  });

  it('decline schedules no host payout and refunds the guest', async () => {
    const { service, savedExtensions, calls } = harness();
    await service.respondExtension('host-1', 'booking-1', false);
    assert.equal(savedExtensions.length, 1);
    assert.equal(savedExtensions[0].status, 'declined');
    assert.equal(savedExtensions[0].hostPayoutStatus, null);
    assert.equal(savedExtensions[0].hostPayoutCents, null);
    assert.equal(calls.refunds, 1);
    assert.equal(calls.transfers, 0);
  });
});

describe('every surface shows the same host net for one booking', () => {
  const q = quote(3, { clean: true, delivery: true });
  const saved = { ...q, hostReceiveTotal: q.hostReceiveTotal };
  const legacySaved = (() => {
    const { serviceFee: _f, serviceFeeRate: _r, serviceFeeBase: _b, ...rest } = q;
    return { ...rest, hostReceiveTotal: q.subtotal };
  })();

  for (const [label, pricing] of [
    ['new booking', saved],
    ['old booking', legacySaved],
  ] as const) {
    it(label, () => {
      const booking = bookingFrom(pricing as Record<string, unknown>, q.selectedExtras);
      const surfaces = {
        apiQuote: q.hostReceiveTotal,
        transfer: transferCents(booking) / 100,
        hostEmail: hostReceiveTotal(booking),
        adminRow: toAdminBookingRow(booking).hostEarnings,
        adminRegistration: toAdminBookingRegistration(booking).hostEarnings / 100,
        web: getHostEarningsBreakdown({ pricing: booking.pricing, extras: q.selectedExtras } as never).net,
        mobile: getHostNetEarnings(booking),
      };
      for (const [name, value] of Object.entries(surfaces)) {
        assert.equal(value, 310, `${name} host net`);
      }
      const fees = {
        hostEmail: serviceFee(booking),
        adminRow: toAdminBookingRow(booking).serviceFee,
        web: getHostEarningsBreakdown({ pricing: booking.pricing, extras: q.selectedExtras } as never).serviceFee,
        mobile: getHostServiceFee(booking),
      };
      for (const [name, value] of Object.entries(fees)) {
        assert.equal(value, 75, `${name} service fee`);
      }
    });
  }
});

describe('per-host service fee rate', () => {
  it('defaults null/invalid host rates to 25%', () => {
    assert.equal(resolveServiceFeeRate(null), SERVICE_FEE_RATE);
    assert.equal(resolveServiceFeeRate(undefined), 0.25);
    assert.equal(resolveServiceFeeRate(''), 0.25);
    assert.equal(resolveServiceFeeRate(0), 0.25);
    assert.equal(resolveServiceFeeRate(1), 0.25);
    assert.equal(resolveServiceFeeRate(-0.1), 0.25);
  });

  it('quotes a 25% host at the platform default', () => {
    const q = hostEarningsPricingFields(
      { discountedTripSubtotal: 336, subtotal: 336 },
      { rate: resolveServiceFeeRate(null) },
    );
    assert.equal(q.serviceFeeRate, 0.25);
    assert.equal(q.serviceFee, 84);
    assert.equal(q.hostReceiveTotal, 252);
  });

  it('quotes a 10% host and snapshots that rate', () => {
    const q = hostEarningsPricingFields(
      { discountedTripSubtotal: 336, subtotal: 336 },
      { rate: resolveServiceFeeRate(0.1) },
    );
    assert.equal(q.serviceFeeRate, 0.1);
    assert.equal(q.serviceFee, 33.6);
    assert.equal(q.hostReceiveTotal, 302.4);
  });

  it('keeps the snapshotted 10% rate on later reads (never recomputes at 25%)', () => {
    const saved = {
      discountedTripSubtotal: 336,
      subtotal: 336,
      serviceFeeRate: 0.1,
      serviceFee: 33.6,
      hostReceiveTotal: 302.4,
    };
    assert.equal(hostNetCentsForPricing(saved), 30240);
    const keep = lateCancellationKeep({
      tripDays: 1,
      pricePerDay: 56,
      discountedTripSubtotal: 56,
      serviceFeeRate: 0.1,
    });
    assert.equal(keep.feeCents, 280);
    assert.equal(keep.hostCents, 2520);
  });
});

describe('late cancellation keep', () => {
  it('keeps one day less 25% on a trip of two days or more', () => {
    const keep = lateCancellationKeep({ days: 2, pricePerDay: 65, subtotal: 130 });
    assert.equal(keep.guestCents, 6500);
    assert.equal(keep.feeCents, 1625);
    assert.equal(keep.hostCents, 4875);
  });

  it('keeps half of a one-day trip', () => {
    const keep = lateCancellationKeep({ tripDays: 1, pricePerDay: 100, discountedTripSubtotal: 100 });
    assert.equal(keep.guestCents, 5000);
    assert.equal(keep.hostCents, 3750);
  });
});

describe('counted host earnings', () => {
  it('adds after-trip charges, no-shows, and late cancellations', () => {
    const completed = countedHostCents({
      status: 'completed',
      pricing: { tripDays: 2, pricePerDay: 100, discountedTripSubtotal: 200, serviceFeeRate: 0.25 },
      lifecycle: { afterTripCharges: { status: 'charged', hostCents: 1500 } },
    });
    assert.equal(completed, 15000 + 1500);
    assert.equal(countedHostCents({
      status: 'no_show',
      lifecycle: { noShow: { hostCents: 4875, chargedAt: 1 } },
    }), 4875);
    assert.equal(countedHostCents({
      status: 'cancelled',
      lifecycle: { lateCancel: { hostCents: 4875 } },
    }), 4875);
    assert.equal(countedHostCents({
      status: 'cancelled',
      lifecycle: { cancelledBy: 'guest' },
    }), 0);
  });
});
