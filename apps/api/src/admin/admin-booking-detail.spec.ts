import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildBookingTimeline,
  chargeKeyLabel,
  fuelDifferenceLabel,
  formatCardLabel,
  formatKm,
  notifyChannelLabel,
  pickReadings,
  readingsPayload,
  toEpochMs,
} from './admin-booking-detail';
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
});
