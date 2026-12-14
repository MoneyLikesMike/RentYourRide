import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { earningPartRows, earningPartsServiceFee } from './hostEarningParts';

const part = (kind: string, label: string, rate: number, days: number, serviceFee: number, discount = 0) => ({
  kind, label, rate, days, base: rate * days, discount, serviceFee, net: rate * days - discount - serviceFee,
});

describe('host earnings parts', () => {
  const booking = {
    earningParts: [part('trip', 'Trip', 85, 2, 42.5), part('extension', 'Extension', 58, 2, 29), part('merge_gap', 'Gap days before RYR-099C', 58, 1, 14.5)],
  };

  it('lists the trip and each extension with its own rate × days, not one rate × all days', () => {
    const rows = earningPartRows(booking)!;
    assert.deepEqual(rows.map((r) => [r.label, r.detail, r.amount]), [
      ['$85 × 2 days', 'Trip', '$170.00'],
      ['$58 × 2 days', 'Extension', '$116.00'],
      ['$58 × 1 day', 'Gap days before RYR-099C', '$58.00'],
    ]);
    assert.ok(!rows.some((r) => /4 days/.test(r.label)));
  });

  it('adds one service fee across the parts', () => {
    assert.equal(earningPartsServiceFee(booking), 86);
  });

  it('a discount sits under its own part', () => {
    const rows = earningPartRows({ earningParts: [part('trip', 'Trip', 50, 7, 70, 35), part('extension', 'Extension', 50, 1, 12.5)] }, 'Weekly')!;
    assert.deepEqual(rows.map((r) => r.label), ['$50 × 7 days', 'Weekly discount', '$50 × 1 day']);
    assert.equal(rows[1].amount, '−$35.00');
  });

  it('a trip that was never extended keeps the single line', () => {
    assert.equal(earningPartRows({}), null);
    assert.equal(earningPartRows({ earningParts: [part('trip', 'Trip', 58, 2, 29)] }), null);
    assert.equal(earningPartsServiceFee({}), null);
  });
});
