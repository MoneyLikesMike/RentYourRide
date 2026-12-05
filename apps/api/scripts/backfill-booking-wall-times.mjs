/**
 * One-time backfill: recompute booking start/end instants from saved wall times
 * with current tz data.
 *
 * Recomputes:
 *   - booking_dates.start / booking_dates.end
 *   - reply_deadline + lifecycle.hostReplyDeadline (pending_host)
 *   - lifecycle.hostPayoutParts[].blockStart / blockEnd (weekly due windows)
 *
 * Not stored as columns (live from start/end after this backfill):
 *   - free-cancellation deadline (start − 24h)
 *   - check-in window open (start − 1h)
 *
 * Usage:
 *   node apps/api/scripts/backfill-booking-wall-times.mjs --env-file /tmp/nest-api.env --dry-run
 *   node apps/api/scripts/backfill-booking-wall-times.mjs --env-file /tmp/nest-api.env --apply
 */
import fs from 'node:fs';
import process from 'node:process';
import { Client } from 'pg';
import moment from 'moment-timezone';

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^(\d{1,2}):(\d{2})\s*([AaPp][Mm])$/;

function loadDotEnv(path) {
  if (!path || !fs.existsSync(path)) return;
  const lines = fs.readFileSync(path, 'utf8').split(/\n+/);
  for (const line of lines) {
    if (!line || line.trim().startsWith('#') || !line.includes('=')) continue;
    const i = line.indexOf('=');
    const key = line.slice(0, i);
    const value = line.slice(i + 1);
    if (!(key in process.env)) process.env[key] = value;
  }
}

function parseArgs(argv) {
  const args = { apply: false, ids: [], envFile: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--apply') args.apply = true;
    else if (arg === '--dry-run') args.apply = false;
    else if (arg === '--env-file') args.envFile = argv[i + 1] || '', i += 1;
    else if (arg === '--id') args.ids.push(argv[i + 1]), i += 1;
  }
  return args;
}

function parseMinutes(label) {
  const match = String(label || '').trim().match(TIME);
  if (!match) return null;
  let hour = Number(match[1]) % 12;
  const minute = Number(match[2]);
  if (match[3].toUpperCase() === 'PM') hour += 12;
  return hour * 60 + minute;
}

