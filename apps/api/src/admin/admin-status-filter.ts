import { TRIP_IN_PROGRESS_STATUSES } from '../bookings/host-payout-schedule';
import { statusesForAdminTab, type AdminBookingStatusTab } from './admin.mapper';

/** Every status a booking can have. Keep in step with `BookingStatus`. */
export const ALL_BOOKING_STATUSES = [
  'awaiting_verification',
  'pending_host',
  'confirmed',
  'checkin_pending',
  'active',
  'extension_pending',
  'extended',
  'extension_declined',
  'checkout_pending',
  'completed',
  'cancelled',
  'declined',
  'no_show',
] as const;

export const ADMIN_STATUS_TABS: AdminBookingStatusTab[] = [
  'requests',
  'upcoming',
  'on_road',
  'returning',
  'completed',
  'cancelled',
  'declined',
  'no_show',
  'all',
];

/** Other spellings people put in a URL or an old bookmark. */
const TAB_ALIASES: Record<string, AdminBookingStatusTab> = {
  request: 'requests',
  pending: 'requests',
  on_the_road: 'on_road',
  ontheroad: 'on_road',
  onroad: 'on_road',
  returning: 'returning',
  return: 'returning',
  noshow: 'no_show',
  canceled: 'cancelled',
  finished: 'completed',
};

export type ResolvedStatusFilter = {
  tab: AdminBookingStatusTab | null;
  /** null = no status filter (the "All" tab). */
  statuses: string[] | null;
};

/**
 * Turn the `status` query value into a list of booking statuses.
 * Accepts a tab key (`on_road`), an alias (`on_the_road`, `on-the-road`) or one exact booking
 * status (`checkout_pending`). Anything else is rejected (null) — it must never fall back to
 * "all", which is how a mistyped tab used to show every trip.
 */
export function resolveAdminStatusFilter(raw: string | null | undefined): ResolvedStatusFilter | null {
  const key = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!key) return { tab: 'all', statuses: null };
  const tab = (ADMIN_STATUS_TABS as string[]).includes(key)
    ? (key as AdminBookingStatusTab)
    : TAB_ALIASES[key];
  if (tab) return { tab, statuses: statusesForAdminTab(tab) };
  if ((ALL_BOOKING_STATUSES as readonly string[]).includes(key)) return { tab: null, statuses: [key] };
  return null;
}

type AttentionRow = {
  status: string;
  bookingDates?: { end?: unknown } | null;
};

/** Trips still out (not yet in return) whose booked end has passed. Same rule as the Overview card. */
export function isReturnOverdueRow(row: AttentionRow, nowMs: number): boolean {
  if (!TRIP_IN_PROGRESS_STATUSES.includes(row.status) || row.status === 'checkout_pending') return false;
  const end = Number(row.bookingDates?.end);
  return Number.isFinite(end) && end < nowMs;
}
