import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  alwaysEmailTopic,
  normalizeNotificationSettings,
  resolveNotificationPrefs,
  topicAllows,
} from './notification-prefs';

describe('notification prefs', () => {
  it('defaults channels on and news off', () => {
    const p = resolveNotificationPrefs(null);
    assert.equal(p.textNotif, true);
    assert.equal(p.emailNotif, true);
    assert.equal(p.pushNotif, true);
    assert.equal(p.messages, true);
    assert.equal(p.hosting, true);
    assert.equal(p.reminders, true);
    assert.equal(p.news, false);
  });

  it('topic off blocks the topic; trips/account always allow', () => {
    const prefs = resolveNotificationPrefs({
      messages: false,
      hosting: false,
      reminders: false,
    });
    assert.equal(topicAllows('messages', prefs), false);
    assert.equal(topicAllows('hosting', prefs), false);
    assert.equal(topicAllows('reminders', prefs), false);
    assert.equal(topicAllows('trips', prefs), true);
    assert.equal(topicAllows('account', prefs), true);
  });

  it('trips and account always email', () => {
    assert.equal(alwaysEmailTopic('trips'), true);
    assert.equal(alwaysEmailTopic('account'), true);
    assert.equal(alwaysEmailTopic('messages'), false);
  });

  it('normalizes unknown keys with defaults', () => {
    const n = normalizeNotificationSettings({ textNotif: false, news: true });
    assert.equal(n.textNotif, false);
    assert.equal(n.news, true);
    assert.equal(n.messages, true);
  });
});
