/**
 * What one extension outcome did to a trip, for the "Trip extended!" / "Your trips are combined" screens.
 *
 * Most outcomes are one extension row. A merge writes two (the gap days, then the folded daily's days) and
 * they are one outcome to the guest: the new return time is the last end, the days added are all of them.
 * Rows belong together when they carry the same merged-booking marker in their pricing.
 */
import { bookingTripNumber } from './merged-booking';

export type OutcomeExtension = {
  id: string;
  status: string;
  previousEndMs?: unknown;
  newEndMs?: unknown;
  pricing?: Record<string, unknown> | null;
};

export type ExtensionOutcome = {
  previousEndMs: number;
  newEndMs: number;
  /** Billing days this outcome added (the rows' own trip days, else the span rounded). */
  days: number;
  /** Set when the outcome is a merge: the trip that was folded in. */
  mergedTripNumber: string | null;
  mergedBookingId: string | null;
  rows: number;
};

const DAY = 24 * 60 * 60 * 1000;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const text = (v: unknown) => (typeof v === 'string' && v ? v : '');

export function mergeKey(ext: OutcomeExtension): string {
  const p = ext.pricing ?? {};
  return text(p.mergedFromBookingId) || text(p.gapBeforeBookingId);
}

/** The outcome that `latest` belongs to. `all` is every extension row of the same booking. */
export function extensionOutcome(latest: OutcomeExtension, all: OutcomeExtension[]): ExtensionOutcome {
  const key = latest.status === 'approved' ? mergeKey(latest) : '';
  const group = key ? all.filter((e) => e.status === 'approved' && mergeKey(e) === key) : [latest];
  const rows = group.length ? group : [latest];
  const previousEndMs = Math.min(...rows.map((e) => num(e.previousEndMs)).filter((n) => n > 0), Infinity);
  const newEndMs = Math.max(...rows.map((e) => num(e.newEndMs)), 0);
  const prev = Number.isFinite(previousEndMs) ? previousEndMs : num(latest.previousEndMs);
  const own = rows.reduce((sum, e) => sum + Math.max(0, Math.round(num(e.pricing?.tripDays))), 0);
  const days = own > 0 ? own : prev && newEndMs ? Math.max(1, Math.round((newEndMs - prev) / DAY)) : 0;
  return {
    previousEndMs: prev,
    newEndMs,
    days,
    mergedTripNumber: key ? bookingTripNumber(key) : null,
    mergedBookingId: key || null,
    rows: rows.length,
  };
}
