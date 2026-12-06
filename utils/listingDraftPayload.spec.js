/**
 * Stale blocked dates must never be re-sent by a step save.
 * Run: npm run test:listing-availability
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  apiRangesToCalendarData,
  availabilityForListingBody,
  availabilityToCalendarData,
} from './listingAvailability';

const DEC_3_TO_12 = { start: '2026-12-03T05:00:00.000Z', end: '2026-12-12T05:00:00.000Z' };

// A draft seeded from a cached listing that still carries a block the host removed.
const staleDraft = {
  city: 'Winnipeg',
  title: '2020 Chevrolet Equinox',
  pricePerDay: 60,
  availability: [DEC_3_TO_12],
  calendarData: {
    blockedRanges: [{ start: Date.parse(DEC_3_TO_12.start), end: Date.parse(DEC_3_TO_12.end) }],
  },
};

describe('availabilityForListingBody (used by draftToListingBody)', () => {
  it('does not send availability from a step save, even if the draft holds a stale block', () => {
    assert.equal(availabilityForListingBody(staleDraft), null);
    assert.equal(availabilityForListingBody(staleDraft, false), null);
  });

  it('does not send availability built from a stale calendarData either', () => {
    const { availability: _a, ...draft } = staleDraft;
    assert.equal(availabilityForListingBody(draft), null);
  });

  it('sends availability only when the caller asks for it', () => {
    assert.deepEqual(availabilityForListingBody(staleDraft, true), [DEC_3_TO_12]);
    assert.equal(availabilityForListingBody({ availability: [] }, true), null);
  });
});

describe('availabilityToCalendarData', () => {
  it('turns an empty server answer into an empty calendar, not null', () => {
    assert.deepEqual(availabilityToCalendarData([]), { blockedRanges: [] });
    assert.deepEqual(availabilityToCalendarData(null), { blockedRanges: [] });
    // The old helper returns null for [], which is why it could not replace a stale calendar.
    assert.equal(apiRangesToCalendarData([]), null);
  });

  it('maps blocks to millisecond ranges', () => {
    assert.deepEqual(availabilityToCalendarData([DEC_3_TO_12]), {
      blockedRanges: [{ start: Date.parse(DEC_3_TO_12.start), end: Date.parse(DEC_3_TO_12.end) }],
    });
  });
});
