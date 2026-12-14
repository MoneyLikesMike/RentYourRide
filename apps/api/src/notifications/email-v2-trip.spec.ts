import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BookingEntity } from '../entities/booking.entity';
import type { UserEntity } from '../entities/user.entity';
import { exampleFacts, quoteCharges } from '../bookings/after-trip-charges';
import { quoteExtensionStay } from '../bookings/extension-quote';
import { hostEarningsForPricing } from '../bookings/host-earnings';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import { formatZonedClock, formatZonedWeekdayDate } from '../bookings/booking-time';
import { guestBreakdownVars, hostBreakdownVars, BookingNotificationContext } from './booking-context';
import { assertSendCovers } from './email-v2-test-utils';
import {
  AFTER_TRIP_HELP_HOURS,
  CARD_RETRY_HOURS,
  afterTripChargeEmailVars,
  afterTripEmailTemplate,
  checkedInGuestEmailVars,
  checkedInHostEmailVars,
  checkedOutGuestEmailVars,
  checkedOutHostEmailVars,
  extensionApprovedGuestEmailVars,
  extensionApprovedHostEmailVars,
  extensionCreatedGuestEmailVars,
  extensionCreatedHostEmailVars,
  extensionDeniedGuestEmailVars,
  extensionDeniedHostEmailVars,
  tripBeginningGuestEmailVars,
  tripBeginningHostEmailVars,
  tripEndingGuestEmailVars,
  tripEndingHostEmailVars,
  type AfterTripChargeRecord,
} from './email-vars-trip';
import { TemplateName } from './template-names';

const ORIGIN = 'https://fedev.rentyourride.ca';
const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 11, 9, 16, 0);
const END = Date.UTC(2026, 11, 10, 20, 30);
const ID = '4821abcd-0000-0000-0000-000000000000';

const host = { id: 'h1', firstName: 'Dana', email: 'dana@example.com', phone: '' } as UserEntity;
const guest = { id: 'g1', firstName: 'Amara', lastName: 'S', email: 'amara@example.com', avatarUrl: '' } as UserEntity;

const extensionPricing = quoteExtensionStay({
  pricePerDay: 58,
  extraDays: 1,
  totalDays: 3,
  weeklyDiscount: 0,
  monthlyDiscount: 0,
  dailyKm: '200 km',
});

const latePricing = quoteExtensionStay({
  pricePerDay: 58,
  extraDays: 1,
  totalDays: 3,
  weeklyDiscount: 0,
  monthlyDiscount: 0,
  dailyKm: '200 km',
  lateExtension: true,
});

function booking(extra: Record<string, unknown> = {}): BookingEntity {
  return {
    id: ID,
    bookingDates: { start: START, end: END, timeZone: 'America/Winnipeg' },
    pricing: {
      tripDays: 2,
      pricePerDay: 58,
      baseTripSubtotal: 116,
      discountedTripSubtotal: 116,
      subtotal: 131,
      unlimitedKmFee: 15,
      tripFee: 13.1,
      grandTotal: 144.1,
      serviceFeeRate: 0.25,
      serviceFeeBase: 'discounted',
    },
    listingSnapshot: { title: '2017 Ford Escape' },
    pickupAddress: '123 Example St, Winnipeg',
    dropoffAddress: null,
    introMessage: '',
    selectedPaymentMethod: { brand: 'visa', last4: '4242' },
    lifecycle: {
      guestCheckInPhotos: ['a', 'b', 'c'],
      guestCheckedOutAt: END - 9 * 60 * 1000,
    },
    ...extra,
  } as unknown as BookingEntity;
}

const ctx = new BookingNotificationContext(booking(), guest, host, 'America/Winnipeg');
const ext = { previousEndMs: END, newEndMs: END + DAY, pricing: extensionPricing, guestMessage: 'One more day please' };
const lateExt = { ...ext, pricing: latePricing };

