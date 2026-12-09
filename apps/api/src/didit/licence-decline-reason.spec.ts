import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { plainLicenceDeclineReason } from './licence-decline-reason';

describe('plainLicenceDeclineReason', () => {
  it('keeps plain words and drops document numbers', () => {
    const text = plainLicenceDeclineReason({
      warnings: [{ short_description: 'Document D1234567 is expired' }],
    });
    assert.equal(text, 'Document is expired');
    assert.ok(text && !/\d/.test(text));
  });

  it('reads a feature code when there is no sentence', () => {
    assert.equal(
      plainLicenceDeclineReason({
        id_verifications: [{ warnings: [{ risk: 'FACE_MISMATCH' }] }],
      }),
      'Face mismatch',
    );
  });
});
