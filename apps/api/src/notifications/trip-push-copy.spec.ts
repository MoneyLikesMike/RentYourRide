import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  afterTripChargesBody,
  returnInboxCopy,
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
    assert.match(returnNoticeBody('lateHost'), /add a late return fee when you close the trip/);
    assert.doesNotMatch(returnNoticeBody('lateHost'), /automatic|switch/);
    assert.match(returnNoticeBody('followUpGuest'), /2 hours late/);
  });
});

describe('return inbox rows', () => {
  const ctx = { returnTime: '2:30 PM', ride: '2017 Ford Escape', guestFirst: 'Amara' };
  it('match the design', () => {
    assert.deepEqual(returnInboxCopy('reminder2h', ctx), { title: 'Your trip ends in 2 hours', body: 'Return by 2:30 PM, or extend your trip.' });
    assert.deepEqual(returnInboxCopy('reminder30m', ctx), { title: 'Your trip ends in 30 minutes', body: 'Extend before 2:30 PM to avoid late fees.' });
    assert.deepEqual(returnInboxCopy('lateGuest', ctx), { title: 'Your return time has passed', body: 'Return the Escape now or extend your trip. Late fees may apply.' });
    assert.deepEqual(returnInboxCopy('lateHost', ctx), {
      title: 'Amara hasn’t returned your Escape',
      body: 'The grace period has ended. You can add a late return fee when you close the trip.',
    });
  });
});
