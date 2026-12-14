import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConfigService } from '@nestjs/config';
import { PinpointService } from './pinpoint.service';
import { renderEmail, renderTemplate } from './email-render';
import { formatFromAddress, sesTransactionalInput } from './email-send';
import { TemplateName } from './template-names';
import { loadV2 } from './email-v2-test-utils';

describe('From header', () => {
  it('shows the brand name with the address', () => {
    assert.equal(formatFromAddress('donotreply@rentyourride.ca'), 'Rent Your Ride <donotreply@rentyourride.ca>');
    assert.equal(formatFromAddress('donotreply+dev@rentyourride.ca'), 'Rent Your Ride <donotreply+dev@rentyourride.ca>');
  });
  it('leaves an address that already has a name alone, and strips quotes from the name', () => {
    assert.equal(formatFromAddress('Support <help@rentyourride.ca>'), 'Support <help@rentyourride.ca>');
    assert.equal(formatFromAddress('a@b.ca', 'Ride "Co"'), 'Ride Co <a@b.ca>');
    assert.equal(formatFromAddress('  '), '');
  });
});

describe('email-render.ts is the same renderer as the preview/test one', async () => {
  const { render, emails, commonSample } = await loadV2();
  for (const def of emails) {
    it(def.name, () => {
      const vars = { ...commonSample, ...def.sample };
      const mine = renderEmail(def.name, vars);
      const entry = (require('../../email-templates/templates.json') as Array<{ name: string; textPart: string }>).find(
        (e) => e.name === def.name,
      )!;
      assert.equal(mine.subject, render.renderTemplate(def.subject, vars));
      assert.equal(mine.text, render.renderTemplate(entry.textPart, vars));
      assert.equal(mine.html, render.renderTemplate(require('node:fs').readFileSync(`${__dirname}/../../email-templates/html/${def.name}.html`, 'utf8'), vars));
      assert.doesNotMatch(mine.html, /\{\{|\}\}/);
    });
  }

  it('handles {{#eq}} with and without else, and throws on a missing variable', () => {
    assert.equal(renderTemplate("a{{#eq X ''}}EMPTY{{else}}FULL{{/eq}}b", { X: [''] }), 'aEMPTYb');
    assert.equal(renderTemplate("a{{#eq X ''}}EMPTY{{else}}FULL{{/eq}}b", { X: ['x'] }), 'aFULLb');
    assert.equal(renderTemplate("a{{#eq X ''}}EMPTY{{/eq}}b", { X: ['x'] }), 'ab');
    assert.throws(() => renderTemplate('{{Nope}}', {}), /Missing template variable: Nope/);
    assert.throws(() => renderEmail('NotATemplate', {}), /Unknown email template/);
  });
});

describe('SES send input', () => {
  it('turns click tracking off and open tracking on for the message and keeps the From display name', () => {
    const email = { subject: 'S', html: '<p>h</p>', text: 't' };
    const input = sesTransactionalInput({ from: 'Rent Your Ride <donotreply@rentyourride.ca>', to: 'a@b.ca', email });
    assert.equal(input.FromEmailAddress, 'Rent Your Ride <donotreply@rentyourride.ca>');
    assert.deepEqual(input.Destination, { ToAddresses: ['a@b.ca'] });
    assert.deepEqual(input.ConfigurationOverrides?.Tracking, { ClickTrackingEnabled: 'DISABLED', OpenTrackingEnabled: 'ENABLED' });
    assert.equal(input.Content?.Simple?.Body?.Html?.Data, '<p>h</p>');
    assert.equal(input.Content?.Simple?.Body?.Text?.Data, 't');
  });
});

