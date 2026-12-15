import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { TemplateName } from './template-names';
import { loadV2 } from './email-v2-test-utils';

const ROOT = join(__dirname, '..', '..', 'email-templates');
/** The web app serves apps/web/public, so {web origin}/email/<file> is apps/web/public/email/<file>. */
const PUBLIC_EMAIL = join(__dirname, '..', '..', '..', 'web', 'public', 'email');
const ASSET_ORIGIN = 'https://assets.example.test/email';
/** The app is iOS only: the App Store is the only store a template may link. */
const STORES = ['https://apps.apple.com/'];

/** Words that must not appear in email copy (variable names like Renter.FirstName are removed first). */
const BANNED_COPY = /\b(renter|renters|owner|owners|customer|customers)\b/i;

const stripVars = (html: string) => html.replace(/\{\{[^}]*\}\}/g, '');
const visibleText = (html: string) =>
  stripVars(html)
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, ' ');

describe('redesigned emails (apps/api/email-templates/v2)', async () => {
  const { render, emails, htmlOf, commonSample } = await loadV2();
  const manifest = JSON.parse(readFileSync(join(ROOT, 'templates.json'), 'utf8')) as Array<{
    name: string;
    subject: string;
    htmlFile: string;
    textPart: string;
  }>;
  const enumNames = new Set<string>(Object.values(TemplateName));

  it('has a definition for every template in templates.json (run node email-templates/v2/build.mjs)', () => {
    assert.deepEqual(
      manifest.map((m) => m.name).sort(),
      emails.map((e) => e.name).sort(),
    );
  });

  it('no two templates share a title picture unless that is intended', () => {
    /** Title picture -> the templates that may share it (the same email to a guest and to a host). */
    const SHARED: Record<string, string[]> = {
      NewMessage: ['NewMessageFromHost', 'NewMessageFromRenter'],
    };
    const byImage = new Map<string, string[]>();
    for (const def of emails) {
      const image = def.title.image;
      if (image) byImage.set(image, [...(byImage.get(image) ?? []), def.name]);
    }
    for (const [image, names] of byImage) {
      if (names.length < 2) continue;
      assert.deepEqual([...names].sort(), [...(SHARED[image] ?? [])].sort(), `title ${image} is used by ${names.join(', ')}`);
    }
  });

  for (const def of emails) {
    describe(def.name, () => {
      const html = htmlOf(def.name);
      const vars = { ...commonSample, ...def.sample };

      it('is a TemplateName and has a subject, preheader and plain-text part', () => {
        assert.ok(enumNames.has(def.name), `${def.name} is missing from the TemplateName enum`);
        const entry = manifest.find((m) => m.name === def.name)!;
        assert.equal(entry.subject, def.subject);
        assert.ok(entry.textPart.length > 20);
        assert.ok(def.preheader.length > 5);
      });

      it('renders with sample data and leaves no placeholder behind', () => {
        const out = render.renderTemplate(html, vars);
        assert.doesNotMatch(out, /\{\{|\}\}/, 'leftover {{ }}');
        assert.doesNotMatch(out, /(?<!\{)\{[A-Za-z][\w.]*\}(?!\})/, 'single-brace placeholder');
        const subject = render.renderTemplate(def.subject, vars);
        assert.doesNotMatch(subject, /[{}]/);
        // the plain-text part and subject only read variables the sample has
        render.renderTemplate(manifest.find((m) => m.name === def.name)!.textPart, vars);
      });

      it('has no MailerLite links, no Unsubscribe, no storage.mlcdn.com', () => {
        assert.doesNotMatch(html, /clicks\.mlsend\.com|mlcdn|mailerlite/i);
        assert.doesNotMatch(html, /unsubscribe/i);
      });

      it('does not mention Google Play (there is no Android app)', () => {
        assert.doesNotMatch(html, /play\.google\.com|google[\s-]?play/i);
        assert.doesNotMatch(def.subject + def.preheader + JSON.stringify(def.body ?? ''), /play\.google\.com|google[\s-]?play/i);
        assert.match(html, /badge-app-store\.png/);
      });

      it('only links to variables (website links), mailto, or the store listings', () => {
        for (const m of html.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
          const url = m[1]!;
          const ok = url.startsWith('{{') || url.startsWith('mailto:') || STORES.some((s) => url.startsWith(s));
          assert.ok(ok, `hard-coded link: ${url}`);
        }
      });

      it('has exactly one main call to action (Accept + Decline count as one)', () => {
        const mains = (html.match(/data-cta="main"/g) ?? []).length;
        if (mains === 2) {
          assert.match(html, /class="btn-pair"/, 'two main buttons must be an Accept/Decline pair');
        } else {
          assert.equal(mains, 1);
        }
        assert.equal((html.match(/<v:roundrect/g) ?? []).length, mains, 'one Outlook (VML) button per main button');
      });

      it('names fees by audience: guests "Trip fee", hosts "Service fee" and "You earn"', () => {
        const text = visibleText(html);
        assert.doesNotMatch(text, /Rent Your Ride fee/i);
        if (!/Price details/i.test(text)) return;
        if (def.audience === 'guest') {
          assert.match(text, /Trip fee/);
          assert.doesNotMatch(text, /Service fee/);
        } else if (def.audience === 'host') {
          assert.match(text, /Service fee/);
          assert.match(text, /You earn/);
          assert.doesNotMatch(text, /Trip fee/);
        }
      });

      it('uses guest / host / ride wording', () => {
        assert.doesNotMatch(visibleText(html), BANNED_COPY);
        assert.doesNotMatch(visibleText(def.subject + ' ' + def.preheader), BANNED_COPY);
      });

      it('every image resolves to a file the web app hosts, including the title picture', () => {
        const out = render.renderTemplate(html, { ...vars, 'Url.Assets': ASSET_ORIGIN });
        const srcs = [...out.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
        assert.ok(srcs.length >= 4, 'header, title, road and badges');
        for (const src of srcs) {
          if (src.startsWith(ASSET_ORIGIN + '/')) {
            const file = join(PUBLIC_EMAIL, src.slice(ASSET_ORIGIN.length + 1));
            assert.ok(existsSync(file), `${def.name}: ${src} has no file at ${file}`);
          } else {
            // a per-send picture such as the ride photo (a variable in the template)
            assert.match(html, /<img\b[^>]*\bsrc="\{\{[\w.]+\}\}"/, `${def.name}: unexpected image ${src}`);
          }
        }
        if (def.title.image) {
          assert.ok(
            srcs.includes(`${ASSET_ORIGIN}/titles/${def.title.image}.png`),
            `${def.name}: title image titles/${def.title.image}.png is not in the email`,
          );
          assert.ok(existsSync(join(PUBLIC_EMAIL, 'titles', `${def.title.image}.png`)));
        }
      });

      it('shows the shared header, title, road picture and footer', () => {
        assert.match(html, /\{\{Url\.Assets\}\}\/header\.png/);
        assert.match(html, /\{\{Url\.Assets\}\}\/road\.png/);
        assert.match(html, /Help centre/);
        assert.match(html, /Contact support/);
        assert.match(html, /Notification settings/);
        // Inside our own link, so Gmail does not auto-link it in its blue.
        assert.match(html, /<a href="\{\{Url\.Contact\}\}"[^>]*color:#[0-9A-Fa-f]{6};text-decoration:none;">800-136 Market Ave, Winnipeg, Manitoba R3B 3N2, Canada<\/a>/);
        assert.match(html, /You’re getting this because you have a Rent Your Ride account\./);
        if (def.title.image) assert.match(html, new RegExp(`/titles/${def.title.image}\\.png`));
      });
    });
  }
});
