/**
 * Label-only backfill for daily bookings that were folded into an extension.
 *
 * A daily booking folded into an extension is cancelled, and its PaymentIntent is reused by a row in
 * `booking_extensions` on the earlier trip. This finds those bookings by the shared PaymentIntent and adds
 * to `bookings.lifecycle`:
 *
 *   { mergedIntoBookingId, extensionId, mergedAt, mergedBy: { type: 'backfill' } }
 *
 * It ONLY adds missing keys to the lifecycle JSON. It never changes status, pricing, payment, payout or
 * `updated_at`, never calls Stripe, and never overwrites a key that is already set.
 *
 * Usage:
 *   node apps/api/scripts/backfill-merged-dailies.mjs --env-file /path/to/.env            (dry run, default)
 *   node apps/api/scripts/backfill-merged-dailies.mjs --env-file /path/to/.env --apply    (writes)
 *   add --log /path/file.json to save the list of ids and patches
 */
import fs from 'node:fs';
import process from 'node:process';
import { Client } from 'pg';

function loadDotEnv(path) {
  if (!path || !fs.existsSync(path)) return;
  for (const line of fs.readFileSync(path, 'utf8').split(/\n+/)) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    const key = line.slice(0, i);
    if (!(key in process.env)) process.env[key] = line.slice(i + 1);
  }
}

function parseArgs(argv) {
  const args = { apply: false, envFile: '', log: '' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--apply') args.apply = true;
    else if (argv[i] === '--dry-run') args.apply = false;
    else if (argv[i] === '--env-file') (args.envFile = argv[i + 1] || ''), (i += 1);
    else if (argv[i] === '--log') (args.log = argv[i + 1] || ''), (i += 1);
  }
  return args;
}

const tripNumber = (id) => `RYR-${String(id).replace(/-/g, '').slice(0, 4).toUpperCase()}`;

function asMs(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** The keys still missing on this booking's lifecycle. Never overwrites. */
export function planPatch(row) {
  const life = row.lifecycle && typeof row.lifecycle === 'object' ? row.lifecycle : {};
  const patch = {};
  if (!life.mergedIntoBookingId) patch.mergedIntoBookingId = row.target_booking_id;
  if (!life.extensionId) patch.extensionId = row.extension_id;
  if (!asMs(life.mergedAt)) {
    // Closest record of when it happened: when the daily was cancelled, else when the extension row last changed.
    patch.mergedAt = asMs(life.cancelledAt) ?? new Date(row.extension_updated_at).getTime();
  }
  if (!life.mergedBy) patch.mergedBy = { type: 'backfill' };
  return patch;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  loadDotEnv(args.envFile);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (use --env-file).');
  const client = new Client({
    connectionString: process.env.DATABASE_URL.replace(/[?&]sslmode=[^&]*/, ''),
    ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? undefined : { rejectUnauthorized: false },
  });
  const log = { mode: args.apply ? 'apply' : 'dry-run', at: new Date().toISOString(), updated: [], unchanged: [], unmatched: [] };
  try {
    await client.connect();

    const { rows } = await client.query(`
      SELECT d.id AS daily_id, d.status, d.lifecycle,
             e.id AS extension_id, e.booking_id AS target_booking_id, e.updated_at AS extension_updated_at
        FROM bookings d
        JOIN booking_extensions e
          ON e.stripe_payment_intent_id = d.stripe_payment_intent_id
         AND e.booking_id <> d.id
       WHERE d.status = 'cancelled'
         AND d.stripe_payment_intent_id IS NOT NULL
       ORDER BY d.created_at`);

    for (const row of rows) {
      const patch = planPatch(row);
      const entry = {
        id: row.daily_id,
        trip: tripNumber(row.daily_id),
        mergedInto: tripNumber(row.target_booking_id),
        extensionId: row.extension_id,
        patch,
      };
      if (!Object.keys(patch).length) log.unchanged.push(entry);
      else log.updated.push(entry);
    }

    // Tagged as merged but with no matching extension payment: report, never guess.
    const orphan = await client.query(`
      SELECT d.id, d.lifecycle->>'mergedIntoBookingId' AS merged_into
        FROM bookings d
       WHERE d.lifecycle->>'cancelledReason' = 'merged_as_extension'
         AND NOT EXISTS (
           SELECT 1 FROM booking_extensions e
            WHERE e.stripe_payment_intent_id = d.stripe_payment_intent_id AND e.booking_id <> d.id)`);
    log.unmatched = orphan.rows.map((r) => ({ id: r.id, trip: tripNumber(r.id), mergedInto: r.merged_into }));

    if (args.apply && log.updated.length) {
      await client.query('BEGIN');
      try {
        for (const entry of log.updated) {
          // jsonb || adds the missing keys only (existing keys were left out of the patch).
          const res = await client.query(
            `UPDATE bookings SET lifecycle = COALESCE(lifecycle, '{}'::jsonb) || $2::jsonb WHERE id = $1 AND status = 'cancelled'`,
            [entry.id, JSON.stringify(entry.patch)],
          );
          if (res.rowCount !== 1) throw new Error(`Booking ${entry.id} was not updated; rolling back.`);
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.end().catch(() => {});
  }

  if (args.log) fs.writeFileSync(args.log, JSON.stringify(log, null, 2));
  console.log(`${log.mode}: ${log.updated.length} to label, ${log.unchanged.length} already complete, ${log.unmatched.length} tagged but no matching extension payment`);
  for (const e of log.updated) console.log(`  ${e.trip} (${e.id}) -> ${e.mergedInto}  keys: ${Object.keys(e.patch).join(', ')}`);
  for (const u of log.unmatched) console.log(`  UNMATCHED ${u.trip} (${u.id}) tagged -> ${u.mergedInto || '?'}`);
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
