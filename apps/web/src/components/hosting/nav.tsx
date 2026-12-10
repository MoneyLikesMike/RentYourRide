import type { ReactNode } from 'react';
import {
  CalendarIcon,
  CardIcon,
  MessageIcon,
  TripsIcon,
  TruckIcon,
} from '../ui/icons';
import type { SideNavItem } from '../ui/SideNav';

function icon(node: ReactNode): ReactNode {
  return node;
}

/** Hosting side list (SPEC §0). Phones use the same links from Your rides. */
export const HOSTING_NAV: SideNavItem[] = [
  { to: '/hosting', label: 'Your rides', exact: true, icon: icon(<TruckIcon size={20} />) },
  { to: '/profile/trips?role=host', label: 'Requests and trips', icon: icon(<TripsIcon size={20} />) },
  { to: '/hosting/calendar', label: 'Calendar', icon: icon(<CalendarIcon size={20} />) },
  { to: '/hosting/payouts', label: 'Payouts', icon: icon(<CardIcon size={20} />) },
  { to: '/hosting/messages', label: 'Automatic messages', icon: icon(<MessageIcon size={20} />) },
];
