import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FREE_CANCEL_LEAD_HOURS, previewCancelRefund } from '../bookings/cancellation-policy';
import type { BookingEntity } from '../entities/booking.entity';
import type { UserEntity } from '../entities/user.entity';
import { BookingNotificationContext } from './booking-context';
import { assertSendCovers } from './email-v2-test-utils';
import {
  approvedGuestEmailVars,
  approvedHostEmailVars,
  cancelEmailMoney,
  deniedGuestEmailVars,
  deniedHostEmailVars,
  expiredGuestEmailVars,
  expiredHostEmailVars,
  guestCancelledEmailVars,
  guestCancelledHostEmailVars,
  hostCancelPayoutNote,
  hostCancelledGuestEmailVars,
  paymentCardLabel,
  replyWindowFromBooking,
  replyWindowPhrase,
  requestGuestEmailVars,
  requestHostEmailVars,
  showHostCancelPayout,
} from './email-vars-booking';
import { TemplateName } from './template-names';

const HOUR = 60 * 60 * 1000;
const ORIGIN = 'https://fedev.rentyourride.ca';
const created = Date.UTC(2026, 11, 1, 15, 0);
const pickup = Date.UTC(2026, 11, 9, 16, 0);
const dropoff = Date.UTC(2026, 11, 10, 20, 30);

const pricing = {
  tripDays: 2,
  pricePerDay: 58,
  baseTripSubtotal: 116,
  discountedTripSubtotal: 116,
  unlimitedKmFee: 15,
  subtotal: 131,
  tripFee: 13.1,
  grandTotal: 144.1,
};

function makeCtx(patch: Record<string, unknown> = {}): BookingNotificationContext {
  const booking = {
    id: '4821abcd-0000-0000-0000-000000000000',
    status: 'pending_host',
    listingId: 'listing-1',
    instantBooking: false,
    pickupAddress: '123 Example St, Winnipeg',
    selectedPaymentMethod: { brand: 'visa', last4: '4242' },
    replyDeadline: new Date(created + 8 * HOUR),
    createdAt: new Date(created),
    lifecycle: { sentToHostAt: created, hostReplyDeadline: created + 8 * HOUR },
    bookingDates: {
      start: pickup,
      end: dropoff,
      startTime: '10:00 AM',
      endTime: '2:30 PM',
      timeZone: 'America/Winnipeg',
    },
    pricing,
    listingSnapshot: { title: '2017 Ford Escape', coverImageUri: 'https://example.com/car.jpg' },
    introMessage: '',
    ...patch,
  } as unknown as BookingEntity;
  return new BookingNotificationContext(
    booking,
    { firstName: 'Amara' } as UserEntity,
    { firstName: 'Dana', phone: '2045550100' } as UserEntity,
  );
}

const freePreview = () =>
  previewCancelRefund({
    status: 'confirmed',
    cancelledBy: 'guest',
    nowMs: pickup - 48 * HOUR,
    startMs: pickup,
    createdAtMs: created,
    pricing,
    chargedCents: 14410,
  });

describe('reply window', () => {
  it('says 8 hours for the normal host reply window', () => {
    assert.equal(replyWindowPhrase(8 * HOUR), '8 hours');
    assert.equal(replyWindowFromBooking(makeCtx().booking), '8 hours');
  });

  it('uses minutes when pickup cuts the window short', () => {
    assert.equal(replyWindowPhrase(45 * 60 * 1000), '45 minutes');
    const ctx = makeCtx({
      replyDeadline: new Date(created + 45 * 60 * 1000),
      lifecycle: { sentToHostAt: created, hostReplyDeadline: created + 45 * 60 * 1000 },
    });
    assert.equal(replyWindowFromBooking(ctx.booking), '45 minutes');
  });

  it('is empty when the booking has no deadline', () => {
    assert.equal(replyWindowPhrase(0), '');
    const ctx = makeCtx({ replyDeadline: null, lifecycle: {} });
    assert.equal(requestGuestEmailVars(ctx, ORIGIN)['Booking.ReplyWindow'][0], '');
  });
});

