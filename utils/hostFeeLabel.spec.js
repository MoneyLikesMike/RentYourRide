// Hosts see "Service fee", never "Rent Your Ride fee" (design/redesign/08-emails/EMAILS.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIRS = ['apps/web/src', 'apps/admin/src', 'apps/api/src', 'screens', 'components', 'utils', 'context', 'constants', 'hooks'];
const BANNED = /rent\s*your\s*ride\s+(service\s+)?fee/i;

function walk(dir, out) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name === 'node_modules' || e.name === 'dist') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|jsx|ts|tsx)$/.test(e.name) && !/\.(spec|test)\./.test(e.name)) out.push(p);
  }
  return out;
}

test('no host-facing string says "Rent Your Ride fee"', () => {
  const hits = [];
  for (const d of DIRS) {
    for (const f of walk(path.join(ROOT, d), [])) {
      const lines = fs.readFileSync(f, 'utf8').split('\n');
      lines.forEach((l, i) => {
        if (BANNED.test(l)) hits.push(`${path.relative(ROOT, f)}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});
