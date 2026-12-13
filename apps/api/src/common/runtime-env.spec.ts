import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  devShortcutsEnabled,
  isAllowedCorsOrigin,
  isLiveProduction,
  resolveJwtSecret,
} from './runtime-env';
import { opsTokenDecision } from '../ops/ops-token.guard';
import { RateLimitGuard, AUTH_LIMITS, RATE_LIMIT_KEY } from './rate-limit.guard';

const STRONG = 'k3J9xQv2LmZ8pRt5WnYb7HdFgC4sAe61';
const prod = { NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://api.rentyourride.ca' };
const bedev = { NODE_ENV: 'production', PUBLIC_BASE_URL: 'https://bedev.rentyourride.ca' };

describe('JWT secret', () => {
  it('refuses to start in production without a secret', () => {
    assert.throws(() => resolveJwtSecret(undefined, prod), /JWT_SECRET is not set/);
    assert.throws(() => resolveJwtSecret('', prod), /not set/);
  });

  it('refuses the old placeholder and short or flat secrets everywhere in production', () => {
    assert.throws(() => resolveJwtSecret('dev-jwt-secret-change-me', prod), /placeholder/);
    assert.throws(() => resolveJwtSecret('short', prod), /at least 32/);
    assert.throws(() => resolveJwtSecret('a'.repeat(40), prod), /variety/);
    assert.throws(() => resolveJwtSecret('dev-jwt-secret-change-me', { NODE_ENV: 'development' }), /placeholder/);
  });

  it('accepts a strong secret', () => {
    assert.equal(resolveJwtSecret(STRONG, prod), STRONG);
  });

  it('outside production a missing secret becomes one random per-process value', () => {
    const a = resolveJwtSecret(undefined, { NODE_ENV: 'development' });
    const b = resolveJwtSecret(undefined, { NODE_ENV: 'development' });
    assert.equal(a, b);
    assert.notEqual(a, 'dev-jwt-secret-change-me');
    assert.ok(a.length >= 32);
  });
});

describe('environment checks', () => {
  it('knows live production from bedev', () => {
    assert.equal(isLiveProduction(prod), true);
    assert.equal(isLiveProduction({ NODE_ENV: 'production' }), true, 'missing base url fails closed');
    assert.equal(isLiveProduction(bedev), false);
    assert.equal(isLiveProduction({ NODE_ENV: 'development' }), false);
  });

  it('dev shortcuts never work on live production', () => {
    assert.equal(devShortcutsEnabled({ ...prod, ALLOW_DEV_SHORTCUTS: '1' }), false);
    assert.equal(devShortcutsEnabled({ ...bedev, ALLOW_DEV_SHORTCUTS: '1' }), true);
    assert.equal(devShortcutsEnabled({ ...bedev }), false);
  });
});

describe('CORS', () => {
  it('allows our sites and requests without an Origin', () => {
    for (const o of [undefined, 'https://rentyourride.ca', 'https://www.rentyourride.ca', 'https://admin.rentyourride.ca', 'https://fedev.rentyourride.ca']) {
      assert.equal(isAllowedCorsOrigin(o, prod), true, String(o));
    }
  });

  it('refuses other sites, lookalikes and plain http', () => {
    for (const o of ['https://evil.example', 'https://rentyourride.ca.evil.example', 'https://evilrentyourride.ca', 'http://www.rentyourride.ca', 'http://localhost:3000']) {
      assert.equal(isAllowedCorsOrigin(o, prod), false, o);
    }
  });

  it('allows localhost off live production and CORS_ORIGINS additions', () => {
    assert.equal(isAllowedCorsOrigin('http://localhost:5173', bedev), true);
    assert.equal(isAllowedCorsOrigin('https://preview.example.dev', { ...prod, CORS_ORIGINS: 'https://preview.example.dev/' }), true);
  });
});

describe('ops health token', () => {
  it('is closed in production without a token, and checks the token otherwise', () => {
    assert.equal(opsTokenDecision('anything', { NODE_ENV: 'production' }), 'disabled');
    assert.equal(opsTokenDecision('right', { NODE_ENV: 'production', OPS_HEALTH_TOKEN: 'right' }), 'ok');
    assert.equal(opsTokenDecision('wrong', { NODE_ENV: 'production', OPS_HEALTH_TOKEN: 'right' }), 'unauthorized');
    assert.equal(opsTokenDecision(undefined, { NODE_ENV: 'production', OPS_HEALTH_TOKEN: 'right' }), 'unauthorized');
    assert.equal(opsTokenDecision(undefined, { NODE_ENV: 'development' }), 'ok');
  });
});

describe('rate limit guard', () => {
  const ctx = (ip: string, email: string, options: unknown) =>
    ({
      getHandler: () => options,
      switchToHttp: () => ({
        getRequest: () => ({ headers: { 'x-forwarded-for': `9.9.9.9, ${ip}` }, body: { email } }),
      }),
    }) as any;
  const reflector = { get: (_key: string, handler: unknown) => handler } as any;

  it('blocks the 6th admin login for one email', () => {
    const guard = new RateLimitGuard(reflector);
    for (let i = 0; i < AUTH_LIMITS.adminLogin.email.max; i++) {
      assert.equal(guard.canActivate(ctx(`10.0.0.${i}`, 'a@b.com', AUTH_LIMITS.adminLogin)), true);
    }
    assert.throws(() => guard.canActivate(ctx('10.0.0.99', 'A@b.com', AUTH_LIMITS.adminLogin)), /Too many/);
    assert.equal(guard.canActivate(ctx('10.0.0.99', 'other@b.com', AUTH_LIMITS.adminLogin)), true);
  });

  it('blocks one IP that tries many emails', () => {
    const guard = new RateLimitGuard(reflector);
    for (let i = 0; i < AUTH_LIMITS.adminLogin.ip.max; i++) {
      guard.canActivate(ctx('10.1.1.1', `u${i}@b.com`, AUTH_LIMITS.adminLogin));
    }
    assert.throws(() => guard.canActivate(ctx('10.1.1.1', 'new@b.com', AUTH_LIMITS.adminLogin)), /Too many/);
  });

  it('exports a metadata key', () => {
    assert.equal(typeof RATE_LIMIT_KEY, 'string');
  });
});
