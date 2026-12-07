import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canFinishHostCheckIn,
  hostCheckInLocked,
  hostPhotosBlockedReason,
  hostReturnLocked,
  hostSkippedCheckIn,
  photoPairs,
} from './hostTripPhotos.js';

const H = 60 * 60 * 1000;
const start = Date.parse('2026-12-07T16:00:00Z');
const trip = (extra = {}) => ({ status: 'active', bookingDates: { start, end: start + 48 * H }, ...extra });

describe('host trip photos', () => {
  it('a legacy host signature does not lock the host check-in', () => {
    const b = trip({ hostAgreementSignedAt: start - H, hostRentalAgreementSignedAt: start - H });
    assert.equal(hostCheckInLocked(b), false);
    assert.equal(hostPhotosBlockedReason(b, 'hostCheckIn'), '');
    assert.equal(canFinishHostCheckIn(b, start + H), true);
  });

  it('saved host readings or a finished trip lock the check-in', () => {
    assert.equal(hostCheckInLocked(trip({ hostCheckInReadings: { fuel: '1/2', odometerKm: 1 } })), true);
    assert.equal(hostPhotosBlockedReason(trip({ hostCheckInReadings: { fuel: '1/2' } }), 'hostCheckIn'), 'Your check-in photos and readings are already saved.');
    for (const status of ['checkout_pending', 'completed', 'cancelled']) {
      assert.equal(hostCheckInLocked(trip({ status })), true, status);
    }
  });

  it('Finish check-in shows only within 2 hours of the trip starting', () => {
    assert.equal(canFinishHostCheckIn(trip(), start + 2 * H - 1), true);
    assert.equal(canFinishHostCheckIn(trip(), start + 2 * H), false);
    assert.equal(hostSkippedCheckIn(trip(), start + 2 * H), true);
    assert.equal(hostSkippedCheckIn(trip(), start + H), false);
    // A late pickup counts from when the guest actually started.
    assert.equal(canFinishHostCheckIn(trip({ guestTripStartedAt: start + 3 * H }), start + 4 * H), true);
    assert.equal(canFinishHostCheckIn(trip({ hostCheckInPhotos: ['a'] }), start + H), false);
    assert.equal(hostSkippedCheckIn(trip({ hostCheckInPhotos: ['a'] }), start + 5 * H), false);
  });

  it('host return locks once the host has closed the trip', () => {
    assert.equal(hostReturnLocked(trip({ status: 'checkout_pending' })), false);
    assert.equal(hostReturnLocked(trip({ status: 'checkout_pending', hostCheckoutTripEndedAt: 1 })), true);
    assert.match(hostPhotosBlockedReason(trip({ hostCheckoutTripEndedAt: 1 }), 'hostCheckout'), /already closed/);
  });

  it('pairs check-in and return photos by step and leaves the guest licence out', () => {
    const guestIn = ['f', 'd', 'r', 'p', 's', 'b', 'fuel', 'odo', 'licFront', 'licBack', 'extra'];
    const pairs = photoPairs({ guestCheckInPhotos: guestIn, guestReturnPhotos: ['F', 'D'] }, 'guest');
    assert.equal(pairs.length, 9);
    assert.deepEqual(pairs[0], { key: 'guest-0', label: 'Front', checkIn: 'f', back: 'F' });
    assert.deepEqual(pairs[7], { key: 'guest-7', label: 'Odometer', checkIn: 'odo', back: null });
    assert.equal(pairs[8].checkIn, 'extra');
    assert.ok(!pairs.some((p) => p.checkIn === 'licFront' || p.checkIn === 'licBack'));
    assert.deepEqual(photoPairs({}, 'host'), []);
  });
});
