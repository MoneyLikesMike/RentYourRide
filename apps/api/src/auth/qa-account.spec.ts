import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { qaAccountEmail, qaToolsAllowed } from './qa-account';

describe('QA account sign-in', () => {
  it('allows the endpoint only on bedev', () => {
    assert.equal(qaToolsAllowed('https://bedev.rentyourride.ca'), true);
    assert.equal(qaToolsAllowed('https://bedev.rentyourride.ca/'), true);
    assert.equal(qaToolsAllowed('https://backend.rentyourride.ca'), false);
    assert.equal(qaToolsAllowed('https://bedev.rentyourride.ca.evil.example'), false);
    assert.equal(qaToolsAllowed(''), false);
    assert.equal(qaToolsAllowed(undefined), false);
  });

  it('issues tokens only for qa-* @rentyourride.ca accounts', () => {
    assert.equal(qaAccountEmail('qa-fresh@rentyourride.ca'), 'qa-fresh@rentyourride.ca');
    assert.equal(qaAccountEmail(' QA-Guest@RentYourRide.ca '), 'qa-guest@rentyourride.ca');
    assert.equal(qaAccountEmail('qa-host-new@rentyourride.ca'), 'qa-host-new@rentyourride.ca');
    assert.equal(qaAccountEmail('qa-host+s3@rentyourride.ca'), 'qa-host+s3@rentyourride.ca');
    assert.equal(qaAccountEmail('mike_moe120@hotmail.com'), null);
    assert.equal(qaAccountEmail('qa-guest@gmail.com'), null);
    assert.equal(qaAccountEmail('guest@rentyourride.ca'), null);
    assert.equal(qaAccountEmail('qa-@rentyourride.ca'), null);
    assert.equal(qaAccountEmail('notqa-guest@rentyourride.ca'), null);
  });
});
