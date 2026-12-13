import type { AdminBookingStatusTab } from '../api/types';

export const TRIP_TAB_KEYS: AdminBookingStatusTab[] = [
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

const ALIASES: Record<string, AdminBookingStatusTab> = {
  request: 'requests',
  pending: 'requests',
  on_the_road: 'on_road',
  ontheroad: 'on_road',
  onroad: 'on_road',
  return: 'returning',
  noshow: 'no_show',
  canceled: 'cancelled',
  finished: 'completed',
};

/**
 * Read the `?status=` value from the URL. "on_the_road", "on-the-road" and "on_road" are all the
 * On the road tab. Anything unknown falls back to Requests, never to "all", so a mistyped link
 * cannot show every trip under the wrong tab.
 */
export function tripTabFromParam(raw: string | null | undefined): AdminBookingStatusTab {
  const key = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!key) return 'requests';
  if ((TRIP_TAB_KEYS as string[]).includes(key)) return key as AdminBookingStatusTab;
  return ALIASES[key] ?? 'requests';
}