describe('card label', () => {
  it('uses brand and last 4, including a wallet', () => {
    assert.equal(paymentCardLabel({ brand: 'visa', last4: '4242' }), 'Visa •••• 4242');
    assert.equal(
      paymentCardLabel({ brand: 'visa', last4: '4242', walletType: 'apple_pay' }),
      'Apple Pay · Visa •••• 4242',
    );
  });

  it('drops a missing card and the 0000 placeholder', () => {
    assert.equal(paymentCardLabel(null), '');
    assert.equal(paymentCardLabel({ brand: 'card', last4: '0000' }), '');
    const ctx = makeCtx({ selectedPaymentMethod: null });
    assert.equal(approvedGuestEmailVars(ctx, ORIGIN)['Booking.ChargeTotalLabel'][0], 'Total');
  });

  it('labels the confirmed-guest total with the real card', () => {
    assert.equal(
      approvedGuestEmailVars(makeCtx({ status: 'confirmed' }), ORIGIN)['Booking.ChargeTotalLabel'][0],
      'Charged to Visa •••• 4242',
    );
  });
});

describe('address visibility', () => {
  it('shows the pick-up address to a guest who has requested the trip', () => {
    assert.equal(requestGuestEmailVars(makeCtx(), ORIGIN)['Booking.PickupAddress'][0], '123 Example St, Winnipeg');
  });

  it('hides the pick-up address once the request is declined', () => {
    assert.equal(deniedGuestEmailVars(makeCtx({ status: 'declined' }), ORIGIN)['Booking.PickupAddress'][0], '');
  });

  it('always shows the address to the host', () => {
    assert.equal(
      deniedHostEmailVars(makeCtx({ status: 'declined' }), ORIGIN)['Booking.PickupAddress'][0],
      '123 Example St, Winnipeg',
    );
  });
});

describe('cancellation money', () => {
  it('uses the free-cancel preview: full refund and the 24h payout note', () => {
    const money = cancelEmailMoney(freePreview());
    assert.equal(money.kind, 'free');
    assert.equal(money.refundCents, 14410);
    assert.equal(money.keptCents, 0);
    assert.equal(hostCancelPayoutNote(money), 'cancelled more than 24 h ahead');
    const vars = guestCancelledHostEmailVars(makeCtx({ status: 'cancelled' }), ORIGIN, money);
    assert.equal(vars['Booking.HostPayout'][0], '$0.00');
    assert.equal(vars['Booking.HostPayoutNote'][0], 'cancelled more than 24 h ahead');
    assert.equal(vars['Booking.ShowHostPayout'][0], 'yes');
  });

  it('the host payout row follows the cancellation policy for every kind of cancel', () => {
    const base = { cancelledBy: 'guest' as const, startMs: pickup, createdAtMs: created, pricing, daySpan: 2, chargedCents: 14410 };
    const labelFor = (opts: Partial<Parameters<typeof previewCancelRefund>[0]> & { status: string; nowMs: number }) => {
      const preview = previewCancelRefund({ ...base, ...opts });
      const vars = guestCancelledHostEmailVars(makeCtx({ status: 'cancelled' }), ORIGIN, cancelEmailMoney(preview));
      return { preview, label: vars['Booking.HostPayoutLabel'][0], show: vars['Booking.ShowHostPayout'][0] };
    };
    // Free because pickup is more than the policy's lead time away: $0.00 with the note, the hours from the policy.
    const lead = labelFor({ status: 'confirmed', nowMs: pickup - (FREE_CANCEL_LEAD_HOURS + 1) * HOUR });
    assert.equal(lead.preview.freeBasis, 'lead_time');
    assert.equal(lead.label, `$0.00 (cancelled more than ${FREE_CANCEL_LEAD_HOURS} h ahead)`);
    // Free for another reason (pending request): the amount, but no 24 h claim.
    const pending = labelFor({ status: 'pending_host', nowMs: pickup - 2 * HOUR });
    assert.equal(pending.preview.freeBasis, 'pending_request');
    assert.equal(pending.label, '$0.00');
    // Late: the host's share is the policy's hostCents, no note.
    const late = labelFor({ status: 'confirmed', nowMs: pickup - 2 * HOUR });
    assert.equal(late.preview.kind, 'late');
    assert.ok(late.preview.hostCents > 0);
    assert.equal(late.label, `$${(late.preview.hostCents / 100).toFixed(2)}`);
    // During the trip the payout may already have moved: the row is hidden.
    assert.equal(labelFor({ status: 'active', nowMs: pickup + HOUR }).show, '');
  });

  it('keeps a late cancellation fee and does not claim the 24h note', () => {
    const preview = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: pickup - 2 * HOUR,
      startMs: pickup,
      createdAtMs: created,
      pricing,
      daySpan: 2,
      chargedCents: 14410,
    });
    const money = cancelEmailMoney(preview);
    assert.equal(money.kind, 'late');
    assert.ok(money.keptCents > 0);
    assert.equal(money.refundCents, 14410 - money.keptCents);
    assert.equal(hostCancelPayoutNote(money), '');
    const failed = cancelEmailMoney(preview, { refundCents: 0, hostCents: 0, chargeFailed: true });
    assert.equal(failed.refundCents, 0);
    assert.equal(failed.chargeFailed, true);
    const guest = guestCancelledEmailVars(makeCtx({ status: 'cancelled' }), ORIGIN, failed);
    assert.equal(guest['Booking.HasRefund'][0], '');
    assert.equal(guest['Booking.ChargeFailed'][0], 'yes');
    assert.equal(guest['Booking.RefundTotalLabel'][0], 'Refund to Visa •••• 4242');
  });

  it('host cancel is a full refund of what was charged', () => {
    const preview = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'host',
      nowMs: pickup - 2 * HOUR,
      startMs: pickup,
      createdAtMs: created,
      pricing,
      chargedCents: 14410,
    });
    const money = cancelEmailMoney(preview);
    assert.equal(money.kind, 'host_full');
    assert.equal(money.refundCents, 14410);
    const vars = hostCancelledGuestEmailVars(makeCtx({ status: 'cancelled' }), ORIGIN, money);
    assert.equal(vars['Booking.RefundAmount'][0], '$144.10');
    assert.equal(vars['Booking.FullRefundLabel'][0], 'Full refund to Visa •••• 4242');
    assert.equal(vars['Booking.PaidAmount'][0], '$144.10');
  });

  it('hides the host payout row during the trip', () => {
    const preview = previewCancelRefund({
      status: 'active',
      cancelledBy: 'guest',
      nowMs: pickup + HOUR,
      startMs: pickup,
      createdAtMs: created,
      pricing,
      chargedCents: 14410,
    });
    const money = cancelEmailMoney(preview);
    assert.equal(showHostCancelPayout(money), false);
    const vars = guestCancelledHostEmailVars(makeCtx({ status: 'cancelled' }), ORIGIN, money);
    assert.equal(vars['Booking.ShowHostPayout'][0], '');
  });
});

