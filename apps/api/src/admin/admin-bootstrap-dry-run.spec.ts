import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { adminBootstrapDryRun } from './admin-bootstrap-dry-run';

describe('adminBootstrapDryRun', () => {
  it('honours ADMIN_BOOTSTRAP_DRY_RUN=1', () => {
    assert.equal(
      adminBootstrapDryRun((key) =>
        key === 'ADMIN_BOOTSTRAP_DRY_RUN' ? '1' : 'https://bedev.rentyourride.ca',
      ),
      true,
    );
  });

  it('honours ADMIN_BOOTSTRAP_DRY_RUN=0 even on production URL', () => {
    assert.equal(
      adminBootstrapDryRun((key) =>
        key === 'ADMIN_BOOTSTRAP_DRY_RUN'
          ? '0'
          : 'https://backend.rentyourride.ca',
      ),
      false,
    );
  });

  it('defaults on when PUBLIC_BASE_URL is production backend', () => {
    assert.equal(
      adminBootstrapDryRun((key) =>
        key === 'PUBLIC_BASE_URL' ? 'https://backend.rentyourride.ca' : undefined,
      ),
      true,
    );
  });

  it('defaults off on bedev', () => {
    assert.equal(
      adminBootstrapDryRun((key) =>
        key === 'PUBLIC_BASE_URL' ? 'https://bedev.rentyourride.ca' : undefined,
      ),
      false,
    );
  });
});
