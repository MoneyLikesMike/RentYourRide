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
  it('turns click tracking off for the message and keeps the From display name', () => {
    const email = { subject: 'S', html: '<p>h</p>', text: 't' };
    const input = sesTransactionalInput({ from: 'Rent Your Ride <donotreply@rentyourride.ca>', to: 'a@b.ca', email });
    assert.equal(input.FromEmailAddress, 'Rent Your Ride <donotreply@rentyourride.ca>');
    assert.deepEqual(input.Destination, { ToAddresses: ['a@b.ca'] });
    assert.equal(input.ConfigurationOverrides?.Tracking?.ClickTrackingEnabled, 'DISABLED');
    assert.equal(input.Content?.Simple?.Body?.Html?.Data, '<p>h</p>');
    assert.equal(input.Content?.Simple?.Body?.Text?.Data, 't');
  });
});

describe('PinpointService.sendTemplateEmail with EMAIL_TRANSPORT=ses', async () => {
  const { emails, commonSample } = await loadV2();
  const def = emails.find((e) => e.name === TemplateName.YourTripEndsIn2HoursGuest)!;
  const subs = Object.fromEntries(Object.entries({ ...commonSample, ...def.sample }).map(([k, v]) => [k, [String(v)]]));

  const make = (env: Record<string, string>) => {
    const svc = new PinpointService({ get: (k: string) => env[k] } as unknown as ConfigService);
    const sesCalls: any[] = [];
    const pinpointCalls: any[] = [];
    return { svc, sesCalls, pinpointCalls, fake: (ses: (i: any) => Promise<any>, pin?: (i: any) => Promise<any>) => {
      (svc as any).ses = { send: async (c: any) => { sesCalls.push(c.input); return ses(c.input); } };
      (svc as any).pinpoint = { send: async (c: any) => { pinpointCalls.push(c.input); return pin ? pin(c.input) : { MessageResponse: { Result: { 'a@b.ca': { DeliveryStatus: 'SUCCESSFUL' } } } }; } };
    } };
  };
  const ENV = { AWS_REGION: 'us-east-2', AWS_PINPOINT_APP_ID: 'app', EMAIL_TRANSPORT: 'ses', AWS_PINPOINT_SENDER_ADDRESS: 'donotreply+dev@rentyourride.ca' };

  it('renders here and sends through SES with click tracking off and the brand From name', async () => {
    const t = make(ENV);
    t.fake(async () => ({ MessageId: 'id1' }));
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, subs), true);
    assert.equal(t.pinpointCalls.length, 0);
    const input = t.sesCalls[0];
    assert.equal(input.FromEmailAddress, 'Rent Your Ride <donotreply+dev@rentyourride.ca>');
    assert.equal(input.ConfigurationOverrides.Tracking.ClickTrackingEnabled, 'DISABLED');
    assert.equal(input.Content.Simple.Subject.Data, 'Your Trip Ends In 2 Hours ⏰');
    assert.match(input.Content.Simple.Body.Html.Data, /Amara/);
    assert.doesNotMatch(input.Content.Simple.Body.Html.Data, /awstrack|\{\{/);
  });

  it('falls back to Pinpoint (still with the From name) when SES fails', async () => {
    const t = make(ENV);
    t.fake(async () => { throw new Error('boom'); });
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, subs), true);
    assert.equal(t.sesCalls.length, 1);
    assert.equal(t.pinpointCalls[0].MessageRequest.MessageConfiguration.EmailMessage.FromAddress, 'Rent Your Ride <donotreply+dev@rentyourride.ca>');
  });

  it('does not send when a variable is missing (Pinpoint would drop it too)', async () => {
    const t = make(ENV);
    t.fake(async () => ({}));
    const { 'Notice.ReturnTime': _drop, ...rest } = subs;
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, rest), false);
    assert.equal(t.sesCalls.length + t.pinpointCalls.length, 0);
  });

  it('uses Pinpoint when the transport is not ses, with the From name', async () => {
    const t = make({ ...ENV, EMAIL_TRANSPORT: 'pinpoint' });
    t.fake(async () => ({}));
    assert.equal(await t.svc.sendTemplateEmail('a@b.ca', def.name, subs), true);
    assert.equal(t.sesCalls.length, 0);
    assert.equal(t.pinpointCalls[0].MessageRequest.MessageConfiguration.EmailMessage.FromAddress, 'Rent Your Ride <donotreply+dev@rentyourride.ca>');
  });
});
