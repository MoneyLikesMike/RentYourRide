import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), 'emails');

/** Every email definition from ./emails/*.mjs (each file default-exports an array). */
export async function loadEmails() {
  const files = readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort();
  const all = [];
  for (const f of files) {
    const mod = await import(join(dir, f));
    all.push(...mod.default);
  }
  const seen = new Set();
  for (const e of all) {
    if (seen.has(e.name)) throw new Error(`Duplicate email template ${e.name}`);
    seen.add(e.name);
  }
  return all;
}
