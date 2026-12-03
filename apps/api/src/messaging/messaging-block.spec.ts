import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canBlockCounterpart } from './messaging-rules';

describe('messaging block rules', () => {
  it('treats cancelled and no_show as blockable', () => {
    assert.equal(canBlockCounterpart({ status: 'cancelled', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'no_show', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'pending_host', guestUserId: 'g', hostUserId: 'h' }), false);
  });
});