const quote = quoteCharges(exampleFacts());
const chargeRecord: AfterTripChargeRecord = {
  items: quote.items,
  guestCents: quote.guestCents,
  tripFeeCents: quote.tripFeeCents,
  processingCents: quote.processingCents,
  nextRetryAt: Date.now() + CARD_RETRY_HOURS * 3_600_000,
};

describe('trip email vars cover the templates', () => {
  const cases: Array<[TemplateName, () => ReturnType<typeof tripBeginningGuestEmailVars>]> = [
    [TemplateName.YourTripIsBeginningSoonGuest, () => tripBeginningGuestEmailVars(ctx, ORIGIN)],
    [TemplateName.TripBeginningSoonHost, () => tripBeginningHostEmailVars(ctx, ORIGIN)],
    [TemplateName.YoureCheckedInGuest, () => checkedInGuestEmailVars(ctx, ORIGIN)],
    [TemplateName.GuestHasCheckedInUsingYourRide, () => checkedInHostEmailVars(ctx, ORIGIN)],
    [TemplateName.YourTripIsEndingSoonGuest, () => tripEndingGuestEmailVars(ctx, ORIGIN)],
    [TemplateName.YourTripIsEndingSoonHost, () => tripEndingHostEmailVars(ctx, ORIGIN)],
    [TemplateName.YoureCheckedOutGuest, () => checkedOutGuestEmailVars(ctx, ORIGIN)],
    [TemplateName.GuestCheckedOutOfYourRide, () => checkedOutHostEmailVars(ctx, ORIGIN)],
    [
      TemplateName.AfterTripChargesGuest,
      () => afterTripChargeEmailVars(ctx, ORIGIN, { guestCents: quote.guestCents, declined: false, record: chargeRecord }),
    ],
    [
      TemplateName.UpdateYourCardGuest,
      () => afterTripChargeEmailVars(ctx, ORIGIN, { guestCents: quote.guestCents, declined: true, record: chargeRecord }),
    ],
    [TemplateName.YouRequestedATripExtension, () => extensionCreatedGuestEmailVars(ctx, ext, ORIGIN)],
    [TemplateName.TripExtensionRequestHost, () => extensionCreatedHostEmailVars(ctx, ext, ORIGIN)],
    [TemplateName.YourTripExtensionIsConfirmedGuest, () => extensionApprovedGuestEmailVars(ctx, ext, ORIGIN)],
    [TemplateName.YouConfirmedATripExtension, () => extensionApprovedHostEmailVars(ctx, ext, ORIGIN)],
    [TemplateName.YourTripExtensionRequestWasDenied, () => extensionDeniedGuestEmailVars(ctx, ext, ORIGIN)],
    [TemplateName.YouHaveDeniedATripExtenison, () => extensionDeniedHostEmailVars(ctx, ext, ORIGIN)],
  ];

  for (const [name, build] of cases) {
    it(`${name} send covers every variable`, async () => {
      await assertSendCovers(name, build());
    });
  }
});

describe('trip email facts', () => {
  it('uses the policy late-extension sentence, the 24-hour charge window, and the real photo count', () => {
    const ending = tripEndingGuestEmailVars(ctx, ORIGIN);
    assert.equal(ending['Policy.LateExtensionAgreement'][0], POLICY_COPY.lateExtensionAgreement);
    assert.match(ending['Url.TripExtend'][0], /\/extend$/);
    const out = checkedOutHostEmailVars(ctx, ORIGIN);
    assert.equal(out['Policy.ChargeWindow'][0], POLICY_COPY.chargeWindowLabel);
    assert.equal(RENTAL_POLICY.afterTrip.windowHours, 24);
    assert.equal(checkedInHostEmailVars(ctx, ORIGIN)['CheckIn.PhotoLabel'][0], '3 photos');
    assert.match(checkedInHostEmailVars(ctx, ORIGIN)['Url.TripPhotos'][0], /\/photos$/);
    assert.match(out['Url.TripInspection'][0], /\/inspection$/);
  });

  it('points directions at the pick-up, and the return spot when it differs', () => {
    const start = tripBeginningGuestEmailVars(ctx, ORIGIN);
    assert.match(start['Url.PickupDirections'][0], /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=123%20Example/);
    const other = new BookingNotificationContext(
      booking({ dropoffAddress: '9 Elsewhere Ave, Winnipeg' }),
      guest,
      host,
      'America/Winnipeg',
    );
    assert.equal(checkedInGuestEmailVars(other, ORIGIN)['Booking.ReturnSpot'][0], '9 Elsewhere Ave, Winnipeg');
  });

  it('hides a missing check-in photo count and keeps the card to the last 4', () => {
    const bare = new BookingNotificationContext(
      booking({ lifecycle: {}, selectedPaymentMethod: { brand: 'visa', last4: '0000' } }),
      guest,
      host,
    );
    assert.equal(checkedInHostEmailVars(bare, ORIGIN)['CheckIn.PhotoLabel'][0], '');
    assert.equal(checkedOutGuestEmailVars(bare, ORIGIN)['Payment.CardLabel'][0], '');
    assert.equal(checkedOutGuestEmailVars(ctx, ORIGIN)['Payment.CardLabel'][0], 'Visa •••• 4242');
  });
});