function zonedWallTimeToUtc(ymd, minutes, tz) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return moment.tz(`${ymd} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, 'YYYY-MM-DD HH:mm', tz).valueOf();
}

function bookedTripDays(pricing, startMs, endMs) {
  const saved = Math.round(Number(pricing?.tripDays || pricing?.days || 0));
  if (saved > 0) return saved;
  return Math.max(1, Math.round((endMs - startMs) / DAY_MS));
}

function weeklyPartCount(tripDays) {
  if (tripDays <= 7) return 0;
  const full = Math.floor(tripDays / 7);
  return tripDays % 7 === 0 ? full - 1 : full;
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function iso(ms) {
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

function recomputeBooking(row) {
  const bookingDates = row.booking_dates || {};
  const lifecycle = row.lifecycle || {};
  const tz = String(bookingDates.timeZone || 'America/Winnipeg');
  const startDate = typeof bookingDates.startDate === 'string' && YMD.test(bookingDates.startDate) ? bookingDates.startDate : '';
  const endDate = typeof bookingDates.endDate === 'string' && YMD.test(bookingDates.endDate) ? bookingDates.endDate : '';
  const startMinutes = parseMinutes(bookingDates.startTime);
  const endMinutes = parseMinutes(bookingDates.endTime);
  if (!startDate || !endDate || startMinutes == null || endMinutes == null) return null;

  const nextStart = zonedWallTimeToUtc(startDate, startMinutes, tz);
  const nextEnd = zonedWallTimeToUtc(endDate, endMinutes, tz);
  const nextBookingDates = { ...bookingDates, start: nextStart, end: nextEnd, timeZone: tz };

  const sentToHostAt = Number(lifecycle.sentToHostAt) || Date.parse(row.created_at);
  const replyDeadlineMs = Number.isFinite(sentToHostAt)
    ? Math.min(sentToHostAt + 8 * 60 * 60 * 1000, nextStart)
    : null;
  const nextReplyDeadline = row.status === 'pending_host' && Number.isFinite(replyDeadlineMs)
    ? new Date(replyDeadlineMs).toISOString()
    : row.reply_deadline ? new Date(row.reply_deadline).toISOString() : null;

  let nextLifecycle = lifecycle;
  const parts = Array.isArray(lifecycle.hostPayoutParts) ? lifecycle.hostPayoutParts : [];
  if (parts.length) {
    const tripDays = bookedTripDays(row.pricing, nextStart, nextEnd);
    const weeks = tripDays > 7 ? weeklyPartCount(tripDays) + 1 : 1;
    const nextParts = parts.map((part) => {
      const n = Number(part?.n || part?.week || 1);
      if (part?.kind === 'week') {
        return {
          ...part,
          week: n,
          weeks,
          blockStart: nextStart + (n - 1) * WEEK_MS,
          blockEnd: nextStart + n * WEEK_MS,
        };
      }
      const finalStart = weeks > 1 ? nextStart + (weeks - 1) * WEEK_MS : nextStart;
      return {
        ...part,
        week: weeks,
        weeks,
        blockStart: finalStart,
        blockEnd: Math.max(finalStart, nextEnd),
      };
    });
    nextLifecycle = { ...nextLifecycle, hostPayoutParts: nextParts };
  }
  if (Number.isFinite(replyDeadlineMs) && row.status === 'pending_host') {
    nextLifecycle = { ...nextLifecycle, sentToHostAt, hostReplyDeadline: replyDeadlineMs };
  }

  const changes = {};
  if (Number(bookingDates.start) !== nextStart) changes.start = { from: iso(Number(bookingDates.start)), to: iso(nextStart) };
  if (Number(bookingDates.end) !== nextEnd) changes.end = { from: iso(Number(bookingDates.end)), to: iso(nextEnd) };
  const oldReply = row.reply_deadline ? new Date(row.reply_deadline).toISOString() : null;
  if (oldReply !== nextReplyDeadline) changes.replyDeadline = { from: oldReply, to: nextReplyDeadline };
  if (!sameJson(lifecycle.hostPayoutParts || [], nextLifecycle.hostPayoutParts || [])) {
    changes.hostPayoutParts = {
      from: (lifecycle.hostPayoutParts || []).map((part) => ({ n: part.n, kind: part.kind, blockStart: iso(Number(part.blockStart)), blockEnd: iso(Number(part.blockEnd)) })),
      to: (nextLifecycle.hostPayoutParts || []).map((part) => ({ n: part.n, kind: part.kind, blockStart: iso(Number(part.blockStart)), blockEnd: iso(Number(part.blockEnd)) })),
    };
  }
  if (row.status === 'pending_host') {
    const oldHostReply = Number(lifecycle.hostReplyDeadline);
    if ((Number.isFinite(oldHostReply) ? oldHostReply : null) !== (Number.isFinite(replyDeadlineMs) ? replyDeadlineMs : null)) {
      changes.hostReplyDeadline = { from: iso(oldHostReply), to: iso(replyDeadlineMs) };
    }
  }
  if (!Object.keys(changes).length) return null;
  return {
    id: row.id,
    status: row.status,
    bookingDates: nextBookingDates,
    lifecycle: nextLifecycle,
    replyDeadline: nextReplyDeadline,
    changes,
  };
}

const args = parseArgs(process.argv.slice(2));
loadDotEnv(args.envFile);
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const client = new Client({ connectionString: process.env.DATABASE_URL.replace('sslmode=require', 'sslmode=no-verify') });
await client.connect();
const where = args.ids.length ? 'where id = any($1)' : '';
const params = args.ids.length ? [args.ids] : [];
const res = await client.query(`select id, status, booking_dates, lifecycle, pricing, reply_deadline, created_at from bookings ${where} order by created_at asc`, params);
const updates = res.rows.map(recomputeBooking).filter(Boolean);
console.log(JSON.stringify({ mode: args.apply ? 'apply' : 'dry-run', count: updates.length, bookings: updates.map((row) => ({ id: row.id, status: row.status, changes: row.changes })) }, null, 2));
if (args.apply) {
  for (const row of updates) {
    await client.query(
      'update bookings set booking_dates = $1::jsonb, lifecycle = $2::jsonb, reply_deadline = $3 where id = $4',
      [JSON.stringify(row.bookingDates), JSON.stringify(row.lifecycle), row.replyDeadline, row.id],
    );
  }
}
await client.end();
