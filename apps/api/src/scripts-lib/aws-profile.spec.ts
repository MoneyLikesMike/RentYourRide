import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const HELPER = join(__dirname, '..', '..', '..', '..', 'scripts', 'lib', 'aws-profile.sh');

const run = (kind: string, env: Record<string, string>) =>
  spawnSync('bash', ['-c', `. "${HELPER}"; ryr_aws_profile ${kind}; printf %s "$AWS_PROFILE"`], {
    env: { PATH: process.env.PATH ?? '', ...env },
    encoding: 'utf8',
  });

describe('deploy script AWS profile guard (scripts/lib/aws-profile.sh)', () => {
  it('dev scripts default to dev and ignore an AWS_PROFILE left in the shell', () => {
    assert.equal(run('dev', {}).stdout, 'dev');
    assert.equal(run('dev', { AWS_PROFILE: 'ryr-prod', AWS_DEFAULT_PROFILE: 'ryr-prod' }).stdout, 'dev');
  });
  it('dev scripts refuse a prod profile', () => {
    const r = run('dev', { RYR_AWS_PROFILE: 'ryr-prod' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Refusing/);
  });
  it('prod scripts need the profile passed explicitly, and an ambient AWS_PROFILE is not enough', () => {
    const r = run('prod', { AWS_PROFILE: 'ryr-prod' });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /PRODUCTION script/);
    assert.equal(run('prod', { RYR_AWS_PROFILE: 'ryr-prod' }).stdout, 'ryr-prod');
  });
  it('prod scripts refuse a non-prod profile', () => {
    assert.notEqual(run('prod', { RYR_AWS_PROFILE: 'dev' }).status, 0);
  });
});
