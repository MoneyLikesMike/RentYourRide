#!/usr/bin/env node
/** Fail deploy unless bundledTimeZoneHealth passes on this runtime. */
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { bundledTimeZoneHealth } = require(join(root, 'dist/bookings/booking-time.js'));
const health = bundledTimeZoneHealth();
console.log('TZ_HEALTH', JSON.stringify(health));
if (!health.ok) process.exit(1);
