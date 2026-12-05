import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { UserEntity } from '../entities/user.entity';
import {
  HOST_REPLY_WINDOW_MS,
  hostReplyClock,
  licensePendingForSavedRequest,
  replyByLabel,
  savedRequestGate,
} from './saved-request';
import { friendlyHostReplyTime, replyDurationMs, type ReplySample } from './host-reply-time';

function guest(partial: Partial<UserEntity>): UserEntity {
  const user = new UserEntity();
  user.emailVerified = true;
  user.phoneVerified = true;
  user.licenseVerified = false;
  user.licenseVerificationStatus = '';
  Object.assign(user, partial);
  return user;
}

describe('savedRequestGate', () => {
  it('saves a request only while Didit still has the licence', () => {
    assert.equal(licensePendingForSavedRequest('pending_review'), true);
    assert.equal(licensePendingForSavedRequest('Declined'), false);
    assert.equal(savedRequestGate(guest({ licenseVerificationStatus: 'pending_review' })), 'awaiting');
    assert.equal(savedRequestGate(guest({ licenseVerificationStatus: 'in_progress' })), 'awaiting');
    assert.equal(savedRequestGate(guest({ licenseVerified: true, licenseVerificationStatus: 'approved' })), 'ready');
    assert.equal(savedRequestGate(guest({ licenseVerificationStatus: '' })), 'blocked');
    assert.equal(savedRequestGate(guest({ licenseVerificationStatus: 'declined' })), 'blocked');
    assert.equal(
      savedRequestGate(guest({ emailVerified: false, licenseVerificationStatus: 'pending_review' })),
      'blocked',
    );
  });

  it('stores the earlier of 8 hours and the pickup time', () => {
    const clock = hostReplyClock(1_000);
    assert.equal(clock.sentToHostAt, 1_000);
    assert.equal(clock.hostReplyDeadline - clock.sentToHostAt, HOST_REPLY_WINDOW_MS);
    const noon = Date.parse('2026-12-04T12:00:00-05:00');
    assert.equal(replyByLabel(Date.parse('2026-12-04T18:12:00-05:00'), 'America/Winnipeg', noon), 'Reply by 6:12 PM');
    assert.equal(replyByLabel(Date.parse('2026-12-05T03:58:00-05:00'), 'America/Winnipeg', noon), 'Reply by Sat 3:58 AM');
    assert.equal(
      replyByLabel(Date.parse('2026-12-05T03:58:00-05:00'), 'America/Toronto', Date.parse('2026-12-04T12:00:00-05:00')),
      // Dec 2026: Toronto and Winnipeg share UTC−5, so the clock matches Winnipeg.
      'Reply by Sat 3:58 AM',
    );
    assert.equal(replyByLabel(Number.NaN), 'Reply soon');
    const beforePickup = hostReplyClock(1_000, 1_000 + 60 * 60 * 1000);
    assert.equal(beforePickup.hostReplyDeadline, 1_000 + 60 * 60 * 1000);
    const afterWindow = hostReplyClock(1_000, 1_000 + HOST_REPLY_WINDOW_MS + 5_000);
    assert.equal(afterWindow.hostReplyDeadline - afterWindow.sentToHostAt, HOST_REPLY_WINDOW_MS);
  });
});

describe('friendlyHostReplyTime', () => {
  const hour = 60 * 60 * 1000;

  function sample(hours: number, index: number): ReplySample {
    return {
      status: 'declined',
      createdAtMs: index * 10,
      updatedAtMs: index * 10 + hours * hour,
      lifecycle: { declinedAt: index * 10 + hours * hour },
    };
  }

  it('returns nothing until the host has answered 3 requests', () => {
    assert.equal(friendlyHostReplyTime([sample(1, 1), sample(2, 2)]), null);
  });

  it('uses the median of the last samples and a friendly phrase', () => {
    const samples = [sample(0.4, 1), sample(2.2, 2), sample(5, 3), sample(40, 4)];
    assert.equal(friendlyHostReplyTime(samples), '4 hours');
    assert.equal(friendlyHostReplyTime([sample(0.2, 1), sample(0.4, 2), sample(0.9, 3)]), 'an hour');
    assert.equal(friendlyHostReplyTime([sample(20, 1), sample(26, 2), sample(30, 3)]), 'a day');
  });

  it('ignores requests the host has not answered', () => {
    const open: ReplySample = {
      status: 'pending_host',
      createdAtMs: 0,
      updatedAtMs: hour,
      lifecycle: null,
    };
    assert.equal(replyDurationMs(open), null);
    assert.equal(friendlyHostReplyTime([open, open, sample(3, 1)]), null);
  });

  it('measures from when the request was sent, not when it was saved', () => {
    const sent = 5_000;
    const accepted = sent + 2 * hour;
    assert.equal(
      replyDurationMs({
        status: 'confirmed',
        createdAtMs: 0,
        updatedAtMs: accepted + hour,
        lifecycle: { sentToHostAt: sent, acceptedAt: accepted },
      }),
      2 * hour,
    );
  });
});
