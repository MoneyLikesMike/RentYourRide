import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dispatchEventLabel, dispatchResultLabel, guestNoticeCopy } from './guest-notice-copy';

const opts = { hostFirstName: 'Dana', vehicle: '2019 Ford Escape', range: 'Dec 3 – 5' };

describe('guest notice copy', () => {
  it('confirmed: title, push and inbox line', () => {
    const c = guestNoticeCopy('booking_approved', opts);
    assert.equal(c.type, 'booking_approved');
    assert.equal(c.title, 'Trip confirmed');
    assert.match(c.pushBody, /^Dana confirmed your trip in the Escape/);
    assert.equal(c.inboxBody, 'Confirmed · Escape · Dec 3 – 5');
  });

  it('declined and expired say the guest is not charged', () => {
    assert.match(guestNoticeCopy('booking_denied', opts).pushBody, /won't be charged/);
    const expired = guestNoticeCopy('request_expired', opts);
    assert.equal(expired.title, 'Request expired');
    assert.match(expired.pushBody, /didn't reply in time/);
  });

  it('falls back when the host name is empty', () => {
    assert.match(guestNoticeCopy('booking_approved', { ...opts, hostFirstName: ' ' }).pushBody, /^Your host confirmed/);
  });

  it('labels admin rows by event and result', () => {
    assert.equal(dispatchEventLabel('booking_approved'), 'Trip confirmed (guest)');
    assert.equal(dispatchEventLabel('booking_denied'), 'Request declined (guest)');
    assert.equal(dispatchEventLabel('host_confirmed_trip_cancelled'), 'Host cancelled the trip');
    assert.equal(dispatchEventLabel('something_new'), 'something new');
    assert.equal(dispatchResultLabel('sent', null), 'Sent');
    assert.equal(dispatchResultLabel('skipped', 'no_push_token'), 'Not sent: no push token (no app install registered)');
    assert.equal(dispatchResultLabel('skipped', 'address_bounced'), 'Not sent: address bounced');
    assert.equal(dispatchResultLabel('failed', 'push_provider_error'), 'Failed: push provider error');
  });
});
