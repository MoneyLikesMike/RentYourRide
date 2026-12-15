#!/usr/bin/env node
/**
 * Generates html/<Name>.html and templates.json from the email definitions in ./emails.
 *   node email-templates/v2/build.mjs
 * Definitions: { name, subject, preheader, title, body, policy, sample, audience }  (see emails/booking.mjs)
 */
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from './layout.mjs';
import { loadEmails } from './index.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'html');

/** Plain-text alternative: the body without optional rows, links as "Label (url)". */
export function plainText(def) {
  const html = [def.body.join('\n'), def.policy ?? ''].join('\n');
  let t = html
    .replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, '')
    .replace(/<!--\[if !mso\]><!-- -->|<!--<!\[endif\]-->/g, '')
    .replace(/\{\{#eq [\w.]+ ''\}\}\{\{else\}\}[\s\S]*?\{\{\/eq\}\}/g, '')
    .replace(/\{\{#eq [\w.]+ ''\}\}([\s\S]*?)\{\{\/eq\}\}/g, '$1')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, '$2 ($1)')
    .replace(/<\/(tr|p|div|h1)>|<br\s*\/?>/g, '\n')
    .replace(/<\/td>/g, '  ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
  t = t.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  return `${def.title.alt}\n\n${t}\n\nHelp centre: {{Url.Help}}\nContact support: {{Url.Contact}}\nNotification settings: {{Url.NotificationSettings}}`;
}

export async function buildAll() {
  const emails = await loadEmails();
  mkdirSync(outDir, { recursive: true });
  const manifest = [];
  for (const def of emails) {
    const file = `html/${def.name}.html`;
    writeFileSync(join(root, file), page(def));
    manifest.push({ name: def.name, subject: def.subject, htmlFile: file, textPart: plainText(def) });
  }
  writeFileSync(join(root, 'templates.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const m = await buildAll();
  console.log(`Built ${m.length} templates`);
}
