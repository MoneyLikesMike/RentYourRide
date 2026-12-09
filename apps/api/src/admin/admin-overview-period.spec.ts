import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { comparePeriod, overviewRangeFromQuery } from './admin-overview-period';

describe('overviewRangeFromQuery', () => {
  it('defaults to the last 7 Winnipeg calendar days', () => {
    const now = new Date('2026-12-08T18:00:00.000Z');
    const range = overviewRangeFromQuery(undefined, undefined, now);
    assert.equal(range.labelFrom, '2026-12-02');
    assert.equal(range.labelTo, '2026-12-08');
    assert.ok(range.endUtc.getTime() > range.startUtc.getTime());
    assert.ok(range.previousEndUtc.getTime() < range.startUtc.getTime());
  });

  it('uses an inclusive custom range and mirrors the previous period', () => {
    const range = overviewRangeFromQuery('2026-12-01', '2026-12-03', new Date('2026-12-08T12:00:00Z'));
    assert.equal(range.labelFrom, '2026-12-01');
    assert.equal(range.labelTo, '2026-12-03');
    const spanMs = range.endUtc.getTime() - range.startUtc.getTime() + 1;
    const prevSpanMs = range.previousEndUtc.getTime() - range.previousStartUtc.getTime() + 1;
    assert.equal(spanMs, prevSpanMs);
  });
});

describe('comparePeriod', () => {
  it('computes delta and percent change', () => {
    assert.deepEqual(comparePeriod(10, 5), {
      value: 10,
      previous: 5,
      delta: 5,
      deltaPct: 100,
    });
    assert.deepEqual(comparePeriod(0, 0).deltaPct, 0);
    assert.equal(comparePeriod(3, 0).deltaPct, null);
  });
});