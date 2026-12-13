import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Logger } from '@nestjs/common';
import { AuthService } from './auth.service';
import { GoogleAuthService } from './google-auth.service';
import { hashOpaque } from '../common/crypto.util';
import { MAX_OTP_ATTEMPTS, OTP_LOCKED_MESSAGE } from './otp-attempts';

type Row = Record<string, any>;

function fakeRepo(rows: Row[], make: (data: Row) => Row = (d) => ({ ...d })) {
  return {
    rows,
    findOne: async ({ where }: { where: Row }) =>
      rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null,
    create: (data: Row) => make(data),
    save: async (data: Row | Row[]) => {
      for (const row of Array.isArray(data) ? data : [data]) {
        if (!rows.includes(row)) rows.push(row);
      }
      return data;
    },
    delete: async (where: Row) => {
      for (let i = rows.length - 1; i >= 0; i--) {
        if (Object.entries(where).every(([k, v]) => rows[i][k] === v)) rows.splice(i, 1);
      }
    },
  };
}

function build(users: Row[], appleProfile?: Row) {
  const refresh = fakeRepo([]);
  const emailTokens = fakeRepo([]);
  const service = new AuthService(
    fakeRepo(users, (d) => ({ id: `new-${users.length + 1}`, toPublicDto: () => ({}), ...d })) as any,
    refresh as any,
    fakeRepo([]) as any,
    emailTokens as any,
    { signAsync: async () => 'access-token' } as any,
    { get: (key: string) => (key === 'JWT_SECRET' ? 'a'.repeat(20) + 'bcdefghijklmnop12345' : undefined) } as any,
    { voiceConfigured: () => false } as any,
    {} as any,
    { verifyIdentityToken: async () => appleProfile } as any,
    { verifyEmail: async () => true, emailVerifiedWelcome: async () => undefined } as any,
    { upsertSubscriberAsync: () => undefined } as any,
    { restoreIfPendingDeletion: async () => false, applyReferralCodeIfPresent: async () => undefined } as any,
  );
  return { service, users, refresh, emailTokens };
}

const victim = () => ({
  id: 'u-victim',
  email: 'victim@example.com',
  role: 'guest',
  passwordHash: 'hash',
  appleSub: null,
  googleSub: null,
  firstName: 'Vic',
  lastName: 'Tim',
  deletedAt: null,
});
const admin = () => ({ ...victim(), id: 'u-admin', email: 'admin@example.com', role: 'admin' });

describe('Apple sign-in never trusts a client email', () => {
  it('refuses when the token has no email and the client names an existing account', async () => {
    const { service, users, refresh } = build([victim(), admin()], { sub: 'attacker-sub', email: null });
    for (const target of ['victim@example.com', 'admin@example.com', ' ADMIN@Example.com ']) {
      await assert.rejects(
        service.loginWithApple({ identityToken: 'x', email: target }),
        /link Apple in settings/,
      );
    }
    assert.equal(users.find((u) => u.id === 'u-admin')!.appleSub, null);
    assert.equal(users.find((u) => u.id === 'u-victim')!.appleSub, null);
    assert.equal(refresh.rows.length, 0, 'no session was issued');
    assert.equal(users.length, 2, 'no account was created');
  });

  it('creates a new unverified account when the client email is not registered', async () => {
    const { service, users } = build([victim()], { sub: 'new-sub', email: null });
    const out = await service.loginWithApple({ identityToken: 'x', email: 'fresh@example.com', firstName: 'Fre' });
    assert.equal(out.isNewUser, true);
    const created = users.find((u) => u.email === 'fresh@example.com')!;
    assert.equal(created.appleSub, 'new-sub');
    assert.equal(created.emailVerified, false);
  });

  it('signs in the account that already has this appleSub', async () => {
    const owner = { ...victim(), appleSub: 'known-sub' };
    const { service } = build([owner], { sub: 'known-sub', email: null });
    const out = await service.loginWithApple({ identityToken: 'x', email: 'someone-else@example.com' });
    assert.equal(out.user.id, 'u-victim');
    assert.equal(out.isNewUser, false);
  });

  it('links by the email claim inside the verified token', async () => {
    const { service, users } = build([victim()], { sub: 'real-sub', email: 'victim@example.com', emailVerified: true });
    const out = await service.loginWithApple({ identityToken: 'x', email: 'ignored@example.com' });
    assert.equal(out.user.id, 'u-victim');
    assert.equal(users[0].appleSub, 'real-sub');
  });

  it('ignores a client email when the token has its own', async () => {
    const { service, users } = build([victim(), admin()], { sub: 's', email: 'brand-new@example.com', emailVerified: true });
    const out = await service.loginWithApple({ identityToken: 'x', email: 'admin@example.com' });
    assert.equal(out.isNewUser, true);
    assert.equal(out.user.email, 'brand-new@example.com');
    assert.equal(users.find((u) => u.id === 'u-admin')!.appleSub, null);
  });

  it('never links a provider into an admin account by email', async () => {
    const { service, users } = build([admin()], { sub: 's', email: 'admin@example.com', emailVerified: true });
    await assert.rejects(service.loginWithApple({ identityToken: 'x' }), /link Apple in settings/);
    assert.equal(users[0].appleSub, null);
  });

  it('does not re-link an account that already has a different appleSub', async () => {
    const owner = { ...victim(), appleSub: 'owner-sub' };
    const { service, users } = build([owner], { sub: 'other-sub', email: 'victim@example.com', emailVerified: true });
    await assert.rejects(service.loginWithApple({ identityToken: 'x' }), /link Apple in settings/);
    assert.equal(users[0].appleSub, 'owner-sub');
  });
});

