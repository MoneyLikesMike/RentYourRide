import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  changedAutoMessages,
  DEFAULT_AUTO_MESSAGES,
  highlightAutoMessageTokens,
  normalizeAutoMessages,
} from './autoMessages';

describe('autoMessages dirty save', () => {
  it('loading then saving with no edits sends nothing', () => {
    // Server GET already merges defaults; client normalizes the same way.
    const loaded = normalizeAutoMessages({
      booked: { enabled: true, text: DEFAULT_AUTO_MESSAGES.booked.text },
      day_before: null,
      before_return: { enabled: true, text: '' },
      after_checkout: { enabled: false, text: DEFAULT_AUTO_MESSAGES.after_checkout.text },
    });
    const baseline = normalizeAutoMessages(loaded);
    const current = { ...baseline, booked: { ...baseline.booked } };
    assert.equal(changedAutoMessages(baseline, current), null);
  });

  it('only sends keys the host changed', () => {
    const baseline = normalizeAutoMessages(null);
    const current = {
      ...baseline,
      booked: { enabled: false, text: baseline.booked.text },
      after_checkout: { enabled: true, text: 'Thanks {guest}!' },
    };
    assert.deepEqual(changedAutoMessages(baseline, current), {
      booked: { enabled: false, text: baseline.booked.text },
      after_checkout: { enabled: true, text: 'Thanks {guest}!' },
    });
  });
});

describe('highlightAutoMessageTokens', () => {
  // Exact day_before / before_return strings from GET /v1/messaging/host-settings for Dana
  // (qa-host+s3@) on bedev — defaults that kept rendering raw braces on fedev.
  const DANA_DAY_BEFORE = 'Pickup is at {pickup_time} at {address}. {check_in_instructions}';
  const DANA_BEFORE_RETURN =
    'Quick reminder: return by {return_time}. Please top up the fuel and take your check-out photos.';

  it('chips every underscore token in Dana day_before text', () => {
    assert.deepEqual(highlightAutoMessageTokens(DANA_DAY_BEFORE), [
      { type: 'text', value: 'Pickup is at ' },
      { type: 'token', value: 'pickup_time' },
      { type: 'text', value: ' at ' },
      { type: 'token', value: 'address' },
      { type: 'text', value: '. ' },
      { type: 'token', value: 'check_in_instructions' },
    ]);
  });

  it('chips return_time in Dana before_return text', () => {
    assert.deepEqual(highlightAutoMessageTokens(DANA_BEFORE_RETURN), [
      { type: 'text', value: 'Quick reminder: return by ' },
      { type: 'token', value: 'return_time' },
      {
        type: 'text',
        value: '. Please top up the fuel and take your check-out photos.',
      },
    ]);
  });

  it('chips guest and car without underscores', () => {
    assert.deepEqual(
      highlightAutoMessageTokens(DEFAULT_AUTO_MESSAGES.booked.text).filter((p) => p.type === 'token'),
      [
        { type: 'token', value: 'guest' },
        { type: 'token', value: 'car' },
      ],
    );
  });
});
