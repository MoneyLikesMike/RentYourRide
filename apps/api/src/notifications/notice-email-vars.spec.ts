import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_PUBLIC_WEB_ORIGIN, publicWebOrigin } from '../common/public-web-origin';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import {
  EMAIL_BANNER_SLUGS,
  bannerUrl,
  brandedReturnEmailsEnabled,
  emailBannersEnabled,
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
  for (const m of text.matchAll(/\{\{\s*(?:#(?:eq|if)\s+)?([A-Za-z][\w.]*)/g)) {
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

  it('takes the sentences and dates from the shared policy', () => {
    const v = termsUpdateEmailVars({ firstName: ' Alex ', webOrigin: 'https://fedev.rentyourride.ca/' });
    assert.deepEqual(v['User.FirstName'], ['Alex']);
    assert.deepEqual(v['Terms.Intro'], ["We've updated our Terms of Service."]);
    assert.deepEqual(v['Terms.Effective'], [
      `These changes apply to bookings made on or after ${RENTAL_POLICY.terms.effectiveLabel}.`,
    ]);
    assert.deepEqual(v['Terms.EffectiveLabel'], [RENTAL_POLICY.terms.effectiveLabel]);
    assert.deepEqual(v['Terms.LastUpdated'], [RENTAL_POLICY.terms.lastUpdated]);
    assert.deepEqual(v['Terms.Url'], ['https://fedev.rentyourride.ca/terms-conditions']);
    assert.deepEqual(v['Url.Home'], ['https://fedev.rentyourride.ca/']);
  });

  it('lists the five changes with a capital first letter, and no old Change vars', () => {
    const v = termsUpdateEmailVars();
    assert.equal(POLICY_COPY.termsUpdateItems.length, 5);
    POLICY_COPY.termsUpdateItems.forEach((item, i) => {
      const bullet = v[`Terms.Change${i + 1}`][0];
      assert.equal(bullet, item.charAt(0).toUpperCase() + item.slice(1));
      assert.match(bullet, /^[A-Z]/);
    });
    assert.equal(v['Terms.Change6'], undefined);
    assert.equal(v['Terms.Change1'][0], 'Return reminders and a late notice');
    assert.equal(v['Terms.Change5'][0], 'Apple Pay and Google Pay are supported');
  });

  it('the summary is the items and the effective date, and the template does not repeat the old wording', () => {
    assert.equal(
      POLICY_COPY.termsUpdateSummary,
      "We've updated our Terms of Service. What's new: return reminders and a late notice, a late extension fee when a trip is " +
        'extended after the return time (always shown before confirming), booking the same ride again while you still have it now ' +
        'extends your trip, hosts can add a late return fee after a trip, and Apple Pay and Google Pay are supported. ' +
        `These changes apply to bookings made on or after ${RENTAL_POLICY.terms.effectiveLabel}.`,
    );
    const html = htmlOf(manifest.find((e) => e.name === TemplateName.TermsUpdateNotice)!);
    for (let i = 1; i <= 5; i += 1) assert.ok(html.includes(`{{Terms.Change${i}}}`), `Terms.Change${i}`);
    assert.ok(html.includes('{{Terms.Effective}}'));
  });

  it('works with no options', () => {
    const v = termsUpdateEmailVars({ env: {} });
    assert.deepEqual(v['User.FirstName'], ['there']);
    assert.deepEqual(v['Terms.Url'], [`${DEFAULT_PUBLIC_WEB_ORIGIN}/terms-conditions`]);
    assert.deepEqual(v['Url.Home'], [`${DEFAULT_PUBLIC_WEB_ORIGIN}/`]);
  });
});

describe('terms-update-notice.cjs buildNotice', () => {
  const { buildNotice } = createRequire(__filename)('../../scripts/terms-update-notice.cjs') as {
    buildNotice: (copy: typeof POLICY_COPY, webOrigin: string) => Record<string, string>;
  };

  it('uses the shared summary: in-app body, email text and a website link', () => {
    const n = buildNotice(POLICY_COPY, 'https://fedev.rentyourride.ca/');
    assert.equal(n.body, `${POLICY_COPY.termsUpdateSummary} Tap to read the full Terms.`);
    assert.equal(n.emailText, `${POLICY_COPY.termsUpdateSummary}\n\nRead the full Terms: https://fedev.rentyourride.ca/terms-conditions\n\nRent Your Ride`);
    assert.equal(n.termsUrl, 'https://fedev.rentyourride.ca/terms-conditions');
    assert.equal(n.title, "We've updated our Terms");
  });
});

describe('website origin for email links', () => {
  it('PUBLIC_WEB_ORIGIN wins, then WEB_BASE_URL, then WEB_PUBLIC_ORIGIN, then the production site', () => {
    const all = { PUBLIC_WEB_ORIGIN: 'https://a.test/', WEB_BASE_URL: 'https://b.test', WEB_PUBLIC_ORIGIN: 'https://c.test' };
    assert.equal(publicWebOrigin(all), 'https://a.test');
    assert.equal(publicWebOrigin({ WEB_BASE_URL: 'https://b.test/', WEB_PUBLIC_ORIGIN: 'https://c.test' }), 'https://b.test');
    assert.equal(publicWebOrigin({ WEB_PUBLIC_ORIGIN: 'https://c.test' }), 'https://c.test');
    assert.equal(publicWebOrigin({}), DEFAULT_PUBLIC_WEB_ORIGIN);
  });

  it('never reads PUBLIC_BASE_URL (that is the API origin)', () => {
    assert.equal(publicWebOrigin({ PUBLIC_BASE_URL: 'https://backend.rentyourride.ca' }), DEFAULT_PUBLIC_WEB_ORIGIN);
  });

  it('every link var is built from the origin passed in', () => {
    const origin = 'https://fedev.rentyourride.ca';
    const mine = { ...input, webOrigin: `${origin}/`, env: { EMAIL_BANNERS: '1' } };
    for (const [kind, audience] of [['reminder2h', 'guest'], ['lateHost', 'host']] as const) {
      const v = returnNoticeEmailVars({ ...mine, kind, audience });
      for (const key of ['Notice.Url', 'Url.Home', 'Banner.Url']) assert.ok(v[key][0].startsWith(`${origin}/`), key);
    }
    const t = termsUpdateEmailVars({ webOrigin: origin, env: { EMAIL_BANNERS: '1' } });
    for (const key of ['Terms.Url', 'Url.Home', 'Banner.Url']) assert.ok(t[key][0].startsWith(`${origin}/`), key);
  });

  it('Url.Home is the origin plus a slash', () => {
    const v = returnNoticeEmailVars({ ...input, kind: 'reminder2h', audience: 'guest' });
    assert.deepEqual(v['Url.Home'], ['https://www.rentyourride.ca/']);
  });
});

describe('banner slot (Banner.Url)', () => {
  const cases: Array<[ReturnNoticeKind, 'guest' | 'host', string]> = [
    ['reminder2h', 'guest', 'ends-in-2-hours'],
    ['reminder30m', 'guest', 'ends-in-30-minutes'],
    ['lateGuest', 'guest', 'return-time-passed'],
    ['lateHost', 'guest', 'return-time-passed'],
    ['followUpGuest', 'guest', 'over-two-hours-late'],
    ['lateHost', 'host', 'guest-not-returned-host'],
  ];

  it('is empty by default, so the text headline shows', () => {
    for (const [kind, audience] of cases) {
      assert.deepEqual(returnNoticeEmailVars({ ...input, kind, audience, env: {} })['Banner.Url'], ['']);
    }
    assert.deepEqual(termsUpdateEmailVars({ env: {} })['Banner.Url'], ['']);
    assert.deepEqual(termsUpdateEmailVars({ env: { EMAIL_BANNERS: '0' } })['Banner.Url'], ['']);
  });

  it('is {web origin}/email/banners/<slug>.png only when EMAIL_BANNERS=1', () => {
    const env = { EMAIL_BANNERS: '1' };
    for (const [kind, audience, slug] of cases) {
      const v = returnNoticeEmailVars({ ...input, kind, audience, env });
      assert.deepEqual(v['Banner.Url'], [`https://www.rentyourride.ca/email/banners/${slug}.png`]);
    }
    assert.deepEqual(termsUpdateEmailVars({ env, webOrigin: 'https://fedev.rentyourride.ca' })['Banner.Url'], [
      'https://fedev.rentyourride.ca/email/banners/terms-update.png',
    ]);
  });

  it('the flag is on only for "1"', () => {
    assert.equal(emailBannersEnabled(' 1 '), true);
    for (const off of [undefined, null, '', '0', 'true']) assert.equal(emailBannersEnabled(off), false, String(off));
    assert.equal(bannerUrl('terms-update', 'https://x.test/', { EMAIL_BANNERS: 'true' }), '');
  });

  it('six distinct slugs, and the README names each one', () => {
    const slugs = Object.values(EMAIL_BANNER_SLUGS);
    assert.equal(new Set(slugs).size, 6);
    const readme = readFileSync(join(__dirname, '..', '..', '..', 'web', 'public', 'email', 'banners', 'README.md'), 'utf8');
    for (const slug of slugs) assert.ok(readme.includes(`${slug}.png`), slug);
  });

  it('every new template has the slot, with the headline as the fallback', () => {
    for (const name of NEW_TEMPLATES) {
      const html = htmlOf(manifest.find((e) => e.name === name)!);
      assert.match(html, /\{\{#if Banner\.Url\}\}<img src="\{\{Banner\.Url\}\}" alt="[^"]+" width="640" style="display:block;width:100%;max-width:640px;height:auto;border:0;">\{\{else\}\}/, name);
      assert.ok(html.includes('{{/if}}'), name);
      assert.match(html, /font-size: 30px[^>]*><strong>[^<]+<\/strong>/, `${name} headline fallback`);
    }
  });
});

describe('links in the six new templates', () => {
  const ALLOWED_DIRECT = new Set([
    'https://apps.apple.com/app/id1495074000',
    'https://play.google.com/store/apps/details?id=com.rentyourrideca',
    'https://www.instagram.com/rentyourride.ca/',
    'https://www.facebook.com/rentyourride.ca/',
    'https://www.linkedin.com/company/rent-your-ride',
    'https://twitter.com/rentyourride',
    'https://www.tiktok.com/@rentyourride',
    'https://m.youtube.com/@rentyourride',
  ]);

  for (const name of NEW_TEMPLATES) {
    it(`${name} has no MailerLite redirects, tracking, view-in-browser or unsubscribe`, () => {
      const html = htmlOf(manifest.find((e) => e.name === name)!);
      assert.doesNotMatch(html, /mlsend/i);
      assert.doesNotMatch(html, /mailerlite/i);
      assert.doesNotMatch(html, /view in browser|unsubscribe|data-link-type|data-link-id/i);
      assert.doesNotMatch(html, /\ssrc=""/);
      assert.doesNotMatch(html, /<a\s+href(?:\s|>)/, 'empty href');
    });

    it(`${name} only links to variables, the support address or the direct store and social URLs`, () => {
      const html = htmlOf(manifest.find((e) => e.name === name)!);
      const hrefs = [...html.matchAll(/\bhref="([^"]*)"/g)].map((m) => m[1]);
      assert.ok(hrefs.length >= 10, `${name} has links`);
      for (const href of hrefs) {
        const ok =
          /^\{\{[A-Za-z][\w.]*\}\}$/.test(href) || href === 'mailto:support@rentyourride.ca' || ALLOWED_DIRECT.has(href);
        assert.ok(ok, `${name}: unexpected href ${href}`);
      }
      assert.ok(hrefs.includes('{{Url.Home}}'), `${name} links the website`);
      for (const url of ALLOWED_DIRECT) assert.ok(hrefs.includes(url), `${name} links ${url}`);
    });
  }
});
