import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { spokenVerificationCode, voiceCallsConfigured } from './phone-voice';
import { CURRENT_TERMS_VERSION } from './terms';

describe('voice verification code', () => {
  it('reads the digits twice, separated by commas', () => {
    assert.equal(
      spokenVerificationCode('482913'),
      'Your Rent Your Ride code is 4, 8, 2, 9, 1, 3. Again: 4, 8, 2, 9, 1, 3.',
    );
  });
});

describe('terms version', () => {
  it('keeps a dated version string', () => {
    assert.equal(CURRENT_TERMS_VERSION, '2026-11-25');
  });
});

describe('voice availability', () => {
  it('is off unless a voice number and region are set', () => {
    const prevVoice = process.env.SMS_VOICE_ORIGINATION_IDENTITY;
    const prevRegion = process.env.AWS_REGION;
    delete process.env.SMS_VOICE_ORIGINATION_IDENTITY;
    process.env.AWS_REGION = 'us-east-2';
    assert.equal(voiceCallsConfigured(), false);
    process.env.SMS_VOICE_ORIGINATION_IDENTITY = '+12045550142';
    assert.equal(voiceCallsConfigured(), true);
    if (prevVoice == null) delete process.env.SMS_VOICE_ORIGINATION_IDENTITY;
    else process.env.SMS_VOICE_ORIGINATION_IDENTITY = prevVoice;
    if (prevRegion == null) delete process.env.AWS_REGION;
    else process.env.AWS_REGION = prevRegion;
  });
});
