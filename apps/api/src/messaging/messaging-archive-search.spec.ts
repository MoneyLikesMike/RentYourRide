import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSearchHighlight,
  canBlockCounterpart,
  inboxSortKey,
  isArchivedForUser,
} from './messaging-rules';

describe('messaging archive & search helpers', () => {
  it('highlights around a query match', () => {
    const text = 'The Escape is ready for pickup at Portage Avenue.';
    const snippet = buildSearchHighlight(text, 'Portage');
    assert.match(snippet, /Portage/);
    assert.ok(snippet.startsWith('…') || snippet.includes('Portage'));
  });

  it('sorts needs-reply ahead by reply deadline', () => {
    const hostPending = inboxSortKey({
      replyDeadlineMs: 100,
      lastActivityMs: 5000,
      bookingStatus: 'pending_host',
      viewerIsHost: true,
    });
    const other = inboxSortKey({
      replyDeadlineMs: null,
      lastActivityMs: 9000,
      bookingStatus: 'confirmed',
      viewerIsHost: true,
    });
    assert.ok(hostPending < other);
  });

  it('only allows block on ended trips', () => {
    assert.equal(canBlockCounterpart({ status: 'completed', guestUserId: 'g', hostUserId: 'h' }), true);
    assert.equal(canBlockCounterpart({ status: 'active', guestUserId: 'g', hostUserId: 'h' }), false);
  });

  it('archived list excludes active manual archive for the other party', () => {
    assert.equal(
      isArchivedForUser(
        {
          id: 'c',
          guestUserId: 'g',
          hostUserId: 'h',
          hostArchivedAt: new Date(),
          booking: { status: 'confirmed', guestUserId: 'g', hostUserId: 'h' },
        },
        'g',
      ),
      false,
    );
    assert.equal(
      isArchivedForUser(
        {
          id: 'c',
          guestUserId: 'g',
          hostUserId: 'h',
          hostArchivedAt: new Date(),
          booking: { status: 'confirmed', guestUserId: 'g', hostUserId: 'h' },
        },
        'h',
      ),
      true,
    );
  });
});