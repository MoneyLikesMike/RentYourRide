import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PinpointSubstitutions } from './template-variables.builder';

/**
 * Renders the built email templates (email-templates/html/<Name>.html + templates.json) in the API itself, so
 * the mail can be sent straight through SES with click tracking off. Same syntax as the Pinpoint templates:
 *
 *   {{Var.Name}}                       the value (a missing variable is an error, like Pinpoint dropping the email)
 *   {{#eq Var ''}}A{{else}}B{{/eq}}    A when Var is '', otherwise B (else is optional)
 *
 * email-templates/v2/render.mjs is the test/preview twin of this file; email-render.spec.ts keeps them identical.
 */
const TOKEN = /\{\{\s*(#eq\s+([\w.]+)\s+''|else|\/eq|([\w.]+))\s*\}\}/g;

type Node =
  | { type: 'text'; value: string }
  | { type: 'var'; name: string }
  | { type: 'eq'; name: string; yes: Node[]; no: Node[] };
type Block = { yes: Node[]; no: Node[] };

function parse(src: string): Node[] {
  const root: Block = { yes: [], no: [] };
  const stack: Block[] = [root];
  const branches: Array<'yes' | 'no'> = [];
  let branch: 'yes' | 'no' = 'yes';
  let last = 0;
  const push = (node: Node) => stack[stack.length - 1][branch].push(node);
  for (const m of src.matchAll(TOKEN)) {
    const at = m.index ?? 0;
    if (at > last) push({ type: 'text', value: src.slice(last, at) });
    last = at + m[0].length;
    if (m[2]) {
      const node = { type: 'eq' as const, name: m[2], yes: [] as Node[], no: [] as Node[] };
      push(node);
      branches.push(branch);
      stack.push(node);
      branch = 'yes';
    } else if (m[1] === 'else') {
      branch = 'no';
    } else if (m[1] === '/eq') {
      stack.pop();
      branch = branches.pop() ?? 'yes';
    } else {
      push({ type: 'var', name: m[3] });
    }
  }
  if (last < src.length) push({ type: 'text', value: src.slice(last) });
  if (stack.length !== 1) throw new Error('Unbalanced {{#eq}} blocks');
  return root.yes;
}

type Vars = Record<string, string | string[] | undefined>;

function valueOf(vars: Vars, name: string): string {
  if (!(name in vars)) throw new Error(`Missing template variable: ${name}`);
  const v = vars[name];
  return String(Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));
}

function run(nodes: Node[], vars: Vars): string {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') out += n.value;
    else if (n.type === 'var') out += valueOf(vars, n.name);
    else out += run(valueOf(vars, n.name) === '' ? n.yes : n.no, vars);
  }
  return out;
}

export function renderTemplate(src: string, vars: Vars): string {
  return run(parse(src), vars);
}

type ManifestEntry = { name: string; subject: string; htmlFile: string; textPart: string };

let manifestCache: { dir: string; entries: Map<string, ManifestEntry> } | null = null;
const parsedCache = new Map<string, { html: Node[]; text: Node[]; subject: Node[] }>();

/** apps/api/email-templates, next to dist/ when deployed and next to src/ in development. */
export function emailTemplatesDir(): string | null {
  for (const dir of [join(__dirname, '..', '..', 'email-templates'), join(process.cwd(), 'email-templates')]) {
    if (existsSync(join(dir, 'templates.json'))) return dir;
  }
  return null;
}

function manifest() {
  if (manifestCache) return manifestCache;
  const dir = emailTemplatesDir();
  if (!dir) return null;
  const entries = new Map<string, ManifestEntry>();
  for (const e of JSON.parse(readFileSync(join(dir, 'templates.json'), 'utf8')) as ManifestEntry[]) {
    entries.set(e.name, e);
  }
  manifestCache = { dir, entries };
  return manifestCache;
}

/** True when this API build carries the template (so it can be rendered here instead of by Pinpoint). */
export function hasLocalTemplate(name: string): boolean {
  return !!manifest()?.entries.has(name);
}

export type RenderedEmail = { subject: string; html: string; text: string };

/** Subject, HTML and plain-text bodies for a template. Throws when a variable the template reads is missing. */
export function renderEmail(name: string, substitutions: PinpointSubstitutions | Vars): RenderedEmail {
  const m = manifest();
  const entry = m?.entries.get(name);
  if (!m || !entry) throw new Error(`Unknown email template: ${name}`);
  let parsed = parsedCache.get(name);
  if (!parsed) {
    parsed = {
      subject: parse(entry.subject),
      text: parse(entry.textPart),
      html: parse(readFileSync(join(m.dir, entry.htmlFile), 'utf8')),
    };
    parsedCache.set(name, parsed);
  }
  const vars = substitutions as Vars;
  return {
    subject: run(parsed.subject, vars),
    html: run(parsed.html, vars),
    text: run(parsed.text, vars),
  };
}
