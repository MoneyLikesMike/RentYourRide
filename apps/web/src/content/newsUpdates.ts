import { APP_STORE_URL } from '../constants/appStore';

export type NewsUpdate = {
  id: string;
  /**
   * Sort key (ISO yyyy-mm-dd). Display may use `displayDate` when we only know
   * the month until Michael confirms exact days.
   */
  date: string;
  /** Shown on cards when set (e.g. "December 2026"). */
  displayDate?: string;
  category: string;
  title: string;
  summary: string;
  /** Cover image shown on the card. Falls back to a branded panel when absent. */
  image?: string;
  author?: string;
  /** Optional link out (blog post, store listing, announcement). */
  href?: string;
  slug?: string;
};

export const NEWS_DEFAULT_AUTHOR = 'Rent Your Ride';

const DEC_2026 = 'December 2026';

/**
 * Bundled news only (never help articles). Dates below for Michael to confirm;
 * four board items show "December 2026" until then.
 */
export const NEWS_UPDATES: NewsUpdate[] = [
  {
    id: 'new-website-dec-2026',
    date: '2026-12-01',
    displayDate: DEC_2026,
    category: 'Platform updates',
    slug: 'new-website-december-2026',
    title: 'A brand new Rent Your Ride website',
    summary:
      'Faster search, cleaner booking, and a refreshed look that matches the app — including check-in from your phone’s browser.',
    image: '/home/how-it-works-cover.jpg',
    href: '/',
  },
  {
    id: 'iphone-app',
    date: '2026-12-01',
    displayDate: DEC_2026,
    category: 'Platform updates',
    slug: 'rent-your-ride-for-iphone',
    title: 'Rent Your Ride for iPhone',
    summary:
      'Guided check-in photos, live trip updates and hosting tools in your pocket. Everything still works on the website too.',
    image: '/home/exotics.png',
    href: APP_STORE_URL,
  },
  {
    id: 'smart-pricing',
    date: '2026-10-20',
    category: 'Platform updates',
    slug: 'smart-pricing',
    title: 'Smart pricing for hosts',
    summary:
      'Stay below the rental counters automatically. Set how far below you want to price, and your minimum and maximum always win.',
    image: '/person-driving-car.jpg',
    href: '/host#earnings',
  },
  {
    id: 'give-get-25',
    date: '2026-12-01',
    displayDate: DEC_2026,
    category: 'Company updates',
    slug: 'give-25-get-25',
    title: 'Give $25, get $25',
    summary:
      'Invite a friend. They get $25 off their first trip, and you get $25 when they complete it. Welcome credit is for new accounts.',
    image: '/home/everyday-rides.png',
    href: '/profile/referrals-credits',
  },
  {
    id: 'payouts-next-day',
    date: '2026-12-01',
    displayDate: DEC_2026,
    category: 'Platform updates',
    slug: 'payouts-the-day-after',
    title: 'Payouts the day after each trip',
    summary:
      'Host earnings go out through Stripe the day after a trip ends. Banks usually show them within 2 business days. Weekly Mondays stay available.',
    href: '/help',
  },
];

const NEWS_CATEGORIES = new Set([
  'company updates',
  'platform updates',
  'partnerships',
  'press releases',
  'news',
]);

export function isNewsCategory(category: string | undefined | null): boolean {
  const c = (category || '').trim().toLowerCase();
  if (!c || c === 'help') return false;
  return NEWS_CATEGORIES.has(c);
}

export function formatNewsDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatNewsDateShort(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString('en-CA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function newsCardDate(item: Pick<NewsUpdate, 'date' | 'displayDate'>): string {
  return item.displayDate || formatNewsDate(item.date);
}
