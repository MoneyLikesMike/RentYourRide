#!/usr/bin/env node
/**
 * Renders emails with their sample data and screenshots them with headless Chrome.
 *   node email-templates/v2/preview.mjs [TemplateName ...]      → design/redesign/08-emails/build/<TemplateName>.png
 * Images load from apps/web/public/email (file://), so no server is needed.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEmails } from './index.mjs';
import { renderTemplate } from './render.mjs';
import { COMMON_SAMPLE } from './samples.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const outDir = join(repo, 'design/redesign/08-emails/build');
const tmp = '/tmp/ryr-email-preview';
const CHROME = process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const only = new Set(process.argv.slice(2));

mkdirSync(outDir, { recursive: true });
mkdirSync(tmp, { recursive: true });

const publicDir = join(repo, 'apps/web/public');
const local = {
  ...COMMON_SAMPLE,
  'Url.Assets': `file://${publicDir}/email`,
  'Url.Fonts': `file://${publicDir}/fonts`,
};
const car = `file://${join(here, 'sample-car.svg')}`;

for (const def of await loadEmails()) {
  if (only.size && !only.has(def.name)) continue;
  const vars = { ...local, ...def.sample, 'Vehicle.CoverImage': (def.sample ?? {})['Vehicle.CoverImage'] === '' ? '' : car };
  const html = renderTemplate(readFileSync(join(here, '..', 'html', `${def.name}.html`), 'utf8'), { ...vars, ...def.sample, 'Vehicle.CoverImage': vars['Vehicle.CoverImage'], 'Url.Assets': local['Url.Assets'], 'Url.Fonts': local['Url.Fonts'] });
  const htmlPath = join(tmp, `${def.name}.html`);
  const raw = join(tmp, `${def.name}.raw.png`);
  writeFileSync(htmlPath, html);
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=680,3600', '--virtual-time-budget=2000', `--screenshot=${raw}`, `file://${htmlPath}`], { stdio: 'ignore' });
  // Trim the empty page background under the email.
  execFileSync('python3', ['-c', `
from PIL import Image
im=Image.open(${JSON.stringify(raw)}).convert('RGB')
w,h=im.size
bg=(244,246,248)
y=h-1
while y>0 and all(im.getpixel((x,y))==bg for x in range(0,w,7)): y-=1
im.crop((0,0,w,min(h,y+25))).save(${JSON.stringify(join(outDir, `${def.name}.png`))})
`]);
  console.log(`rendered ${def.name}`);
}
