import type { SideNavItem } from '../ui/SideNav';

/** Hosting side list (SPEC §0). Phones use the same links from Your rides. */
export const HOSTING_NAV: SideNavItem[] = [
  { to: '/hosting', label: 'Your rides', exact: true },
  { to: '/profile/trips?role=host', label: 'Requests and trips' },
  { to: '/hosting/calendar', label: 'Calendar' },
  { to: '/hosting/payouts', label: 'Payouts' },
  { to: '/hosting/messages', label: 'Automatic messages' },
];
