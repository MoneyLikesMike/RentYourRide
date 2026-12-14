import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import {
  brandedReturnEmailsEnabled,
  returnEmailTemplate,
  returnNoticeEmailVars,
  sendBrandedEmail,
  termsUpdateEmailVars,
} from './notice-email-vars';
import { TemplateName } from './template-names';
import type { PinpointSubstitutions } from './template-variables.builder';
import { returnNoticeBody, type ReturnNoticeKind } from './trip-push-copy';

const ROOT = join(__dirname, '..', '..', 'email-templates');
type Entry = { name: string; subject: string; htmlFile: string; textPart: string };
const manifest: Entry[] = JSON.parse(readFileSync(join(ROOT, 'templates.json'), 'utf8'));

/** Templates added for the return notices and the Terms update. */
const NEW_TEMPLATES = [
  TemplateName.YourTripEndsIn2HoursGuest,
  TemplateName.YourTripEndsIn30MinutesGuest,
  TemplateName.YourReturnTimeHasPassedGuest,
  TemplateName.YourGuestHasntReturnedYourRideHost,
  TemplateName.YoureOverTwoHoursLateGuest,
  TemplateName.TermsUpdateNotice,
];

const htmlOf = (e: Entry) => readFileSync(join(ROOT, e.htmlFile), 'utf8');

