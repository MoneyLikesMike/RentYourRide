import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isArchivedForUser,
  isAutoArchived,
  isOffPlatformText,
  matchesInboxFilter,
  needsReplySection,
  statusPill,
  upcomingSection,
  fillAutoPlaceholders,
  beforeReturnSendMs,
  afterCheckoutSendMs,
} from './messaging-rules';

describe('messaging-rules', () => {
  it('detects off-platform payment wording', () => {
    assert.equal(isOffPlatformText('Can I pay by e-transfer?'), true);
    assert.equal(isOffPlatformText('Interac works for me'), true);
    assert.equal(isOffPlatformText('See you at pickup'), false);
  });

  it('auto-archives trips ended over 90 days ago', () => {
    const now = Date.UTC(2026, 11, 3);
    const oldEnd = now - 100 * 24 * 60 * 60 * 1000;
    assert.equal(
      isAutoArchived(
        {
          status: 'completed',
          guestUserId: 'g',
          hostUserId: 'h',
          bookingDates: { end: oldEnd },
        },
        now,
      ),
      true,
    );
    assert.equal(
      isAutoArchived(
        {
          status: 'active',
          guestUserId: 'g',
          hostUserId: 'h',
          bookingDates: { end: oldEnd },
        },
        now,
      ),
      false,
    );
  });

  it('manual archive wins for the viewer', () => {
    assert.equal(
      isArchivedForUser(
        {
          id: 'c',
          guestUserId: 'g',
          hostUserId: 'h',
          guestArchivedAt: new Date(),
          booking: { status: 'confirmed', guestUserId: 'g', hostUserId: 'h' },
        },
        'g',
      ),
      true,
    );
    assert.equal(
      isArchivedForUser(
        {
          id: 'c',
          guestUserId: 'g',
          hostUserId: 'h',
          guestArchivedAt: new Date(),
          booking: { status: 'confirmed', guestUserId: 'g', hostUserId: 'h' },
        },
        'h',
      ),
      false,
    );
  });

  it('inbox filters and sections', () => {
    const pending = {
      id: 'c',
      guestUserId: 'g',
      hostUserId: 'h',
      booking: { status: 'pending_host', guestUserId: 'g', hostUserId: 'h' },
    };
    assert.equal(needsReplySection(pending.booking, 'h'), true);
    assert.equal(needsReplySection(pending.booking, 'g'), false);
    assert.equal(statusPill(pending.booking, 'h'), 'Request');
    assert.equal(
      upcomingSection({ status: 'confirmed', guestUserId: 'g', hostUserId: 'h' }),
      true,
    );
    assert.equal(matchesInboxFilter(pending, 'h', 'hosting', 0), true);
    assert.equal(matchesInboxFilter(pending, 'g', 'hosting', 0), false);
    assert.equal(matchesInboxFilter(pending, 'g', 'unread', 2), true);
  });

  it('fills auto message placeholders', () => {
    assert.equal(
      fillAutoPlaceholders('Hi {guest}! {car} at {address}', {
        guest: 'Amara',
        car: 'Escape',
        address: 'Portage',
      }),
      'Hi Amara! Escape at Portage',
    );
  });

  it('schedules return and checkout offsets', () => {
    const ret = Date.UTC(2026, 11, 6, 18);
    assert.equal(beforeReturnSendMs(ret), ret - 2 * 60 * 60 * 1000);
    assert.equal(afterCheckoutSendMs(ret), ret + 60 * 60 * 1000);
  });
});
