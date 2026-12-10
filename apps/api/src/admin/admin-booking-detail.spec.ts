import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBookingTimeline,
  chargeKeyLabel,
  fuelDifferenceLabel,
  formatCardLabel,
  formatKm,
  guestPaidSplit,
  hostPayoutPlainLabel,
  hostPayoutSlices,
  notifyChannelLabel,
  pickReadings,
  readingsPayload,
  toEpochMs,
} from './admin-booking-detail';
import { rideDisplayName } from './admin.mapper';
import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';

function bookingStub(overrides: Partial<BookingEntity> = {}): BookingEntity {
  return {
    id: 'cfe5d4f7-0000-4000-8000-000000000001',
    createdAt: new Date('2026-11-01T15:00:00.000Z'),
    updatedAt: new Date('2026-11-05T20:00:00.000Z'),
    status: 'completed',
    instantBooking: false,
    ...overrides,
  } as BookingEntity;
}

describe('admin booking detail helpers', () => {
  it('reads guest readings first, then host', () => {
    const life = {
      guestCheckInReadings: { odometerKm: 20000, fuel: 'F', at: 1 },
      hostCheckInReadings: { odometerKm: 19990, fuel: '7/8', at: 2 },
      guestReturnReadings: { odometerKm: 20110, fuel: '1/2', at: 3 },
      hostReturnReadings: { odometerKm: 20105, fuel: '1/2', at: 4 },
    };
    const checkIn = pickReadings(life, 'checkIn');
    const ret = pickReadings(life, 'return');
    assert.equal(checkIn.primary?.odometerKm, 20000);
    assert.equal(ret.primary?.odometerKm, 20110);
    assert.ok(checkIn.guest);
    assert.ok(checkIn.host);
    const payload = readingsPayload(life);
    assert.equal(payload.difference.km.checkInLabel, '20,000 km');
    assert.equal(payload.difference.fuel.label, '½ tank less');
  });

  it('formats fuel difference and km labels', () => {
    assert.equal(fuelDifferenceLabel('F', '1/2'), '½ tank less');
    assert.equal(fuelDifferenceLabel('1/4', '3/4'), '½ tank more');
    assert.equal(formatKm(20000), '20,000 km');
    assert.equal(toEpochMs('1733126400000'), 1733126400000);
    assert.equal(toEpochMs(1733126400000), 1733126400000);
  });

  it('builds a real lifecycle timeline with app keys', () => {
    const lifecycle = {
      hostAcceptedAt: Date.parse('2026-11-01T16:00:00.000Z'),
      paymentCapturedAt: Date.parse('2026-11-01T16:05:00.000Z'),
      hostAgreementSignedAt: Date.parse('2026-11-01T17:00:00.000Z'),
      guestAgreementSignedAt: Date.parse('2026-11-01T17:30:00.000Z'),
      hostCheckedInAt: Date.parse('2026-11-02T14:00:00.000Z'),
      guestCheckedInAt: Date.parse('2026-11-02T14:15:00.000Z'),
      tripStartedAt: Date.parse('2026-11-02T14:20:00.000Z'),
      guestEndedAt: Date.parse('2026-11-04T18:00:00.000Z'),
      hostReturnEndedAt: Date.parse('2026-11-04T18:30:00.000Z'),
      hostCheckoutTripEndedAt: Date.parse('2026-11-04T19:00:00.000Z'),
      afterTripCharges: {
        status: 'charged',
        guestCents: 5500,
        chargedAt: Date.parse('2026-11-04T20:00:00.000Z'),
      },
      completedAt: Date.parse('2026-11-04T20:05:00.000Z'),
      hostTransferredAt: Date.parse('2026-11-05T12:00:00.000Z'),
      // Must not become timeline events:
      guestReturnedAt: Date.parse('2026-11-04T18:01:00.000Z'),
      guestCheckedOutAt: Date.parse('2026-11-04T18:02:00.000Z'),
      returnedAt: Date.parse('2026-11-04T18:03:00.000Z'),
    };
    const extensions = [
      {
        id: 'ext-1',
        status: 'approved',
        createdAt: new Date('2026-11-03T12:00:00.000Z'),
      } as BookingExtensionEntity,
    ];
    const events = buildBookingTimeline(lifecycle, bookingStub(), extensions);
    const labels = events.map((e) => e.label);
    assert.deepEqual(
      labels.filter((l) =>
        [
          'Requested',
          'Accepted',
          'Payment captured',
          'Trip started',
          'Guest ended trip',
          'Host return',
          'Trip ended',
          'Charges sent $55.00',
          'Payout sent',
        ].includes(l),
      ).length >= 8,
      true,
    );
    assert.ok(labels.includes('Trip started'));
    assert.ok(labels.includes('Guest ended trip'));
    assert.ok(labels.includes('Host return'));
    assert.ok(labels.includes('Trip ended'));
    assert.ok(labels.includes('Charges sent $55.00'));
    assert.ok(!labels.includes('Inspection'));
    assert.ok(!labels.includes('Return'));
    assert.equal(
      events.find((e) => e.key === 'trip_ended')?.label,
      'Trip ended',
    );
    assert.equal(
      events.find((e) => e.key === 'inspection')?.label,
      'Charges sent $55.00',
    );
  });

  it('labels no-charges inspection and cancel/decline/no-show', () => {
    const none = buildBookingTimeline(
      {
        afterTripCharges: { status: 'none', closedAt: Date.parse('2026-11-04T20:00:00.000Z') },
        declinedAt: Date.parse('2026-11-01T18:00:00.000Z'),
      },
      bookingStub({ status: 'declined' }),
    );
    assert.ok(none.some((e) => e.label === 'No charges'));
    assert.ok(none.some((e) => e.label === 'Declined'));

    const cancelled = buildBookingTimeline(
      { cancelledAt: Date.parse('2026-11-01T19:00:00.000Z') },
      bookingStub({ status: 'cancelled' }),
    );
    assert.ok(cancelled.some((e) => e.label === 'Cancelled'));

    const noShow = buildBookingTimeline(
      { noShowAt: Date.parse('2026-11-02T15:00:00.000Z') },
      bookingStub({ status: 'no_show' }),
    );
    assert.ok(noShow.some((e) => e.label === 'No-show'));
  });

  it('formats charge and notify labels', () => {
    assert.equal(chargeKeyLabel('after_trip:fuel'), 'Fuel');
    assert.equal(chargeKeyLabel('after_trip:late_return+cleaning'), 'Late return + Cleaning');
    assert.equal(notifyChannelLabel('inbox'), 'In-app');
    assert.equal(notifyChannelLabel('sms'), 'SMS');
    assert.equal(formatCardLabel({ brand: 'visa', last4: '0341' }), 'Visa •••• 0341');
  });

  it('fills 72A8-style timeline from readings and photo URL timestamps', () => {
    // Real bedev RYR-72A8 shape: photos/readings exist, but lifecycle lacks
    // hostCheckedInAt / guestCheckedInAt / tripStartedAt / guestEndedAt.
    const lifecycle = {
      acceptedAt: 1796616000000,
      paymentCapturedAt: 1796616100000,
      guestAgreementSignedAt: 1796616200000,
      hostCheckInReadings: { at: 1796616370582, odometerKm: 48200, fuel: 'F' },
      guestCheckInReadings: { at: 1796616630327, odometerKm: 48230, fuel: 'F' },
      hostCheckInPhotos: [
        'https://bedev.rentyourride.ca/v1/uploads/condition/1796616362374-a.jpg',
      ],
      guestCheckInPhotos: [
        'https://bedev.rentyourride.ca/v1/uploads/condition/1796616614359-b.jpg',
      ],
      guestReturnReadings: { at: 1796618911877, odometerKm: 48420, fuel: '1/2' },
      guestReturnPhotos: [
        'https://bedev.rentyourride.ca/v1/uploads/condition/1796618903320-c.jpg',
      ],
      guestCheckedOutAt: 1796618916928,
      hostCheckoutTripEndedAt: 1796655204032,
      hostPayoutStatus: 'pending',
      hostNextPayoutRetryAt: 1796828400743,
    };
    const events = buildBookingTimeline(
      lifecycle,
      bookingStub({
        id: '72a8e980-50dd-4bc5-a775-dad14e1d6a39',
        createdAt: new Date(1796615000000),
      }),
    );
    const byKey = Object.fromEntries(events.map((e) => [e.key, e.label]));
    assert.equal(byKey.host_check_in, 'Host check-in');
    assert.equal(byKey.guest_check_in, 'Guest check-in');
    assert.equal(byKey.trip_started, 'Trip started');
    assert.equal(byKey.guest_ended, 'Guest ended trip');
    assert.equal(byKey.trip_ended, 'Trip ended');
    assert.ok(events.find((e) => e.key === 'host_check_in')?.at);
    assert.ok(events.find((e) => e.key === 'guest_ended')?.at);
  });

  it('flags return odometer lower than check-in', () => {
    const payload = readingsPayload({
      guestCheckInReadings: { odometerKm: 51002, fuel: '1/2', at: 1 },
      guestReturnReadings: { odometerKm: 48420, fuel: '1/4', at: 2 },
    });
    assert.equal(payload.difference.km.returnLower, true);
    assert.equal(payload.difference.km.warning, 'Return reading is lower — check');
    assert.equal(payload.difference.km.deltaLabel, '-2,582 km');
  });

  it('guest paid lines always sum to the total (RYR-72A8 shape)', () => {
    // Original: $58 × 2 = $116, trip fee $11.60, credits −$25 = $102.60
    // Extension: $58 × 1 = $58, trip fee $5.80 = $63.80
    // Total $166.40
    const split = guestPaidSplit(
      {
        pricePerDay: 58,
        tripDays: 3,
        tripFee: 17.4,
        extensionTotal: 63.8,
        grandTotal: 166.4,
        creditsApplied: 25,
      },
      { extensionDays: 1, creditsDollars: 25 },
    );
    assert.equal(split.hasExtension, true);
    assert.equal(split.lines.length, 2);
    assert.equal(split.lines[0]!.label, 'Original trip');
    assert.equal(split.lines[0]!.total, 102.6);
    assert.equal(split.lines[1]!.label, 'Extension');
    assert.equal(split.lines[1]!.total, 63.8);
    assert.equal(split.linesSum, 166.4);
    assert.equal(split.grandTotal, 166.4);
    assert.equal(
      Math.round(split.lines.reduce((s, l) => s + l.total, 0) * 100) / 100,
      split.grandTotal,
    );
    assert.match(split.lines[0]!.summary, /\$58\.00 × 2 = \$116\.00/);
    assert.match(split.lines[0]!.summary, /trip fee \$11\.60/);
    assert.match(split.lines[0]!.summary, /credits −\$25\.00/);
    assert.match(split.lines[0]!.summary, /=\ \$102\.60/);
    assert.match(split.lines[1]!.summary, /\$58\.00 × 1 = \$58\.00/);
    assert.match(split.lines[1]!.summary, /trip fee \$5\.80/);
    assert.match(split.lines[1]!.summary, /=\ \$63\.80/);
  });

  it('keeps SUV acronym casing and plain payout wording', () => {
    assert.equal(
      rideDisplayName({ title: 'Section 3 QA Ride', vehicleType: 'SUV' }),
      'Section 3 QA Ride (SUV)',
    );
    assert.equal(
      rideDisplayName({ title: 'Section 3 QA Ride (Suv)', vehicleType: null }),
      'Section 3 QA Ride (SUV)',
    );
    assert.match(
      hostPayoutPlainLabel({
        kind: 'trip',
        status: 'pending',
        nextRetryAt: Date.parse('2026-12-09T18:00:00.000Z'),
      }),
      /Trip payout failed — retrying/,
    );
    assert.match(
      hostPayoutPlainLabel({
        kind: 'charges',
        status: 'pending',
        nextRetryAt: Date.parse('2026-12-09T18:00:00.000Z'),
      }),
      /Charges payout failed — retrying/,
    );
    assert.match(
      hostPayoutPlainLabel({
        status: 'paid',
        transferredAt: Date.parse('2026-12-04T18:00:00.000Z'),
        transferId: 'tr_123',
      }),
      /Paid .* · tr_123/,
    );
  });

  it('splits RYR-72A8 trip vs after-trip when hostTransferId is the charges transfer', () => {
    const { slices, summaryLabel } = hostPayoutSlices({
      tripAmountCents: 13050,
      lifecycle: {
        hostPayoutStatus: 'pending',
        hostTransferId: 'tr_3Uk3I6BeaPQAEbXm0after',
        hostTransferredAt: Date.parse('2026-12-07T21:00:00.000Z'),
        hostPayoutParts: [
          {
            n: 1,
            kind: 'final',
            amountCents: 13050,
            transferId: null,
            sentAt: null,
          },
        ],
        afterTripCharges: {
          status: 'charged',
          hostCents: 19000,
          transferId: 'tr_3Uk3I6BeaPQAEbXm0after',
          transferredAt: Date.parse('2026-12-07T21:00:00.000Z'),
        },
      },
      extensions: [
        {
          id: 'ext-72a8',
          hostPayoutStatus: 'scheduled',
          hostPayoutCents: 4350,
          hostTransferId: null,
        },
      ],
    });
    assert.equal(slices.length, 3);
    assert.equal(slices[0]!.kind, 'trip');
    assert.equal(slices[0]!.amountCents, 13050);
    assert.equal(slices[0]!.transferId, null);
    assert.equal(slices[1]!.kind, 'charges');
    assert.equal(slices[1]!.amountCents, 19000);
    assert.equal(slices[1]!.transferId, 'tr_3Uk3I6BeaPQAEbXm0after');
    assert.equal(slices[2]!.kind, 'extension');
    assert.equal(slices[2]!.amountCents, 4350);
    assert.match(summaryLabel, /Trip \$130\.50/);
    assert.match(summaryLabel, /After-trip charges \$190\.00/);
    assert.match(summaryLabel, /Extension \$43\.50/);
  });

  it('shows hostPayoutAdjustments under Host payout (F542 $95 GLC)', () => {
    const { slices, summaryLabel } = hostPayoutSlices({
      tripAmountCents: 40500,
      lifecycle: {
        hostPayoutStatus: 'paid',
        hostTransferId: 'tr_3URLJPBeaPQAEbXm1Xej6R0u',
        hostTransferredAt: Date.parse('2026-10-17T20:08:20.000Z'),
        hostPayoutParts: [
          {
            n: 1,
            kind: 'final',
            amountCents: 40500,
            transferId: 'tr_3URLJPBeaPQAEbXm1Xej6R0u',
            sentAt: Date.parse('2026-10-17T20:08:20.000Z'),
          },
        ],
        hostPayoutAdjustments: [
          {
            transferId: 'tr_3URLJPBeaPQAEbXm17DnkaSe',
            amountCents: 9500,
            createdAt: Date.parse('2026-10-18T00:49:13.000Z'),
            note: 'additional_adjustment',
            description: 'RentYourRide host payout adjustment · GLC +CA$95',
            priorTransferId: 'tr_3URLJPBeaPQAEbXm1Xej6R0u',
          },
        ],
      },
    });
    assert.equal(slices.length, 2);
    assert.equal(slices[0]!.kind, 'trip');
    assert.equal(slices[0]!.amountCents, 40500);
    assert.equal(slices[0]!.transferId, 'tr_3URLJPBeaPQAEbXm1Xej6R0u');
    assert.equal(slices[1]!.kind, 'adjustment');
    assert.equal(slices[1]!.label, 'Adjustment');
    assert.equal(slices[1]!.amountCents, 9500);
    assert.equal(slices[1]!.transferId, 'tr_3URLJPBeaPQAEbXm17DnkaSe');
    assert.match(String(slices[1]!.note), /GLC \+CA\$95/);
    assert.match(summaryLabel, /Trip \$405\.00/);
    assert.match(summaryLabel, /Adjustment \$95\.00/);
    assert.match(summaryLabel, /=\ \$500\.00/);
  });
});