/** Variables a template renders, excluding Handlebars helpers. Pinpoint drops the email if any is missing. */
function renderedVars(text: string): string[] {
  const vars = new Set<string>();
  for (const m of text.matchAll(/\{\{\s*(?:#eq\s+)?([A-Za-z][\w.]*)/g)) {
    if (m[1] !== 'else') vars.add(m[1]);
  }
  return [...vars];
}

const bookingVars: PinpointSubstitutions = {
  'Host.FirstName': ['Michael'],
  'Renter.FirstName': ['Alex'],
  'Vehicle.Model': ['2019 Honda Civic'],
  'Vehicle.CoverImage': ['https://x/y.jpg'],
  'Booking.StartDate': ['December 18, 2026 at 12:00 PM CT'],
  'Booking.EndDate': ['December 20, 2026 at 12:00 PM CT'],
};
const input = { bookingVars, bookingId: 'b-1', webOrigin: 'https://www.rentyourride.ca/' };

describe('template manifest', () => {
  it('names are unique and every entry has a subject, text part and html file', () => {
    const names = manifest.map((e) => e.name);
    assert.equal(new Set(names).size, names.length);
    for (const e of manifest) {
      assert.ok(e.subject.trim(), `${e.name} subject`);
      assert.ok(e.textPart.trim(), `${e.name} textPart`);
      assert.ok(existsSync(join(ROOT, e.htmlFile)), `${e.name} html file ${e.htmlFile}`);
    }
  });

  it('every new TemplateName is defined in templates.json with an html file', () => {
    for (const name of NEW_TEMPLATES) {
      const entry = manifest.find((e) => e.name === name);
      assert.ok(entry, `${name} missing from templates.json`);
      assert.ok(htmlOf(entry).includes('</html>'), `${name} html looks incomplete`);
    }
  });

  it('new templates are unique enum values', () => {
    assert.equal(new Set(NEW_TEMPLATES).size, NEW_TEMPLATES.length);
    for (const name of NEW_TEMPLATES) assert.equal((TemplateName as Record<string, string>)[name], name);
  });

  it('new templates use guest, host and ride wording', () => {
    for (const name of NEW_TEMPLATES) {
      const entry = manifest.find((e) => e.name === name)!;
      const visible = (entry.subject + ' ' + entry.textPart + ' ' + htmlOf(entry))
        .replace(/<style[\s\S]*?<\/style>/g, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\{\{[^}]*\}\}/g, ' ');
      assert.doesNotMatch(visible, /\b(renter|owner|customer service|customers?)\b/i, `${name} wording`);
    }
  });
});

describe('return notice emails', () => {
  const cases: Array<[ReturnNoticeKind, 'guest' | 'host', TemplateName]> = [
    ['reminder2h', 'guest', TemplateName.YourTripEndsIn2HoursGuest],
    ['reminder30m', 'guest', TemplateName.YourTripEndsIn30MinutesGuest],
    ['lateGuest', 'guest', TemplateName.YourReturnTimeHasPassedGuest],
    ['lateHost', 'guest', TemplateName.YourReturnTimeHasPassedGuest],
    ['followUpGuest', 'guest', TemplateName.YoureOverTwoHoursLateGuest],
    ['lateHost', 'host', TemplateName.YourGuestHasntReturnedYourRideHost],
  ];

  for (const [kind, audience, template] of cases) {
    it(`${template} (${kind} -> ${audience}) gets every variable it renders`, () => {
      assert.equal(returnEmailTemplate(kind, audience), template);
      const vars = returnNoticeEmailVars({ ...input, kind, audience });
      const entry = manifest.find((e) => e.name === template)!;
      const needed = [...renderedVars(htmlOf(entry)), ...renderedVars(entry.textPart), ...renderedVars(entry.subject)];
      assert.deepEqual(
        needed.filter((v) => !(v in vars)),
        [],
        `${template} is missing variables`,
      );
    });
  }

  it('passes the policy sentence through, so the copy stays single-sourced', () => {
    const get = (kind: ReturnNoticeKind, audience: 'guest' | 'host', key: string) =>
      returnNoticeEmailVars({ ...input, kind, audience })[key]?.[0];
    assert.equal(get('reminder2h', 'guest', 'Notice.Message'), POLICY_COPY.reminder2h);
    assert.equal(get('reminder30m', 'guest', 'Notice.Message'), POLICY_COPY.reminder30m);
    assert.equal(get('lateGuest', 'guest', 'Notice.Message'), POLICY_COPY.lateNoticeGuest);
    assert.equal(get('followUpGuest', 'guest', 'Notice.Message'), POLICY_COPY.lateFollowUpGuest);
    assert.equal(get('lateHost', 'host', 'Notice.Message'), POLICY_COPY.lateNoticeHost);
    assert.equal(get('reminder2h', 'guest', 'Notice.Detail'), POLICY_COPY.graceNote);
    assert.equal(get('lateHost', 'host', 'Notice.Detail'), POLICY_COPY.lateChargeHostNote);
    for (const [kind, audience] of [['reminder2h', 'guest'], ['lateHost', 'host']] as const) {
      assert.equal(get(kind, audience, 'Notice.Message'), returnNoticeBody(kind));
    }
  });

  it('a guest never gets the host wording, even for the lateHost kind', () => {
    const v = returnNoticeEmailVars({ ...input, kind: 'lateHost', audience: 'guest' });
    assert.equal(v['Notice.Message'][0], POLICY_COPY.lateNoticeGuest);
    assert.equal(v['Notice.Detail'][0], POLICY_COPY.lateExtensionAgreement);
  });

  it('links to the trip and carries the ride and return time', () => {
    const v = returnNoticeEmailVars({ ...input, kind: 'reminder2h', audience: 'guest' });
    assert.deepEqual(v['Notice.Url'], ['https://www.rentyourride.ca/profile/trips/b-1']);
    assert.deepEqual(v['Vehicle.Model'], ['2019 Honda Civic']);
    assert.deepEqual(v['Vehicle.CoverImage'], ['https://x/y.jpg']);
    assert.deepEqual(v['Booking.EndDate'], ['December 20, 2026 at 12:00 PM CT']);
  });

  it('falls back to a friendly name when a first name is missing', () => {
    const blank = { ...bookingVars, 'Renter.FirstName': [' '], 'Host.FirstName': [''] };
    const guest = returnNoticeEmailVars({ ...input, bookingVars: blank, kind: 'reminder2h', audience: 'guest' });
    assert.deepEqual(guest['Renter.FirstName'], ['there']);
    const host = returnNoticeEmailVars({ ...input, bookingVars: blank, kind: 'lateHost', audience: 'host' });
    assert.deepEqual(host['Renter.FirstName'], ['Your guest']);
    assert.deepEqual(host['Host.FirstName'], ['there']);
  });

  it('never lets a value carry Handlebars braces', () => {
    const v = returnNoticeEmailVars({
      ...input,
      bookingVars: { ...bookingVars, 'Vehicle.Model': ['{{Evil}}'] },
      kind: 'reminder2h',
      audience: 'guest',
    });
    assert.doesNotMatch(JSON.stringify(v), /\{\{|\}\}/);
  });
});

describe('BRANDED_RETURN_EMAILS flag', () => {
  it('is on only for "1"', () => {
    assert.equal(brandedReturnEmailsEnabled('1'), true);
    assert.equal(brandedReturnEmailsEnabled(' 1 '), true);
    for (const off of [undefined, null, '', '0', 'true', 'yes']) {
      assert.equal(brandedReturnEmailsEnabled(off), false, String(off));
    }
  });
});

describe('sendBrandedEmail', () => {
  const vars: PinpointSubstitutions = { a: ['b'] };
  it('returns true when the template send is delivered', async () => {
    const calls: unknown[][] = [];
    const ok = await sendBrandedEmail(
      { sendTemplateEmail: async (...args) => (calls.push(args), true) },
      'a@b.c',
      TemplateName.YourTripEndsIn2HoursGuest,
      vars,
    );
    assert.equal(ok, true);
    assert.deepEqual(calls, [['a@b.c', 'YourTripEndsIn2HoursGuest', vars]]);
  });

  it('returns false when it is not delivered or throws, so the caller falls back', async () => {
    const notSent = await sendBrandedEmail({ sendTemplateEmail: async () => false }, 'a@b.c', TemplateName.TermsUpdateNotice, vars);
    assert.equal(notSent, false);
    const threw = await sendBrandedEmail(
      {
        sendTemplateEmail: async () => {
          throw new Error('TemplateNotFound');
        },
      },
      'a@b.c',
      TemplateName.TermsUpdateNotice,
      vars,
    );
    assert.equal(threw, false);
  });
});

describe('termsUpdateEmailVars', () => {
  it('gets every variable the template renders', () => {
    const entry = manifest.find((e) => e.name === TemplateName.TermsUpdateNotice)!;
    const vars = termsUpdateEmailVars({ firstName: 'Alex' });
    const needed = [...renderedVars(htmlOf(entry)), ...renderedVars(entry.textPart), ...renderedVars(entry.subject)];
    assert.deepEqual(
      needed.filter((v) => !(v in vars)),
      [],
    );
  });

  it('takes the dates and sentences from the shared policy', () => {
    const v = termsUpdateEmailVars({ firstName: ' Alex ', webOrigin: 'https://app.rentyourride.ca/' });
    assert.deepEqual(v['User.FirstName'], ['Alex']);
    assert.match(v['Terms.Intro'][0], new RegExp(`take effect on ${RENTAL_POLICY.terms.effectiveLabel}`));
    assert.deepEqual(v['Terms.EffectiveLabel'], [RENTAL_POLICY.terms.effectiveLabel]);
    assert.deepEqual(v['Terms.LastUpdated'], [RENTAL_POLICY.terms.lastUpdated]);
    assert.deepEqual(v['Terms.Url'], ['https://app.rentyourride.ca/terms-conditions']);
    assert.deepEqual(v['Terms.Change1'], [POLICY_COPY.lateReturnHostCharges]);
    assert.deepEqual(v['Terms.Change2'], [POLICY_COPY.lateExtensionAgreement]);
    assert.deepEqual(v['Terms.Change4'], [POLICY_COPY.paymentMethodsRule]);
    assert.ok(POLICY_COPY.autoExtendRule.startsWith(v['Terms.Change3'][0]));
    assert.match(v['Terms.Change3'][0], /\.$/);
  });

  it('works with no options', () => {
    const v = termsUpdateEmailVars();
    assert.deepEqual(v['User.FirstName'], ['there']);
    assert.deepEqual(v['Terms.Url'], ['https://www.rentyourride.ca/terms-conditions']);
  });
});