describe('PinpointService email goes out through SES only', async () => {
  const { emails, commonSample } = await loadV2();
  const def = emails.find((e) => e.name === TemplateName.YourTripEndsIn2HoursGuest)!;
  const subs = Object.fromEntries(Object.entries({ ...commonSample, ...def.sample }).map(([k, v]) => [k, [String(v)]]));

  const make = (env: Record<string, string>) => {
    const svc = new PinpointService({ get: (k: string) => env[k] } as unknown as ConfigService);
    const sesCalls: any[] = [];
    return { svc, sesCalls, fake: (ses: (i: any) => Promise<any>) => {
      (svc as any).ses = { send: async (c: any) => { sesCalls.push(c.input); return ses(c.input); } };
    } };
  };
  const ENV = { AWS_REGION: 'us-east-2', AWS_PINPOINT_SENDER_ADDRESS: 'donotreply+dev@rentyourride.ca' };

  it('renders here and sends through SES: click tracking off, open tracking on, brand From name', async () => {
    const t = make(ENV);
    t.fake(async () => ({ MessageId: 'id1' }));
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, subs), true);
    const input = t.sesCalls[0];
    assert.equal(input.FromEmailAddress, 'Rent Your Ride <donotreply+dev@rentyourride.ca>');
    assert.deepEqual(input.ConfigurationOverrides.Tracking, { ClickTrackingEnabled: 'DISABLED', OpenTrackingEnabled: 'ENABLED' });
    assert.equal(input.Content.Simple.Subject.Data, 'Your Trip Ends In 2 Hours ⏰');
    assert.match(input.Content.Simple.Body.Html.Data, /Amara/);
    assert.doesNotMatch(input.Content.Simple.Body.Html.Data, /awstrack|\{\{/);
  });

  it('prefers EMAIL_FROM_ADDRESS, and defaults by environment', async () => {
    const t = make({ AWS_REGION: 'us-east-2', EMAIL_FROM_ADDRESS: 'hello@rentyourride.ca', AWS_PINPOINT_SENDER_ADDRESS: 'old@rentyourride.ca' });
    t.fake(async () => ({}));
    await t.svc.sendTemplateEmail('a@b.ca', def.name, subs);
    assert.equal(t.sesCalls[0].FromEmailAddress, 'Rent Your Ride <hello@rentyourride.ca>');
    const prod = make({ AWS_REGION: 'us-east-2', PUBLIC_BASE_URL: 'https://backend.rentyourride.ca' });
    prod.fake(async () => ({}));
    await prod.svc.sendTemplateEmail('a@b.ca', def.name, subs);
    assert.equal(prod.sesCalls[0].FromEmailAddress, 'Rent Your Ride <donotreply@rentyourride.ca>');
  });

  it('does not retry anywhere else when SES fails, and counts the failure', async () => {
    const t = make(ENV);
    t.fake(async () => { throw new Error('boom'); });
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, subs), false);
    assert.equal(t.sesCalls.length, 1);
    assert.equal(t.svc.recentEmailFailureCount(60_000), 1);
  });

  it('does not send when a variable is missing or the template is unknown', async () => {
    const t = make(ENV);
    t.fake(async () => ({}));
    const { 'Notice.ReturnTime': _drop, ...rest } = subs;
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, rest), false);
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', 'NotATemplate', subs), false);
    assert.equal(t.sesCalls.length, 0);
  });

  it('sends plain-text mail (support replies, admin alerts) through SES with the same From and tracking', async () => {
    const t = make(ENV);
    t.fake(async () => ({}));
    assert.equal(await t.svc.sendSimpleEmail('a@b.ca', 'Hi', 'Body', 'help@rentyourride.ca'), true);
    const input = t.sesCalls[0];
    assert.equal(input.FromEmailAddress, 'Rent Your Ride <donotreply+dev@rentyourride.ca>');
    assert.deepEqual(input.ReplyToAddresses, ['help@rentyourride.ca']);
    assert.equal(input.Content.Simple.Body.Text.Data, 'Body');
    assert.equal(input.ConfigurationOverrides.Tracking.ClickTrackingEnabled, 'DISABLED');
  });

  it('has no Pinpoint client any more', () => {
    const t = make(ENV);
    assert.equal((t.svc as any).pinpoint, undefined);
  });
});
