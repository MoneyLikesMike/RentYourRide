import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hostCannotCancelTrip,
  previewCancelRefund,
  shouldRefundTravelCredit,
} from './cancellation-policy';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const pricing1day = {
  tripDays: 1,
  pricePerDay: 100,
  discountedTripSubtotal: 100,
  grandTotal: 110,
  serviceFee: 10,
};
const pricing3day = {
  tripDays: 3,
  pricePerDay: 100,
  discountedTripSubtotal: 300,
  grandTotal: 330,
  serviceFee: 30,
};
const pricingWithDelivery = {
  ...pricing3day,
  selectedDeliveryFee: 40,
  grandTotal: 370,
};
const pricingWithCredit = {
  ...pricing1day,
  travelCreditApplied: 20,
  grandTotal: 90,
};

describe('previewCancelRefund', () => {
  it('free when more than 24h before pickup', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: start - 2 * DAY,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: pricing1day,
      chargedCents: 11000,
    });
    assert.equal(p.kind, 'free');
    assert.equal(p.refundCents, 11000);
    assert.equal(p.keptGuestCents, 0);
  });

  it('free within 1-hour grace when trip starts within 24h', () => {
    const created = Date.UTC(2026, 5, 10, 10);
    const start = created + 12 * HOUR;
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: created + 30 * 60 * 1000,
      startMs: start,
      createdAtMs: created,
      pricing: pricing1day,
      chargedCents: 11000,
    });
    assert.equal(p.kind, 'free');
    assert.equal(p.refundCents, 11000);
  });

  it('late keeps half on a 1-day trip', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: start - 2 * HOUR,
      startMs: start,
      createdAtMs: start - 3 * DAY,
      pricing: pricing1day,
      chargedCents: 11000,
    });
    assert.equal(p.kind, 'late');
    assert.equal(p.keptGuestCents, 5000);
    assert.equal(p.refundCents, 6000);
    assert.equal(p.hostCents, 3750);
  });

  it('late keeps one day on a 3-day trip', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: start - 2 * HOUR,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: pricing3day,
      chargedCents: 33000,
    });
    assert.equal(p.kind, 'late');
    assert.equal(p.keptGuestCents, 10000);
    assert.equal(p.refundCents, 23000);
    assert.equal(p.hostCents, 7500);
  });

  it('late keeps half delivery fee', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: start - HOUR,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: pricingWithDelivery,
      chargedCents: 37000,
    });
    assert.equal(p.kind, 'late');
    assert.equal(p.keptGuestCents, 10000 + 2000);
    assert.equal(p.deliveryCents, 2000);
    assert.equal(p.refundCents, 37000 - 12000);
    assert.equal(p.hostCents, 7500 + 2000);
  });

  it('returns travel credit dollars even when late', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: start - HOUR,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: pricingWithCredit,
      chargedCents: 9000,
    });
    assert.equal(p.creditRefundDollars, 20);
    assert.equal(p.keptGuestCents, 5000);
    assert.equal(p.refundCents, 4000);
  });

  it('host cancel is always a full refund', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'host',
      nowMs: start - HOUR,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: pricing3day,
      chargedCents: 33000,
    });
    assert.equal(p.kind, 'host_full');
    assert.equal(p.refundCents, 33000);
    assert.equal(p.keptGuestCents, 0);
  });

  it('pending request is always free', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'pending_host',
      cancelledBy: 'guest',
      nowMs: start - HOUR,
      startMs: start,
      createdAtMs: start - 2 * HOUR,
      pricing: pricing1day,
      chargedCents: 11000,
    });
    assert.equal(p.kind, 'free');
    assert.equal(p.refundCents, 11000);
  });

  it('during the trip: no refund and no credit return', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'active',
      cancelledBy: 'guest',
      nowMs: start + DAY,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: { ...pricing3day, travelCreditApplied: 20 },
      chargedCents: 33000,
    });
    assert.equal(p.kind, 'during_trip');
    assert.equal(p.refundCents, 0);
    assert.equal(p.keptGuestCents, 33000);
    assert.equal(p.creditRefundDollars, 0);
    assert.equal(shouldRefundTravelCredit(p.kind), false);
  });

  it('refunds travel credit for free / late / host, not no-show', () => {
    assert.equal(shouldRefundTravelCredit('free'), true);
    assert.equal(shouldRefundTravelCredit('late'), true);
    assert.equal(shouldRefundTravelCredit('host_full'), true);
    assert.equal(shouldRefundTravelCredit('during_trip'), false);
    assert.equal(shouldRefundTravelCredit('no_show'), false);
  });

  it('blocks host cancel once the trip has started or transferred', () => {
    assert.equal(hostCannotCancelTrip('confirmed'), false);
    assert.equal(hostCannotCancelTrip('checkin_pending'), false);
    assert.equal(hostCannotCancelTrip('active'), true);
    assert.equal(hostCannotCancelTrip('checkout_pending'), true);
    assert.equal(hostCannotCancelTrip('extended'), true);
    assert.equal(hostCannotCancelTrip('extension_pending'), true);
    assert.equal(hostCannotCancelTrip('extension_declined'), true);
    assert.equal(hostCannotCancelTrip('confirmed', 'tr_123'), true);
  });

  it('never keeps more than was charged', () => {
    const start = Date.UTC(2026, 5, 10, 12);
    const p = previewCancelRefund({
      status: 'confirmed',
      cancelledBy: 'guest',
      nowMs: start - HOUR,
      startMs: start,
      createdAtMs: start - 7 * DAY,
      pricing: pricing3day,
      chargedCents: 3000,
    });
    assert.equal(p.keptGuestCents, 3000);
    assert.equal(p.refundCents, 0);
    assert.ok(p.hostCents <= 3000);
  });
});