describe('booking emails are covered by the send vars', () => {
  const ctx = makeCtx();
  const confirmed = makeCtx({ status: 'confirmed' });
  const declined = makeCtx({ status: 'declined' });
  const cancelled = makeCtx({ status: 'cancelled' });
  const money = cancelEmailMoney(freePreview());
  const cases: Array<[TemplateName, () => ReturnType<typeof requestGuestEmailVars>]> = [
    [TemplateName.YouSentAReservationRequest, () => requestGuestEmailVars(ctx, ORIGIN)],
    [TemplateName.BookingRequest, () => requestHostEmailVars(ctx, ORIGIN)],
    [TemplateName.BookingRequestConfirmedGuest, () => approvedGuestEmailVars(confirmed, ORIGIN)],
    [TemplateName.ConfirmedBookingRequestHost, () => approvedHostEmailVars(confirmed, ORIGIN)],
    [TemplateName.YourBookingRequestWasDenied, () => deniedGuestEmailVars(declined, ORIGIN)],
    [TemplateName.YouDeniedABookingRequest, () => deniedHostEmailVars(declined, ORIGIN)],
    [TemplateName.BookingRequestExpiredGuest, () => expiredGuestEmailVars(cancelled, ORIGIN)],
    [TemplateName.BookingRequestExpiredHost, () => expiredHostEmailVars(cancelled, ORIGIN)],
    [TemplateName.YouCancelledYourTripGuest, () => guestCancelledEmailVars(cancelled, ORIGIN, money)],
    [TemplateName.HostCancelledYourTripGuest, () => hostCancelledGuestEmailVars(cancelled, ORIGIN, money)],
    [TemplateName.GuestCancelledTripHost, () => guestCancelledHostEmailVars(cancelled, ORIGIN, money)],
  ];
  for (const [name, build] of cases) {
    it(name, async () => {
      const vars = build();
      assert.equal(typeof vars['Booking.ReplyWindow']?.[0], 'string');
      await assertSendCovers(name, vars);
    });
  }

  it('does not put a fixed 24 hour claim in the request vars', () => {
    assert.equal(requestGuestEmailVars(ctx, ORIGIN)['Booking.ReplyWindow'][0], '8 hours');
    assert.equal(requestHostEmailVars(ctx, ORIGIN)['Booking.ReplyWindow'][0], '8 hours');
    assert.equal(approvedGuestEmailVars(confirmed, ORIGIN)['Booking.InstantBook'][0], '');
    assert.equal(
      approvedGuestEmailVars(makeCtx({ status: 'confirmed', instantBooking: true }), ORIGIN)['Booking.InstantBook'][0],
      'yes',
    );
  });
});
