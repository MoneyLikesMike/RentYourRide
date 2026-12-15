import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const dir = join(__dirname);

describe('EMAIL_REDIRECT_QA_TO in the deploy scripts', () => {
  it('the prod deploy refuses it before doing anything', () => {
    const run = spawnSync('bash', [join(dir, 'deploy-prod-ec2.sh')], {
      env: { PATH: process.env.PATH, EMAIL_REDIRECT_QA_TO: 'okoyem@rentyourride.ca' },
      encoding: 'utf8',
    });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /REFUSING to deploy to production: EMAIL_REDIRECT_QA_TO/);
  });
  it('the prod deploy also refuses it when it is in the prod secret', () => {
    assert.match(readFileSync(join(dir, 'deploy-prod-ec2.sh'), 'utf8'), /\.EMAIL_REDIRECT_QA_TO \/\/ empty/);
  });
  it('the bedev deploy turns it on, to the QA inbox, unless overridden', () => {
    assert.match(readFileSync(join(dir, 'deploy-dev-ec2.sh'), 'utf8'), /EMAIL_REDIRECT_QA_TO=\$\{EMAIL_REDIRECT_QA_TO-okoyem@rentyourride\.ca\}/);
  });
});
