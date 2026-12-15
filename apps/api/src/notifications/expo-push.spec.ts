import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { ExpoPushService, isTooManyExperienceIds, splitByExperience } from './expo-push.service';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const A = 'ExponentPushToken[aaaa]';
const B = 'ExponentPushToken[bbbb]';
const C = 'ExponentPushToken[cccc]';
const msg = (to: string) => ({ to, body: 'hi' });

function reply(status: number, body: unknown) {
  const text = JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, text: async () => text, json: async () => body } as unknown as Response;
}

describe('Expo push: mixed projects', () => {
  it('splits a rejected request per project and delivers to both', async () => {
    const calls: string[][] = [];
    globalThis.fetch = (async (_url: unknown, init: { body: string }) => {
      const sent = (JSON.parse(init.body) as Array<{ to: string }>).map((m) => m.to);
      calls.push(sent);
      if (sent.length > 1) {
        return reply(400, {
          errors: [
            {
              code: 'PUSH_TOO_MANY_EXPERIENCE_IDS',
              message: 'mixed',
              details: { '@rentyourride/rentyourride': [A], '@old/project': [B] },
            },
          ],
        });
      }
      return reply(200, { data: [{ status: 'ok', id: 'x' }] });
    }) as unknown as typeof fetch;

    const out = await new ExpoPushService().send([msg(A), msg(B)]);
    assert.equal(out.sent, true);
    assert.deepEqual(calls, [[A, B], [A], [B]]);
  });

  it('sends unlisted tokens on their own so none is dropped', () => {
    const body = JSON.stringify({
      errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS', details: { '@a/b': [A] } }],
    });
    const groups = splitByExperience(body, [msg(A), msg(B), msg(C)]);
    assert.deepEqual(groups.map((g) => g.map((m) => m.to)), [[A], [B], [C]]);
  });

  it('falls back to one request per message when the error body is unreadable', () => {
    const groups = splitByExperience('not json', [msg(A), msg(B)]);
    assert.equal(groups.length, 2);
    assert.equal(isTooManyExperienceIds('{"errors":[{"code":"PUSH_TOO_MANY_EXPERIENCE_IDS"}]}'), true);
    assert.equal(isTooManyExperienceIds('{"errors":[]}'), false);
  });

  it('does not loop when a split request is rejected again', async () => {
    let n = 0;
    globalThis.fetch = (async () => {
      n += 1;
      return reply(400, { errors: [{ code: 'PUSH_TOO_MANY_EXPERIENCE_IDS', details: {} }] });
    }) as unknown as typeof fetch;
    const out = await new ExpoPushService().send([msg(A), msg(B)]);
    assert.equal(out.sent, false);
    assert.equal(n, 3, 'one rejected request, then one per message');
  });
});

describe('Expo push: dead devices', () => {
  it('reports DeviceNotRegistered tokens so the caller deletes them', async () => {
    globalThis.fetch = (async () =>
      reply(200, {
        data: [
          { status: 'ok', id: '1' },
          { status: 'error', message: 'gone', details: { error: 'DeviceNotRegistered' } },
        ],
      })) as unknown as typeof fetch;
    const out = await new ExpoPushService().send([msg(A), msg(B)]);
    assert.equal(out.sent, true);
    assert.deepEqual(out.deadTokens, [B]);
  });

  it('ignores tokens that are not Expo tokens', async () => {
    const out = await new ExpoPushService().send([msg('abc')]);
    assert.deepEqual(out, { sent: false, reason: 'no_expo_token' });
  });
});
