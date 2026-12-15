import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hostEarningParts } from './host-earning-parts';

const sum = (rows: Array<Record<string, number>>, key: string) => Math.round(rows.reduce((s, r) => s + r[key], 0) * 100) / 100;

describe('hostEarningParts', () => {
  // A 2-day trip at $58, then a 3-day extension at $58 (the shape of a merge: gap days + the folded trip).
  const trip = { pricePerDay: 58, tripDays: 2, baseTripSubtotal: 116, tripDiscountSavings: 0, serviceFee: 29, hostReceiveTotal: 87 };
  const gap = { pricePerDay: 58, tripDays: 1, baseTripSubtotal: 58, serviceFee: 14.5, hostReceiveTotal: 43.5, gapBeforeBookingId: 'a1b2c3d4-0000-0000-0000-00000000099c' };
  const daily = { pricePerDay: 58, tripDays: 2, baseTripSubtotal: 116, serviceFee: 29, hostReceiveTotal: 87, mergedFromBookingId: 'ffffffff-0000-0000-0000-0000000000aa' };
  const merged = {
    pricePerDay: 58,
    tripDays: 5,
    baseTripSubtotal: 290,
    tripDiscountSavings: 0,
    serviceFee: 72.5,
    hostReceiveTotal: 217.5,
  };

  it('lists the trip and each extension with its own rate × days, adding up to the totals', () => {
    const parts = hostEarningParts(merged, [
      { id: 'e1', status: 'approved', newEndMs: 2, pricing: daily },
      { id: 'e0', status: 'approved', newEndMs: 1, pricing: gap },
      { id: 'e9', status: 'declined', newEndMs: 3, pricing: { tripDays: 9, hostReceiveTotal: 999 } },
    ])!;
    assert.deepEqual(parts.map((p) => [p.kind, p.rate, p.days, p.base, p.net]), [
      ['trip', 58, 2, 116, 87],
      ['merge_gap', 58, 1, 58, 43.5],
      ['merged', 58, 2, 116, 87],
    ]);
    assert.match(parts[1].label, /^Gap days before RYR-/);
    assert.match(parts[2].label, /^Merged trip RYR-/);
    assert.equal(sum(parts as never, 'net'), 217.5);
    assert.equal(sum(parts as never, 'base'), 290);
    assert.equal(sum(parts as never, 'serviceFee'), 72.5);
    assert.equal(sum(parts as never, 'days'), 5);
  });

  it('a different rate on the extension keeps its own rate (not one rate × all days)', () => {
    const ext = { pricePerDay: 70, tripDays: 2, baseTripSubtotal: 140, serviceFee: 35, hostReceiveTotal: 105 };
    const total = { pricePerDay: 58, tripDays: 4, baseTripSubtotal: 256, tripDiscountSavings: 0, serviceFee: 64, hostReceiveTotal: 192 };
    const parts = hostEarningParts(total, [{ id: 'e', status: 'approved', newEndMs: 1, pricing: ext }])!;
    assert.deepEqual(parts.map((p) => [p.label, p.rate, p.days, p.base]), [['Trip', 58, 2, 116], ['Extension', 70, 2, 140]]);
    assert.equal(sum(parts as never, 'net'), 192);
  });

  it('numbers several plain extensions and shows nothing for a trip never extended', () => {
    const x = { pricePerDay: 58, tripDays: 1, baseTripSubtotal: 58, serviceFee: 14.5, hostReceiveTotal: 43.5 };
    const total = { pricePerDay: 58, tripDays: 3, baseTripSubtotal: 174, serviceFee: 43.5, hostReceiveTotal: 130.5 };
    const parts = hostEarningParts(total, [
      { id: 'a', status: 'approved', newEndMs: 1, pricing: x },
      { id: 'b', status: 'approved', newEndMs: 2, pricing: x },
    ])!;
    assert.deepEqual(parts.map((p) => p.label), ['Trip', 'Extension 1', 'Extension 2']);
    assert.equal(hostEarningParts(total, []), null);
    assert.equal(hostEarningParts(total, [{ id: 'a', status: 'pending', pricing: x }]), null);
  });
});
