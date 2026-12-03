import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  afterTripWindowOpen,
  bookingNeedsPaymentMethod,
  bookingsNeedingPaymentMethod,
  paymentMethodIdOf,
  pickNewestOtherDefault,
  tripLabelForBooking,
} from './payment-method-rules';

const PM = 'pm_visa4242';
const OTHER = 'pm_mc5454';

describe('payment-method-rules', () => {
  it('reads pm_ id from selected_payment_method', () => {
    assert.equal(paymentMethodIdOf({ id: 'b1', status: 'active', selectedPaymentMethod: { id: PM } }), PM);
    assert.equal(paymentMethodIdOf({ id: 'b1', status: 'active', selectedPaymentMethod: { id: 'card_x' } }), null);
  });

  it('holds card for pending/confirmed/active statuses', () => {
    for (const status of ['pending_host', 'confirmed', 'active', 'extended', 'checkout_pending']) {
      assert.equal(
        bookingNeedsPaymentMethod(
          { id: 'b', status, selectedPaymentMethod: { id: PM } },
          PM,
        ),
        true,
        status,
      );
    }
    assert.equal(
      bookingNeedsPaymentMethod(
        { id: 'b', status: 'cancelled', selectedPaymentMethod: { id: PM } },
        PM,
      ),
      false,
    );
  });

  it('holds card during after-trip window on completed trips', () => {
    const now = Date.UTC(2026, 11, 3, 12);
    const start = now - 2 * 60 * 60 * 1000;
    assert.equal(
      bookingNeedsPaymentMethod(
        {
          id: 'b',
          status: 'completed',
          selectedPaymentMethod: { id: PM },
          lifecycle: { hostCheckoutTripEndedAt: start },
        },
        PM,
        now,
      ),
      true,
    );
    assert.equal(
      afterTripWindowOpen(
        {
          id: 'b',
          status: 'completed',
          lifecycle: { hostCheckoutTripEndedAt: now - 25 * 60 * 60 * 1000 },
        },
        now,
      ),
      false,
    );
    assert.equal(
      bookingNeedsPaymentMethod(
        {
          id: 'b',
          status: 'completed',
          selectedPaymentMethod: { id: PM },
          lifecycle: {
            hostCheckoutTripEndedAt: start,
            afterTripCharges: { status: 'charged' },
          },
        },
        PM,
        now,
      ),
      false,
    );
  });

  it('ignores bookings on a different card', () => {
    assert.equal(
      bookingsNeedingPaymentMethod(
        [{ id: 'b', status: 'active', selectedPaymentMethod: { id: OTHER } }],
        PM,
      ).length,
      0,
    );
  });

  it('picks newest other card as default', () => {
    const next = pickNewestOtherDefault(
      [
        { id: PM, brand: 'visa', last4: '4242', created: 100 },
        { id: OTHER, brand: 'mastercard', last4: '5454', created: 200 },
        { id: 'pm_old', brand: 'visa', last4: '1111', created: 50 },
      ],
      PM,
    );
    assert.equal(next?.id, OTHER);
    assert.equal(pickNewestOtherDefault([{ id: PM, created: 1 }], PM), null);
  });

  it('builds a trip label for 02e copy', () => {
    const label = tripLabelForBooking({
      id: 'b',
      status: 'active',
      listingSnapshot: { year: 2017, make: 'Ford', model: 'Escape' },
      bookingDates: {
        start: Date.UTC(2026, 11, 4),
        end: Date.UTC(2026, 11, 6),
      },
    });
    assert.match(label, /Dec 4/);
    assert.match(label, /2017 Ford Escape/);
  });
});
