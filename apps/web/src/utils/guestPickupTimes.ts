/**
 * Times a guest can pick on a listing that has host hours, notice and turnover.
 * Port of the app's `utils/guestPickupTimes.js`, using Intl instead of moment.
 * Without host data, every 30-minute step is offered.
 */

export type HostWindow = { from: string; until: string };

export type ListingHours = {
  mode?: '24h' | 'same' | 'byDay' | string;
  pickup?: HostWindow;
  return?: HostWindow;
  byDay?: Record<string, HostWindow | null | undefined>;
} | null;

export type TimeRules = {
  hours?: ListingHours;
  noticeMinutes?: number | null;
  turnoverMinutes?: number | null;
  minTripDays?: number | null;
  maxTripDays?: number | null;
  timeZone?: string | null;
};

export type BlockedRange = { start: number; end: number };

const WEEKDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DEFAULT_TZ = 'America/Winnipeg';

export function usesNewAvailability(rules?: TimeRules | null): boolean {
  if (!rules) return false;
  return (
    rules.hours != null ||
    rules.noticeMinutes != null ||
    rules.turnoverMinutes != null ||
    rules.minTripDays != null ||
    rules.maxTripDays != null
  );
}

/** "10:00 AM" or "10 AM" → minutes after midnight. */
export function labelToMinutes(label: string): number | null {
  const m = String(label || '')
    .trim()
    .match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (!m) return null;
  let hour = Number(m[1]) % 12;
  if (m[3]!.toUpperCase() === 'PM') hour += 12;
  return hour * 60 + Number(m[2] ?? 0);
}

export function minutesToLabel(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const mm = minutes % 60;
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(mm).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** Offset of `tz` from UTC at the given instant, in minutes. */
function zoneOffsetMinutes(ms: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** UTC instant of a wall-clock time on the guest's picked calendar day, in the ride's zone. */
export function zonedWallMs(date: Date, minutes: number, tz: string): number {
  const guess = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, minutes);
  let offset = zoneOffsetMinutes(guess, tz);
  let ms = guess - offset * 60000;
  const again = zoneOffsetMinutes(ms, tz);
  if (again !== offset) {
    offset = again;
    ms = guess - offset * 60000;
  }
  return ms;
}

export function zonedMinutes(ms: number, tz: string): { y: number; m: number; d: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get('year'), m: get('month'), d: get('day'), minutes: get('hour') * 60 + get('minute') };
}

function parseWindow(w?: HostWindow | null): { from: number; until: number } | null {
  if (!w?.from || !w?.until) return null;
  const [fh, fm] = String(w.from).split(':').map(Number);
  const [uh, um] = String(w.until).split(':').map(Number);
  if (![fh, fm, uh, um].every((n) => Number.isFinite(n))) return null;
  return { from: fh! * 60 + fm!, until: uh! * 60 + um! };
}

function within(minutes: number, w: { from: number; until: number } | null): boolean {
  if (!w) return false;
  if (w.until < w.from) return minutes >= w.from || minutes <= w.until;
  return minutes >= w.from && minutes <= w.until;
}

function windowFor(rules: TimeRules, date: Date, kind: 'pickup' | 'return') {
  const hours = rules.hours;
  if (!hours || hours.mode === '24h') return { from: 0, until: 23 * 60 + 59 };
  if (hours.mode === 'byDay') return parseWindow(hours.byDay?.[WEEKDAY[date.getDay()]!]);
  const picked = kind === 'return' ? (hours.return ?? hours.pickup) : hours.pickup;
  return parseWindow(picked);
}

/** True when the host is closed on this weekday (byDay hours only). */
export function dayClosed(rules: TimeRules | null | undefined, date: Date): boolean {
  if (!rules || !usesNewAvailability(rules) || !rules.hours || rules.hours.mode !== 'byDay') return false;
  return !parseWindow(rules.hours.byDay?.[WEEKDAY[date.getDay()]!]);
}

/** Every 15 minutes, labelled "10:15 AM". */
const QUARTERS: string[] = Array.from({ length: 96 }, (_, i) => minutesToLabel(i * 15));
const HALF_HOURS: string[] = QUARTERS.filter((_, i) => i % 2 === 0);

/** Plain 30-minute steps for when no listing is known. */
export const DEFAULT_TIMES: string[] = HALF_HOURS;

function earliestPickupMs(now: number, noticeMinutes: number, tz: string): number {
  const notice = Number(noticeMinutes) || 0;
  const step = notice <= 0 ? 15 : 30;
  const target = now + Math.max(0, notice) * 60000;
  const p = zonedMinutes(target, tz);
  const rem = p.minutes % step;
  if (rem === 0) return target;
  return zonedWallMs(new Date(p.y, p.m - 1, p.d), p.minutes + (step - rem), tz);
}

export function offeredTimes(opts: {
  rules?: TimeRules | null;
  date: Date | null;
  kind?: 'pickup' | 'return';
  now?: number;
  blocked?: BlockedRange[];
}): string[] {
  const { rules, date, kind = 'pickup', now = Date.now(), blocked = [] } = opts;
  if (!date) return [];
  if (!rules || !usesNewAvailability(rules)) return DEFAULT_TIMES;
  const tz = rules.timeZone || DEFAULT_TZ;
  const window = windowFor(rules, date, kind);
  if (!window) return [];
  const step30 = Number(rules.noticeMinutes) > 0;
  const choices = step30 ? HALF_HOURS : QUARTERS;
  const earliest = kind === 'pickup' ? earliestPickupMs(now, Number(rules.noticeMinutes) || 0, tz) : 0;
  return choices.filter((label) => {
    const minutes = labelToMinutes(label);
    if (minutes == null || !within(minutes, window)) return false;
    const ms = zonedWallMs(date, minutes, tz);
    if (kind === 'pickup' && ms < earliest) return false;
    return !blocked.some((r) => ms >= r.start && ms < r.end);
  });
}

export function nearestAllowedTime(current: string, slots: string[]): string {
  if (!slots.length) return current;
  if (slots.includes(current)) return current;
  const cur = labelToMinutes(current);
  if (cur == null) return slots[0]!;
  return slots.reduce(
    (best, label) =>
      Math.abs(labelToMinutes(label)! - cur) < Math.abs(labelToMinutes(best)! - cur) ? label : best,
    slots[0]!,
  );
}

export function dateToTimeLabel(d: Date): string {
  return minutesToLabel(d.getHours() * 60 + d.getMinutes());
}
