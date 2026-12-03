import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampDailyPrice,
  comparableAgencyLowest,
  demandFactor,
  discountsFor,
  stayBase,
  suggestionFromPrices,
} from './smart-price';

describe('smart daily price', () => {
  const base = { agencyLowest: 100, minDaily: 70, maxDaily: 140 };

  it('clamps to the host minimum and maximum', () => {
    assert.equal(clampDailyPrice({ ...base, belowPct: 10, demand: 0.5 }), 70);
    assert.equal(clampDailyPrice({ ...base, belowPct: 10, demand: 2 }), 140);
  });

  it('prices 5, 10 and 15 percent below the rate', () => {
    assert.equal(clampDailyPrice({ ...base, belowPct: 5, demand: 1 }), 95);
    assert.equal(clampDailyPrice({ ...base, belowPct: 10, demand: 1 }), 90);
    assert.equal(clampDailyPrice({ ...base, belowPct: 15, demand: 1 }), 85);
  });

  it('uses 1.00 on a weekday, 1.08 on Friday and 1.12 on a statutory holiday', () => {
    assert.equal(demandFactor('2026-12-02', 'MB'), 1);
    assert.equal(demandFactor('2026-12-04', 'MB'), 1.08);
    assert.equal(demandFactor('2026-12-25', 'MB'), 1.12);
    assert.equal(demandFactor('2026-04-04', 'MB'), 1.12);
    assert.equal(demandFactor('2026-02-16', 'MB'), 1.12);
    assert.equal(demandFactor('2026-02-16', 'QC'), 1);
  });

  it('applies the weekly discount from 7 days and the monthly discount from 30', () => {
    assert.deepEqual(discountsFor(15), { weekly: 15, monthly: 15 });
    const weekly = stayBase({ smart: true, pricePerDay: 40, days: 7, dayPrices: Array(7).fill(100) });
    const monthly = stayBase({ smart: true, pricePerDay: 40, days: 30, dayPrices: Array(30).fill(80) });
    assert.equal(Math.round(weekly * (1 - discountsFor(10).weekly / 100)), 630);
    assert.equal(Math.round(monthly * (1 - discountsFor(10).monthly / 100)), 2160);
  });

  it('falls back to the host price when there are no comparable listings', () => {
    assert.equal(comparableAgencyLowest([]), null);
    const suggestion = suggestionFromPrices([], 64);
    assert.equal(suggestion.suggestedDaily, 64);
    assert.equal(suggestion.agencyLowest, 64);
    assert.deepEqual(suggestion.rydComparable, { low: 64, high: 64 });
    assert.equal(Object.keys(suggestion).some((key) => /agency name|enterprise|hertz/i.test(key)), false);
  });

  it('keeps today\'s price times days when smart pricing is off', () => {
    assert.equal(stayBase({ smart: false, pricePerDay: 40, days: 3, dayPrices: [90, 90, 90] }), 120);
    assert.equal(stayBase({ smart: true, pricePerDay: 40, days: 3, dayPrices: null }), 120);
  });
});