describe('Google sign-in needs a verified email', () => {
  const verify = async (payload: Row) => {
    const google = new GoogleAuthService({
      get: (k: string) => (k === 'GOOGLE_OAUTH_WEB_CLIENT_ID' ? 'web-client' : undefined),
    } as any);
    (google as any).client = { verifyIdToken: async () => ({ getPayload: () => payload }) };
    return google.verifyIdToken('token');
  };
  const base = { sub: 'g1', email: 'Person@Example.com', given_name: 'P', family_name: 'S', iat: 1 };

  it('rejects email_verified false, missing, or a string', async () => {
    for (const email_verified of [false, undefined, 'true']) {
      await assert.rejects(verify({ ...base, email_verified }), /not verified/);
    }
  });

  it('accepts email_verified true', async () => {
    const profile = await verify({ ...base, email_verified: true });
    assert.equal(profile.email, 'person@example.com');
  });
});

describe('codes lock after five wrong tries', () => {
  it('phone code', async () => {
    const user: Row = {
      id: 'p1',
      phoneOtpHash: hashOpaque('123456'),
      otpExpiresAt: new Date(Date.now() + 60_000),
      phoneOtpAttempts: 0,
      toPublicDto: () => ({}),
    };
    const { service } = build([user]);
    for (let i = 1; i < MAX_OTP_ATTEMPTS; i++) {
      await assert.rejects(service.finishPhoneVerification('p1', '000000'), /Incorrect verification code/);
    }
    await assert.rejects(service.finishPhoneVerification('p1', '000000'), new RegExp(OTP_LOCKED_MESSAGE.slice(0, 20)));
    assert.equal(user.phoneOtpHash, null);
    await assert.rejects(service.finishPhoneVerification('p1', '123456'), /expired/i);
    assert.equal(user.phoneVerified, undefined);
  });

  it('phone code still works before the limit', async () => {
    const user: Row = {
      id: 'p2',
      phoneOtpHash: hashOpaque('123456'),
      otpExpiresAt: new Date(Date.now() + 60_000),
      phoneOtpAttempts: 0,
      toPublicDto: () => ({}),
    };
    const { service } = build([user]);
    for (let i = 1; i < MAX_OTP_ATTEMPTS; i++) {
      await assert.rejects(service.finishPhoneVerification('p2', '000000'));
    }
    const ok = await service.finishPhoneVerification('p2', '123456');
    assert.equal(ok.success, true);
    assert.equal(user.phoneOtpAttempts, 0);
  });

  it('email code', async () => {
    const user: Row = { id: 'e1', emailVerified: false, toPublicDto: () => ({}) };
    const { service, emailTokens } = build([user]);
    emailTokens.rows.push({
      userId: 'e1',
      purpose: 'otp',
      tokenHash: hashOpaque('654321'),
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
    });
    for (let i = 1; i < MAX_OTP_ATTEMPTS; i++) {
      await assert.rejects(service.finishEmailVerification('e1', '111111'), /Incorrect or expired/);
    }
    await assert.rejects(service.finishEmailVerification('e1', '111111'), /Too many incorrect codes/);
    assert.equal(emailTokens.rows.length, 0, 'the code is gone');
    await assert.rejects(service.finishEmailVerification('e1', '654321'), /Incorrect or expired/);
    assert.equal(user.emailVerified, false);
  });
});

describe('admin login logging', () => {
  it('logs a failed admin login with the email and ip', async () => {
    const { service } = build([]);
    const warnings: string[] = [];
    (service as any).log = { warn: (m: string) => warnings.push(m), log: () => undefined } as unknown as Logger;
    await assert.rejects(service.adminLogin('Nope@Example.com', 'pw', '203.0.113.9'), /Invalid credentials/);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /FAILED admin login nope@example\.com ip=203\.0\.113\.9/);
  });
});
