import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import type { PinpointSubstitutions } from './template-variables.builder';
import { commonEmailVars } from './email-links';

const ROOT = join(__dirname, '..', '..', 'email-templates');
const V2 = join(ROOT, 'v2');

export type EmailDef = {
  name: string;
  audience: 'guest' | 'host' | 'any';
  subject: string;
  preheader: string;
  title: { image?: string; headline?: string; alt: string };
  body: string[];
  policy?: string | null;
  sample: Record<string, string>;
};

type Renderer = {
  renderTemplate(src: string, vars: Record<string, string | string[]>): string;
  templateVariables(src: string): string[];
};

/** The email definitions, the local renderer and each template's built HTML (run `node email-templates/v2/build.mjs` first). */
export async function loadV2() {
  const render = (await import(pathToFileURL(join(V2, 'render.mjs')).href)) as Renderer;
  const index = (await import(pathToFileURL(join(V2, 'index.mjs')).href)) as { loadEmails(): Promise<EmailDef[]> };
  const samples = (await import(pathToFileURL(join(V2, 'samples.mjs')).href)) as {
    COMMON_SAMPLE: Record<string, string>;
  };
  const emails = await index.loadEmails();
  const htmlOf = (name: string) => readFileSync(join(ROOT, 'html', `${name}.html`), 'utf8');
  return { render, emails, htmlOf, commonSample: samples.COMMON_SAMPLE };
}

/**
 * Pinpoint drops an email if the template uses a variable the send did not set. Assert that what the code
 * really sends (`vars`, as built by the notification service, plus the common Url.* vars Pinpoint adds)
 * covers every variable the built template reads.
 */
export async function assertSendCovers(templateName: string, vars: PinpointSubstitutions) {
  const { render, htmlOf } = await loadV2();
  const sent = { ...commonEmailVars('https://fedev.rentyourride.ca'), ...vars, 'Banner.Url': vars['Banner.Url'] ?? [''] };
  const missing = render.templateVariables(htmlOf(templateName)).filter((v) => !(v in sent));
  assert.deepEqual(missing, [], `${templateName} would be dropped by Pinpoint; missing variables: ${missing.join(', ')}`);
  // …and it must render with the real values too.
  render.renderTemplate(htmlOf(templateName), sent);
}
