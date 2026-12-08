import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listingDisplayTitle, tidyDisplayName } from './listing-display-title';

describe('listingDisplayTitle', () => {
  it('keeps trim codes like XL upper case', () => {
    assert.equal(
      listingDisplayTitle('2019 HYUNDAI Santa Fe XL', {
        year: 2019,
        make: 'HYUNDAI',
        model: 'Santa Fe XL',
      }),
      '2019 Hyundai Santa Fe XL',
    );
    assert.equal(tidyDisplayName('SANTA FE XL'), 'Santa Fe XL');
  });

  it('leaves host-typed titles alone', () => {
    assert.equal(
      listingDisplayTitle('Section 3 QA Ride', { year: 2018, make: 'ACURA', model: 'TLX' }),
      'Section 3 QA Ride',
    );
  });

  it('keeps hyphen model codes upper (CX-90)', () => {
    assert.equal(
      listingDisplayTitle('2026 MAZDA CX-90', {
        year: 2026,
        make: 'MAZDA',
        model: 'CX-90',
      }),
      '2026 Mazda CX-90',
    );
    assert.equal(tidyDisplayName('CX-90'), 'CX-90');
  });
});
