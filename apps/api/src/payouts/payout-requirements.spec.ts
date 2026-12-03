import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { requirementRows } from './payout-requirements';

describe('payout requirement rows', () => {
  it('maps identity, SIN and address documents and leaves the rest generic', () => {
    const rows = requirementRows(
      ['individual.verification.document', 'individual.id_number', 'company.tax_id'],
      ['individual.verification.additional_document'],
    );
    assert.deepEqual(rows.map((row) => row.key), ['id', 'sin', 'address', 'company.tax_id']);
    assert.equal(rows[3].kind, 'other');
  });

  it('returns nothing when Stripe is not asking', () => {
    assert.deepEqual(requirementRows([], []), []);
  });
});
