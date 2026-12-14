import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { earningPartRows, earningPartsServiceFee } from './hostEarningParts';

const part = (label, rate, days, serviceFee, discount = 0) => ({ label, rate, days, base: rate * days, discount, serviceFee });

describe('app host earnings parts', () => {
  const booking = { earningParts: [part('Trip', 85, 2, 42.5), part('Extension', 58, 2, 29)] };
  it('lists the trip and the extension on their own rows', () => {
    assert.deepEqual(earningPartRows(booking).map((r) => [r.label, r.detail, r.amount]), [
      ['$85 × 2 days', 'Trip', '$170.00'],
      ['$58 × 2 days', 'Extension', '$116.00'],
    ]);
    assert.equal(earningPartsServiceFee(booking), 71.5);
  });
  it('keeps the single line for a trip that was never extended', () => {
    assert.equal(earningPartRows({}), null);
    assert.equal(earningPartRows({ earningParts: [part('Trip', 58, 2, 29)] }), null);
  });
});
