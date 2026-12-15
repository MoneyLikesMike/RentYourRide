import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { extractUndeliverableEmails, extractUndeliverableFromSnsMessage } from './ses-bounce';

describe('SES bounce / complaint extract', () => {
  it('marks permanent bounce recipients', () => {
    const hits = extractUndeliverableEmails({
      eventType: 'Bounce',
      bounce: {
        bounceType: 'Permanent',
        bouncedRecipients: [{ emailAddress: 'Bad@Example.com' }, { emailAddress: 'other@example.com' }],
      },
    });
    assert.deepEqual(hits, [
      { email: 'bad@example.com', reason: 'bounce' },
      { email: 'other@example.com', reason: 'bounce' },
    ]);
  });

  it('ignores transient soft bounces', () => {
    const hits = extractUndeliverableEmails({
      eventType: 'Bounce',
      bounce: {
        bounceType: 'Transient',
        bouncedRecipients: [{ emailAddress: 'soft@example.com' }],
      },
    });
    assert.deepEqual(hits, []);
  });

  it('marks complaint recipients', () => {
    const hits = extractUndeliverableEmails({
      eventType: 'Complaint',
      complaint: { complainedRecipients: [{ emailAddress: 'Nope@Example.com' }] },
    });
    assert.deepEqual(hits, [{ email: 'nope@example.com', reason: 'complaint' }]);
  });

  it('unwraps an SNS Notification Message string', () => {
    const { kind, hits } = extractUndeliverableFromSnsMessage({
      Type: 'Notification',
      Message: JSON.stringify({
        eventType: 'Bounce',
        bounce: {
          bounceType: 'Permanent',
          bouncedRecipients: [{ emailAddress: 'x@y.com' }],
        },
      }),
    });
    assert.equal(kind, 'Notification');
    assert.deepEqual(hits, [{ email: 'x@y.com', reason: 'bounce' }]);
  });

  it('surfaces SubscriptionConfirmation SubscribeURL', () => {
    const r = extractUndeliverableFromSnsMessage({
      Type: 'SubscriptionConfirmation',
      SubscribeURL: 'https://sns.example/confirm',
    });
    assert.equal(r.kind, 'SubscriptionConfirmation');
    assert.equal(r.subscribeUrl, 'https://sns.example/confirm');
    assert.deepEqual(r.hits, []);
  });
});
