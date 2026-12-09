import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { plainRequirementLabel, requirementRows } from './payout-requirements';

describe('payout requirement rows', () => {
  it('maps identity, SIN and address documents and leaves the rest plain', () => {
    const rows = requirementRows(
      ['individual.verification.document', 'individual.id_number', 'company.tax_id'],
      ['individual.verification.additional_document'],
    );
    assert.deepEqual(
      rows.map((row) => row.key),
      ['id', 'sin', 'address', 'company.tax_id'],
    );
    assert.equal(rows[3]!.kind, 'stripe');
    assert.equal(rows[3]!.label, 'Business tax ID');
  });

  it('sends a liveness check to Stripe instead of an upload', () => {
    const rows = requirementRows(['individual.verification.proof_of_liveness'], []);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.kind, 'stripe');
    assert.equal(rows[0]!.label, 'A quick identity check');
  });

  it('returns nothing when Stripe is not asking', () => {
    assert.deepEqual(requirementRows([], []), []);
  });

  it('dedupes past-due keys that share one plain label', () => {
    const rows = requirementRows(
      [],
      ['individual.dob.day', 'individual.dob.month', 'individual.dob.year'],
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]!.label, 'Date of birth');
  });

  it('never falls back to a repeated generic line', () => {
    const labels = [
      'individual.mystery_field_one',
      'individual.mystery_field_two',
    ].map(plainRequirementLabel);
    assert.deepEqual(labels, ['Mystery field one', 'Mystery field two']);
  });
});
