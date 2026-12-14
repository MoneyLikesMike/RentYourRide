import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  afterTripChargesBody,
  lateChargeReceiptBody,
  returnNoticeBody,
  extensionApprovedBody,
  extensionDeclinedBody,
  hostCancelledBody,
  inspectionReadyBody,
  guestNoShowBody,
  payoutSetupBody,
  pushWhen,
  returnSoonBody,
} from './trip-push-copy';

const END = Date.parse('2026-12-06T03:30:00.000Z');

describe('trip push copy', () => {
  it('names the host, guest, ride, and amount', () => {
    const when = pushWhen(END, 'America/Winnipeg');
    assert.equal(when, 'Sat, Dec 5, 10:30 PM');
    assert.equal(afterTripChargesBody('Section', 3300), 'Section added $33.00 in after-trip charges');
    assert.equal(
      extensionApprovedBody('Section', when),
      'Section approved: your trip now ends Sat, Dec 5, 10:30 PM',
    );
    assert.equal(
      extensionDeclinedBody('Section', when),
      "Section can't extend this time. Return by Sat, Dec 5, 10:30 PM",
    );
    assert.equal(
      hostCancelledBody('Section', 'Section 3 QA Ride'),
      "Section had to cancel your Section 3 QA Ride trip. You'll get a full refund",
    );
    assert.equal(
      returnSoonBody(END, 'America/Winnipeg'),
      "Your trip ends at 10:30 PM. Start your return when you're there",
    );
    assert.equal(
      inspectionReadyBody('Michael', 'Section 3 QA Ride'),
      'Michael returned your Section 3 QA Ride. Anything to charge?',
    );
    assert.equal(
      payoutSetupBody('Michael', 3000),
      "Finish payout setup to receive $30.00 from Michael's trip",
    );
    assert.equal(
      guestNoShowBody(6500),
      "You didn't show up for this trip. You were charged $65.00, the same as a late cancellation. Were you there? Message us within 24 hours and we'll look into it.",
    );
  });
});

describe('return notices', () => {
  it('use the shared policy wording', () => {
    assert.match(returnNoticeBody('reminder2h'), /2 hours/);
    assert.match(returnNoticeBody('reminder30m'), /30 minutes/);
    assert.match(returnNoticeBody('lateGuest'), /30-minute grace period has ended/);
    assert.match(returnNoticeBody('lateHost'), /switch|automatically/);
    assert.match(returnNoticeBody('followUpGuest'), /2 hours late/);
    assert.equal(
      lateChargeReceiptBody(4125),
      'We charged your saved payment method for the late return of your trip. $41.25.',
    );
  });
});
