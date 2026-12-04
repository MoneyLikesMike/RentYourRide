import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';

/**
 * Behaviour tests for profile security rules that don’t need a live DB:
 * name lock after licence verify, set-password only when none, link refuse takeover.
 * Exercises UsersService methods with a stubbed TypeORM repo + auth verifiers.
 */

function makeUser(overrides: Record<string, unknown> = {}) {
  const user: Record<string, unknown> = {
    id: 'user-1',
    email: 'a@example.com',
    firstName: 'Michael',
    lastName: 'Okoye',
    aboutBio: '',
    phone: null,
    phoneVerified: false,
    phoneOtpHash: null,
    otpExpiresAt: null,
    addressLine: null,
    addressCity: null,
    addressProvince: null,
    addressPostalCode: null,
    addressCountry: null,
    licenseNumber: null,
    licenseVerified: false,
    licenseVerificationStatus: null,
    passwordHash: null,
    passwordChangedAt: null,
    googleSub: null,
    appleSub: null,
    avatarUrl: null,
    notificationSettings: {},
    toPublicDto() {
      return {
        id: this.id,
        firstName: this.firstName,
        lastName: this.lastName,
        licenseVerified: this.licenseVerified,
        hasPassword: !!this.passwordHash,
        passwordChangedAt: this.passwordChangedAt
          ? new Date(this.passwordChangedAt as Date).toISOString()
          : null,
        googleConnected: !!this.googleSub,
        appleConnected: !!this.appleSub,
        avatarUrl: this.avatarUrl ?? '',
      };
    },
    ...overrides,
  };
  return user;
}

function secondsAgo(seconds: number) {
  return Math.floor(Date.now() / 1000) - seconds;
}

async function loadService(opts: {
  user: Record<string, unknown>;
  otherByGoogle?: Record<string, unknown> | null;
  otherByApple?: Record<string, unknown> | null;
  googleSub?: string;
  appleSub?: string;
  googleIssuedAt?: number;
  appleIssuedAt?: number;
}) {
  const { UsersService } = await import('./users.service');
  const saved: Record<string, unknown>[] = [];
  const repo = {
    findOne: async (q: { where: Record<string, unknown> }) => {
      if (q.where.id === opts.user.id) return opts.user;
      if (q.where.googleSub) {
        return opts.otherByGoogle ?? null;
      }
      if (q.where.appleSub) {
        return opts.otherByApple ?? null;
      }
      return null;
    },
    save: async (u: Record<string, unknown>) => {
      saved.push({ ...u });
      return u;
    },
  };
  const googleAuth = {
    verifyIdToken: async () => ({
      sub: opts.googleSub ?? 'google-sub-1',
      email: 'g@x.com',
      issuedAt: opts.googleIssuedAt ?? secondsAgo(0),
    }),
  };
  const appleAuth = {
    verifyIdentityToken: async () => ({
      sub: opts.appleSub ?? 'apple-sub-1',
      email: 'a@x.com',
      issuedAt: opts.appleIssuedAt ?? secondsAgo(0),
    }),
  };
  const notifications = {
    passwordChanged: mock.fn(),
    phoneChanged: mock.fn(),
    signInConnected: mock.fn(),
  };
  const svc = new UsersService(
    repo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    googleAuth as never,
    appleAuth as never,
    notifications as never,
    {} as never,
  );
  return { svc, saved, notifications };
}

describe('updateProfile name lock', () => {
  it('updates first/last name when licence is not verified', async () => {
    const user = makeUser({ licenseVerified: false });
    const { svc } = await loadService({ user });
    const dto = await svc.updateProfile(user.id as string, {
      firstName: 'Mike',
      lastName: 'Moe',
    });
    assert.equal(user.firstName, 'Mike');
    assert.equal(user.lastName, 'Moe');
    assert.equal(dto.firstName, 'Mike');
  });

  it('ignores first/last name when license_verified is true', async () => {
    const user = makeUser({
      licenseVerified: true,
      firstName: 'Michael',
      lastName: 'Okoye',
    });
    const { svc } = await loadService({ user });
    await svc.updateProfile(user.id as string, {
      firstName: 'Hacker',
      lastName: 'Name',
      aboutBio: 'Hello',
    });
    assert.equal(user.firstName, 'Michael');
    assert.equal(user.lastName, 'Okoye');
    assert.equal(user.aboutBio, 'Hello');
  });
});

