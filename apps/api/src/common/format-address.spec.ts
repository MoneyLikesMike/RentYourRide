import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatAddressLine } from './format-address';

describe('formatAddressLine', () => {
  it('formats an address object', () => {
    assert.equal(
      formatAddressLine({
        line1: '123 Main Street',
        city: 'Winnipeg',
        region: 'MB',
        country: 'CA',
      }),
      '123 Main Street, Winnipeg, MB',
    );
  });

  it('formats a JSON string', () => {
    const raw = JSON.stringify({
      line1: '123 Main Street',
      city: 'Winnipeg',
      region: 'MB',
    });
    assert.equal(formatAddressLine(raw), '123 Main Street, Winnipeg, MB');
  });

  it('formats a double-encoded JSON string', () => {
    const once = JSON.stringify({
      line1: '123 Main Street',
      city: 'Winnipeg',
      region: 'MB',
    });
    const twice = JSON.stringify(once);
    assert.equal(formatAddressLine(twice), '123 Main Street, Winnipeg, MB');
  });

  it('drops a trailing country', () => {
    assert.equal(
      formatAddressLine('123 Main Street, Winnipeg, MB, Canada'),
      '123 Main Street, Winnipeg, MB',
    );
  });

  it('keeps a plain already-formatted string', () => {
    assert.equal(
      formatAddressLine('123 Main Street, Winnipeg, MB'),
      '123 Main Street, Winnipeg, MB',
    );
  });
});
