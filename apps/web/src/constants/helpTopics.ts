export const HELP_TOPICS = [
  {
    id: 'booking',
    title: 'Booking and paying',
    description: 'Requests, instant book, credit, refunds',
  },
  {
    id: 'trips',
    title: 'Trips and check-in',
    description: 'Photos, keys, late returns, extensions, booking the same ride again',
  },
  {
    id: 'hosting',
    title: 'Hosting',
    description: 'Listing, pricing, requests, calendar',
  },
  {
    id: 'payouts',
    title: 'Payouts',
    description: 'Timing, Stripe, bank, tax',
  },
  {
    id: 'account',
    title: 'Account and licence',
    description: 'Sign-in, verification, profile',
  },
  {
    id: 'damage',
    title: 'Damage and charges',
    description: 'After-trip charges, late fees, damage, insurance',
  },
] as const;

export type HelpTopicId = (typeof HELP_TOPICS)[number]['id'];

export const MESSAGE_US_TOPICS = [
  { key: 'trip', label: 'A trip' },
  { key: 'payment', label: 'Payment' },
  { key: 'hosting', label: 'Hosting' },
  { key: 'account', label: 'Account' },
  { key: 'other', label: 'Something else' },
] as const;

export const SUPPORT_EMAIL = 'support@rentyourride.ca';

export const COMPANY_PHONE_DISPLAY = '204-977-7677';
export const COMPANY_PHONE_TEL = 'tel:+12049777677';