describe('setPassword', () => {
  it('sets a first password after a fresh Apple sign-in', async () => {
    const user = makeUser({ passwordHash: null, appleSub: 'apple-sub-1' });
    const { svc, notifications } = await loadService({ user });
    const dto = await svc.setPassword(user.id as string, 'newpass12', {
      appleIdentityToken: 'fresh-apple',
    });
    assert.ok(user.passwordHash);
    assert.ok(user.passwordChangedAt instanceof Date);
    assert.equal(dto.hasPassword, true);
    assert.equal(notifications.passwordChanged.mock.callCount(), 1);
  });

  it('refuses when a password is already set', async () => {
    const user = makeUser({ passwordHash: '$2b$10$existinghash', appleSub: 'apple-sub-1' });
    const { svc } = await loadService({ user });
    await assert.rejects(
      () =>
        svc.setPassword(user.id as string, 'newpass12', {
          appleIdentityToken: 'fresh-apple',
        }),
      (err: unknown) => err instanceof BadRequestException,
    );
  });

  it('refuses another user\'s Apple token', async () => {
    const user = makeUser({ appleSub: 'apple-sub-1' });
    const { svc, notifications } = await loadService({
      user,
      appleSub: 'someone-else',
    });
    await assert.rejects(
      () =>
        svc.setPassword(user.id as string, 'newpass12', {
          appleIdentityToken: 'other-user',
        }),
      (err: unknown) => err instanceof UnauthorizedException,
    );
    assert.equal(user.passwordHash, null);
    assert.equal(notifications.passwordChanged.mock.callCount(), 0);
  });

  it('refuses a stale Google token', async () => {
    const user = makeUser({ googleSub: 'google-sub-1' });
    const { svc, notifications } = await loadService({
      user,
      googleIssuedAt: secondsAgo(11 * 60),
    });
    await assert.rejects(
      () =>
        svc.setPassword(user.id as string, 'newpass12', {
          googleIdToken: 'stale-google',
        }),
      (err: unknown) => err instanceof UnauthorizedException,
    );
    assert.equal(user.passwordHash, null);
    assert.equal(notifications.passwordChanged.mock.callCount(), 0);
  });
});

describe('linkGoogle / linkApple takeover guard', () => {
  it('links Google when free and emails once', async () => {
    const user = makeUser();
    const { svc, notifications } = await loadService({ user, otherByGoogle: null });
    const dto = await svc.linkGoogle(user.id as string, 'token');
    assert.equal(user.googleSub, 'google-sub-1');
    assert.equal(dto.googleConnected, true);
    assert.equal(notifications.signInConnected.mock.callCount(), 1);
    assert.deepEqual(notifications.signInConnected.mock.calls[0].arguments, [
      'user-1',
      'Google',
    ]);
    await svc.linkGoogle(user.id as string, 'token');
    assert.equal(notifications.signInConnected.mock.callCount(), 1);
  });

  it('links Apple when free and emails once', async () => {
    const user = makeUser();
    const { svc, notifications } = await loadService({ user, otherByApple: null });
    await svc.linkApple(user.id as string, 'token');
    assert.equal(notifications.signInConnected.mock.callCount(), 1);
    assert.deepEqual(notifications.signInConnected.mock.calls[0].arguments, [
      'user-1',
      'Apple',
    ]);
    await svc.linkApple(user.id as string, 'token');
    assert.equal(notifications.signInConnected.mock.callCount(), 1);
  });

  it('refuses a stale Google token and does not email', async () => {
    const user = makeUser();
    const { svc, notifications } = await loadService({
      user,
      googleIssuedAt: secondsAgo(11 * 60),
    });
    await assert.rejects(
      () => svc.linkGoogle(user.id as string, 'stale'),
      (err: unknown) => err instanceof UnauthorizedException,
    );
    assert.equal(user.googleSub, null);
    assert.equal(notifications.signInConnected.mock.callCount(), 0);
  });

  it('refuses Google already used by someone else', async () => {
    const user = makeUser();
    const other = makeUser({ id: 'user-2', googleSub: 'google-sub-1' });
    const { svc, notifications } = await loadService({ user, otherByGoogle: other });
    await assert.rejects(
      () => svc.linkGoogle(user.id as string, 'token'),
      (err: unknown) =>
        err instanceof BadRequestException &&
        /already used by someone else/i.test(String((err as BadRequestException).message)),
    );
    assert.equal(notifications.signInConnected.mock.callCount(), 0);
  });

  it('refuses Apple already used by someone else', async () => {
    const user = makeUser();
    const other = makeUser({ id: 'user-2', appleSub: 'apple-sub-1' });
    const { svc, notifications } = await loadService({ user, otherByApple: other });
    await assert.rejects(
      () => svc.linkApple(user.id as string, 'token'),
      (err: unknown) =>
        err instanceof BadRequestException &&
        /already used by someone else/i.test(String((err as BadRequestException).message)),
    );
    assert.equal(notifications.signInConnected.mock.callCount(), 0);
  });
});
