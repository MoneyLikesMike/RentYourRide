import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CrispService } from './crisp.service';

function service(env: Record<string, string> = {}) {
  const config = {
    get: (key: string) => env[key],
  };
  return new CrispService(config as never);
}

describe('CrispService bedev safety', () => {
  it('tags subjects and segments on bedev', () => {
    const crisp = service({
      PUBLIC_BASE_URL: 'https://bedev.rentyourride.ca',
      CRISP_WEBSITE_ID: 'wid',
      CRISP_TOKEN_ID: 'tid',
      CRISP_TOKEN_KEY: 'tkey',
    });
    assert.equal(crisp.isBedevSafetyOn(), true);
    assert.equal(crisp.withBedevSubject('Case #1 · Payments'), '[TEST] Case #1 · Payments');
    assert.deepEqual(crisp.withBedevSegments(['support-form', 'payments']), [
      'test',
      'support-form',
      'payments',
    ]);
    assert.equal(crisp.canCreateForMember('qa-guest@rentyourride.ca'), true);
    assert.equal(crisp.canCreateForMember('real@rentyourride.ca'), false);
  });

  it('does not force test tags off bedev', () => {
    const crisp = service({
      PUBLIC_BASE_URL: 'https://backend.rentyourride.ca',
      CRISP_WEBSITE_ID: 'wid',
      CRISP_TOKEN_ID: 'tid',
      CRISP_TOKEN_KEY: 'tkey',
    });
    assert.equal(crisp.isBedevSafetyOn(), false);
    assert.equal(crisp.withBedevSubject('Case #1 · Payments'), 'Case #1 · Payments');
    assert.deepEqual(crisp.withBedevSegments(['support-form']), ['support-form']);
    assert.equal(crisp.canCreateForMember('real@rentyourride.ca'), true);
  });

  it('builds topic segments', () => {
    const crisp = service({});
    assert.equal(crisp.topicSegment('After-trip charges'), 'after-trip-charges');
  });
});