describe('after-trip charge email', () => {
  const vars = afterTripChargeEmailVars(ctx, ORIGIN, {
    guestCents: quote.guestCents,
    declined: false,
    record: chargeRecord,
  });

  it('itemises the quote the server would charge, including trip fee and processing', () => {
    assert.equal(vars['Charge.Total'][0], `$${(quote.guestCents / 100).toFixed(2)}`);
    assert.equal(vars['Charge.TripFee'][0], `$${(quote.tripFeeCents / 100).toFixed(2)}`);
    assert.equal(vars['Charge.Processing'][0], `$${(quote.processingCents / 100).toFixed(2)}`);
    assert.equal(vars['Charge.LateAmount'][0], '$78.00');
    assert.match(vars['Charge.LateLabel'][0], /^Late return \(/);
    assert.equal(vars['Charge.FuelAmount'][0], '$50.00');
    assert.equal(vars['Charge.KmAmount'][0], '$9.50');
    assert.equal(vars['Charge.CleaningAmount'][0], '');
    assert.equal(vars['Policy.HelpWindow'][0], `${AFTER_TRIP_HELP_HOURS} hours`);
    assert.equal(vars['Charge.TotalLabel'][0], 'Charged to Visa •••• 4242');
  });

  it('promises another try only when a retry is scheduled', () => {
    const declined = afterTripChargeEmailVars(ctx, ORIGIN, {
      guestCents: quote.guestCents,
      declined: true,
      record: chargeRecord,
    });
    assert.match(declined['Charge.RetryCallout'][0], new RegExp(`${CARD_RETRY_HOURS} hours`));
    assert.match(declined['Charge.DeclinedPreheader'][0], /try again/);
    const gaveUp = afterTripChargeEmailVars(ctx, ORIGIN, {
      guestCents: quote.guestCents,
      declined: true,
      record: { ...chargeRecord, nextRetryAt: null },
    });
    assert.doesNotMatch(gaveUp['Charge.RetryCallout'][0], /try again/i);
    assert.doesNotMatch(gaveUp['Charge.DeclinedPreheader'][0], /24 hours/);
  });

  it('stays plain text unless the flag is on and the charge has line items', () => {
    assert.equal(afterTripEmailTemplate(false, chargeRecord, false), null);
    assert.equal(afterTripEmailTemplate(true, null, true), null);
    assert.equal(afterTripEmailTemplate(true, { items: [] }, false), null);
    assert.equal(afterTripEmailTemplate(true, chargeRecord, false), TemplateName.AfterTripChargesGuest);
    assert.equal(afterTripEmailTemplate(true, chargeRecord, true), TemplateName.UpdateYourCardGuest);
  });
});

describe('extension email pricing', () => {
  it('uses the extension breakdown, not the original trip, and the real 25% service fee', () => {
    const guestVars = extensionCreatedGuestEmailVars(ctx, ext, ORIGIN);
    const hostVars = extensionCreatedHostEmailVars(ctx, ext, ORIGIN);
    const g = guestBreakdownVars(extensionPricing, 1);
    const h = hostBreakdownVars(extensionPricing, 1);
    assert.equal(guestVars['Booking.TripFee'][0], g['Booking.TripFee'][0]);
    assert.equal(guestVars['Booking.GuestPayTotal'][0], g['Booking.GuestPayTotal'][0]);
    assert.equal(guestVars['Booking.BaseTripSubtotal'][0], '$58.00');
    assert.equal(hostVars['Booking.ServiceFeeMinus'][0], h['Booking.ServiceFeeMinus'][0]);
    assert.equal(hostVars['Booking.HostRecieveTotal'][0], h['Booking.HostRecieveTotal'][0]);
    assert.equal(hostEarningsForPricing(extensionPricing).serviceFeeRate, 0.25);
    assert.equal(hostVars['Booking.ServiceFeeMinus'][0], '\u2212$14.50');
    assert.equal(hostVars['Booking.HostRecieveTotal'][0], '$43.50');
    assert.equal(guestVars['Extension.LateFee'][0], '');
    assert.equal(guestVars['Extension.TotalLabel'][0], 'Total');
    assert.equal(guestVars['Extension.GuestPreheader'][0], 'Dana has until your return time to reply.');
    const newReturn = `${formatZonedWeekdayDate(END + DAY, 'America/Winnipeg')} at ${formatZonedClock(END + DAY, 'America/Winnipeg')}`;
    assert.equal(hostVars['Extension.HostPreheader'][0], `One more day: until ${newReturn}.`);
    assert.equal(hostVars['Extension.PaymentDetails'][0].includes('Service Fee'), true);
    assert.equal(hostVars['Renter.RequestMessage'][0], 'One more day please');
  });

  it('adds the late extension fee and its processing fee only for the guest', () => {
    const guestVars = extensionApprovedGuestEmailVars(ctx, lateExt, ORIGIN);
    const hostVars = extensionApprovedHostEmailVars(ctx, lateExt, ORIGIN);
    assert.equal(guestVars['Extension.LateFee'][0], `$${latePricing.lateExtensionFee.toFixed(2)}`);
    assert.equal(guestVars['Extension.LateProcessing'][0], `$${latePricing.lateExtensionProcessing.toFixed(2)}`);
    assert.equal(guestVars['Booking.GuestPayTotal'][0], `$${latePricing.grandTotal.toFixed(2)}`);
    assert.equal(hostVars['Extension.LateFee'][0], `$${latePricing.lateExtensionFee.toFixed(2)}`);
    assert.equal(hostVars['Booking.HostRecieveTotal'][0], `$${latePricing.hostReceiveTotal.toFixed(2)}`);
    assert.equal(guestVars['Extension.TotalLabel'][0], 'Charged to Visa •••• 4242');
    assert.match(guestVars['Extension.GuestPreheader'][0], /only charged if they accept/);
  });

  it('tells the guest to return by the original time, after the policy grace period', () => {
    const denied = extensionDeniedGuestEmailVars(ctx, ext, ORIGIN);
    assert.equal(denied['Policy.GraceLabel'][0], POLICY_COPY.graceAdjective);
    const original = `${formatZonedWeekdayDate(END, 'America/Winnipeg')} at ${formatZonedClock(END, 'America/Winnipeg')}`;
    assert.equal(denied['Extension.OriginalReturn'][0], original);
    assert.match(denied['Url.ReturnDirections'][0], /google\.com\/maps\/dir/);
    assert.match(denied['Url.FindARide'][0], /\/find-your-car$/);
    const current = `${formatZonedWeekdayDate(END, 'America/Winnipeg')} · ${formatZonedClock(END, 'America/Winnipeg')}`;
    assert.equal(extensionDeniedHostEmailVars(ctx, ext, ORIGIN)['Extension.CurrentReturnLabel'][0], current);
  });
});
