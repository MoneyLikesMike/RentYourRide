import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extensionOutcome, type OutcomeExtension } from './extension-outcome';

const H = 60 * 60 * 1000;
const D = 24 * H;
const T0 = Date.UTC(2027, 3, 9, 16); // the trip's end before the merge

const ordinary: OutcomeExtension = {
  id: 'e1',
  status: 'approved',
  previousEndMs: T0 - D,
  newEndMs: T0,
  pricing: { tripDays: 1 },
};
const gap: OutcomeExtension = {
  id: 'e2',
  status: 'approved',
  previousEndMs: T0,
  newEndMs: T0 + D,
  pricing: { tripDays: 1, gapBeforeBookingId: '565f0000-0000-0000-0000-000000000000' },
};
const folded: OutcomeExtension = {
  id: 'e3',
  status: 'approved',
  previousEndMs: T0 + D,
  newEndMs: T0 + 2 * D,
  pricing: { tripDays: 1, mergedFromBookingId: '565f0000-0000-0000-0000-000000000000' },
};

describe('extensionOutcome', () => {
  it('a single extension is its own outcome', () => {
    const o = extensionOutcome(ordinary, [ordinary]);
    assert.equal(o.previousEndMs, T0 - D);
    assert.equal(o.newEndMs, T0);
    assert.equal(o.days, 1);
    assert.equal(o.mergedTripNumber, null);
  });

  it('a merge is one outcome from either of its rows: first start to last end, all days', () => {
    for (const latest of [folded, gap]) {
      const o = extensionOutcome(latest, [folded, gap, ordinary]);
      assert.equal(o.previousEndMs, T0, 'starts where the trip ended before the merge');
      assert.equal(o.newEndMs, T0 + 2 * D, 'ends where the folded trip ends');
      assert.equal(o.days, 2);
      assert.equal(o.rows, 2);
      assert.equal(o.mergedTripNumber, 'RYR-565F');
    }
  });

  it('a merge with no gap is the folded row alone', () => {
    const solo = { ...folded, previousEndMs: T0 };
    const o = extensionOutcome(solo, [solo, ordinary]);
    assert.equal(o.days, 1);
    assert.equal(o.previousEndMs, T0);
    assert.equal(o.mergedTripNumber, 'RYR-565F');
  });

  it('falls back to the span when the rows carry no day counts', () => {
    const bare = { ...gap, pricing: { gapBeforeBookingId: 'a'.repeat(8) + '-0000-0000-0000-000000000000' } };
    const bare2 = { ...folded, pricing: { mergedFromBookingId: 'a'.repeat(8) + '-0000-0000-0000-000000000000' } };
    assert.equal(extensionOutcome(bare2, [bare, bare2]).days, 2);
  });

  it('a pending request after a merge only describes itself', () => {
    const pending: OutcomeExtension = { id: 'e4', status: 'pending', previousEndMs: T0 + 2 * D, newEndMs: T0 + 3 * D, pricing: { tripDays: 1 } };
    const o = extensionOutcome(pending, [pending, folded, gap]);
    assert.equal(o.previousEndMs, T0 + 2 * D);
    assert.equal(o.days, 1);
    assert.equal(o.mergedTripNumber, null);
  });

  it('two ordinary approvals stay separate outcomes', () => {
    const later = { ...ordinary, id: 'e9', previousEndMs: T0, newEndMs: T0 + 2 * D, pricing: { tripDays: 2 } };
    const o = extensionOutcome(later, [later, ordinary]);
    assert.equal(o.previousEndMs, T0);
    assert.equal(o.days, 2);
  });
});
