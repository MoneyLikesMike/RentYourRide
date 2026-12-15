#!/usr/bin/env node
/**
 * Release-day switch for the new rental rules. Usage: node scripts/set-effective-date.mjs 2026-12-21
 * Sets the Terms effective date and "Last updated" in policy/rental-policy.mjs (no waiting period: both are
 * the release day), then regenerates the API, app and web copies. Deploy the API with the same value in
 * RENTAL_POLICY_EFFECTIVE_AT.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const date = process.argv[2];
if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
  console.error('Usage: node scripts/set-effective-date.mjs YYYY-MM-DD');
  process.exit(1);
}
const [y, m, d] = date.split('-').map(Number);
const label = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'policy', 'rental-policy.mjs');
let text = fs.readFileSync(file, 'utf8');
text = text
  .replace(/effectiveDate: '[^']*'/, `effectiveDate: '${date}'`)
  .replace(/effectiveLabel: '[^']*'/, `effectiveLabel: '${label}'`)
  .replace(/lastUpdated: '[^']*'/, `lastUpdated: '${label}'`);
fs.writeFileSync(file, text);
console.log(`Effective date and last updated set to ${label}. Regenerating copies...`);
const r = spawnSync('node', [path.join(root, 'scripts', 'sync-policy.mjs')], { stdio: 'inherit' });
process.exit(r.status ?? 0);
