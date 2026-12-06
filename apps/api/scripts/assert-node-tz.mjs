#!/usr/bin/env node
/** Fail deploy unless this Node runtime ships tzdata >= 2026e. */
const tz = String(process.versions.tz || '');
const ok = /^2026[e-z]$|^202[7-9][a-z]$|^20[3-9][0-9][a-z]$/.test(tz);
const info = {
  version: process.version,
  icu: process.versions.icu,
  tz: tz || null,
};
if (!ok) {
  console.error('ERROR: need Node tzdata >= 2026e, got', tz || 'missing');
  process.exit(1);
}
console.log(JSON.stringify(info));
