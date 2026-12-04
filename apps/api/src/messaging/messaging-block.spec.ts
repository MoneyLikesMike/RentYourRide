import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canBlockCounterpart, showQuickReplies } from './messaging-rules';

describe('messaging block rules', () => {
  it('allows block only after the trip ends', () => {
    assert.equal(canBlockCounterpart({ status: 'cancelled', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'completed', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'no_show', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'declined', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'pending_host', guestUserId: 'g', hostUserId: 'h' }), false);
    assert.equal(canBlockCounterpart({ status: 'confirmed', guestUserId: 'g', hostUserId: 'h' }), false);
    assert.equal(canBlockCounterpart({ status: 'active', guestUserId: 'g', hostUserId: 'h' }), false);
  });

  it('shows quick replies only for upcoming or active trips', () => {
    assert.equal(showQuickReplies('confirmed'), true);
    assert.equal(showQuickReplies('active'), true);
    assert.equal(showQuickReplies('pending_host'), true);
    assert.equal(showQuickReplies('cancelled'), false);
    assert.equal(showQuickReplies('declined'), false);
    assert.equal(showQuickReplies('completed'), false);
  });
});