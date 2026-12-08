import type { ReactNode } from 'react';
import {
  BellIcon,
  CardIcon,
  HeartIcon,
  HelpIcon,
  KeyIcon,
  PencilIcon,
  ProfileIcon,
  ShareIcon,
  TagIcon,
} from '../ui/icons';
import type { SideNavItem } from '../ui/SideNav';

function icon(node: ReactNode): ReactNode {
  return node;
}

/** Account side list. On phones these same links are rows on the profile hub. */
export const ACCOUNT_NAV: SideNavItem[] = [
  { to: '/profile', label: 'Profile', exact: true, icon: icon(<ProfileIcon size={20} />) },
  { to: '/profile/personal-info', label: 'Personal info', icon: icon(<PencilIcon size={20} />) },
  { to: '/profile/security', label: 'Login and security', icon: icon(<KeyIcon size={20} />) },
  { to: '/profile/payments', label: 'Payments', icon: icon(<CardIcon size={20} />) },
  { to: '/profile/credit', label: 'Travel credit', icon: icon(<TagIcon size={20} />) },
  { to: '/profile/notifications', label: 'Notifications', icon: icon(<BellIcon size={20} />) },
  { to: '/profile/favourites', label: 'Favourites', icon: icon(<HeartIcon size={20} />) },
  { to: '/profile/invite', label: 'Invite friends', icon: icon(<ShareIcon size={20} />) },
  { to: '/help', label: 'Help', icon: icon(<HelpIcon size={20} />) },
];
