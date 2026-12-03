import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampDailyPrice,
  comparableAgencyLowest,
  dailyPriceMap,
  demandFactor,
  discountsFor,
  stayBase,
  suggestionFromPrices,
} from './smart-price';

describe('smart daily price', () => {
  const base = { rateBase: 100, minDaily: 70, maxDaily: 140 };

  it('clamps to the host minimum and maximum', () => {
    assert.equal(clampDailyPrice({ ...base, belowPct: 10, demand: 0.5 }), 70);
    assert.equal(clampDailyPrice({ ...base, belowPct: 10, demand: 2 }), 140);
  });

  it('prices 5, 10 and 15 percent below a real rate', () => {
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

  it('uses 10% weekly and 25% monthly until a provider sends those rates', () => {
    assert.deepEqual(discountsFor({ belowPct: 15, hostWeekly: 15, hostMonthly: 15 }), { weekly: 10, monthly: 25 });
    assert.deepEqual(discountsFor({ belowPct: 10, hostWeekly: 20, hostMonthly: 30 }), { weekly: 20, monthly: 30 });
    const againstAgency = discountsFor({
      belowPct: 10,
      providerWeekly: 500,
      undiscountedWeekly: 700,
      providerMonthly: 2000,
      undiscountedMonthly: 3000,
    });
    assert.deepEqual(againstAgency, { weekly: 36, monthly: 40 });
    const weekly = stayBase({ smart: true, pricePerDay: 40, days: 7, dayPrices: Array(7).fill(100) });
    const monthly = stayBase({ smart: true, pricePerDay: 40, days: 30, dayPrices: Array(30).fill(80) });
    assert.equal(Math.round(weekly * (1 - discountsFor().weekly / 100)), 630);
    assert.equal(Math.round(monthly * (1 - discountsFor().monthly / 100)), 1800);
  });

  it('starts from the host price with no percent off when nothing nearby exists', () => {
    assert.equal(comparableAgencyLowest([]), null);
    const suggestion = suggestionFromPrices([], 64);
    assert.equal(suggestion.basis, 'host');
    assert.equal(suggestion.applyBelow, false);
    assert.equal(suggestion.bars, null);
    assert.equal(suggestion.rateBase, 64);
    assert.match(suggestion.message || '', /enough nearby prices/);
    const days = dailyPriceMap({
      dates: ['2026-12-02', '2026-12-04', '2026-12-25'],
      rateBase: 40,
      applyBelow: false,
      belowPct: 15,
      minDaily: 32,
      maxDaily: 80,
      province: 'MB',
    });
    assert.equal(days['2026-12-02'], 40);
    assert.equal(days['2026-12-04'], 43);
    assert.equal(days['2026-12-25'], 45);
    assert.equal(JSON.stringify(suggestion).includes('72'), false);
  });

  it('prices below the comparable median times 1.15 and charts low, median, high, and the rental counter estimate', () => {
    const suggestion = suggestionFromPrices([40, 50, 80], 30);
    assert.equal(suggestion.basis, 'comparables');
    assert.equal(suggestion.applyBelow, true);
    assert.equal(suggestion.rateBase, Math.round(50 * 1.15));
    assert.equal(suggestion.barTitle, 'Similar rides near you');
    assert.deepEqual(suggestion.bars, [
      { label: 'Low', price: 40 },
      { label: 'Median', price: 50 },
      { label: 'High', price: 80 },
      { label: 'Rental counter (est.)', price: Math.round(50 * 1.15) },
    ]);
    assert.equal(clampDailyPrice({
      rateBase: suggestion.rateBase,
      belowPct: 10,
      demand: 1,
      minDaily: 20,
      maxDaily: 200,
    }), Math.round(Math.round(50 * 1.15) * 0.9));
  });

  it('uses provider bars only when the provider returned them', () => {
    const suggestion = suggestionFromPrices([], 40, {
      agencyLowest: 90,
      agencies: [
        { label: 'Agency A', price: 100 },
        { label: 'Agency B', price: 90 },
      ],
      weeklyRate: 600,
      monthlyRate: 2000,
    });
    assert.equal(suggestion.basis, 'provider');
    assert.equal(suggestion.bars?.length, 2);
    assert.equal(suggestion.rateBase, 90);
    assert.equal(JSON.stringify(suggestion).includes('72'), false);
  });

  it('keeps today\'s price times days when smart pricing is off', () => {
    assert.equal(stayBase({ smart: false, pricePerDay: 40, days: 3, dayPrices: [90, 90, 90] }), 120);
    assert.equal(stayBase({ smart: true, pricePerDay: 40, days: 3, dayPrices: null }), 120);
  });
});
