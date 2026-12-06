import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { changedBlockedRanges } from './listingAvailability';

const DEC_3 = Date.parse('2026-12-03T05:00:00.000Z');
const DEC_12 = Date.parse('2026-12-12T05:00:00.000Z');
const blocked = { blockedRanges: [{ start: DEC_3, end: DEC_12 }] };

describe('changedBlockedRanges', () => {
  it('sends nothing when the host did not touch blocked dates', () => {
    assert.equal(changedBlockedRanges(blocked, { blockedRanges: [...blocked.blockedRanges] }), null);
    assert.equal(changedBlockedRanges(null, null), null);
    assert.equal(changedBlockedRanges(null, { blockedRanges: [] }), null);
  });

  it('sends the new ranges when the host added a block', () => {
    const out = changedBlockedRanges(null, blocked);
    assert.deepEqual(out, [
      { start: '2026-12-03T05:00:00.000Z', end: '2026-12-12T05:00:00.000Z' },
    ]);
  });

  it('sends an empty list only when the host cleared every block', () => {
    assert.deepEqual(changedBlockedRanges(blocked, { blockedRanges: [] }), []);
    assert.deepEqual(changedBlockedRanges(blocked, null), []);
  });
});
