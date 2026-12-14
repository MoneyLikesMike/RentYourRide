import type { ContentBlock } from '../pages/legalContentTypes';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';

export const BOOKING_TIME_RULES_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: `Last updated: ${POLICY_COPY.termsLastUpdated}` },

  { type: 'section', title: 'Notice times' },
  {
    type: 'p',
    text: 'Hosts choose how much advance notice guests must give. Instant book is a separate setting from notice. Payment is taken when the host accepts (or immediately on instant book), not on the trip day.',
  },
  {
    type: 'table',
    headers: ['Notice setting', 'Guest booking rule', 'Host response'],
    rows: [
      ['Right away', 'Guests can book with no advance notice (subject to hours and turnover).', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['30 minutes', 'Book at least 30 minutes ahead.', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['1 hour', 'Book at least 1 hour ahead.', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['3 hours', 'Book at least 3 hours ahead.', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['12 hours', 'Book at least 12 hours ahead.', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['1 day', 'Book at least 1 day ahead.', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['2 days', 'Book at least 2 days ahead.', 'Host has up to 8 hours to reply, or until pickup if sooner.'],
      ['Instant book', 'Confirmed immediately when available.', 'No host approval required; host already agreed to the rental terms.'],
    ],
  },

  { type: 'section', title: 'Trip extensions' },
  {
    type: 'p',
    text: 'Guests should request an extension before the trip ends. How long the host has to respond depends on when the extension was sent. A request sent after the return time is answered as soon as the host can.',
  },
  {
    type: 'table',
    headers: ['Extension sent', 'Host response window'],
    rows: [
      ['1 hour before the trip ends', '30 minutes'],
      ['2 hours before the trip ends', '1 hour'],
      ['1 day before the trip ends', '12 hours'],
    ],
  },

  {
    type: 'p',
    text: `${POLICY_COPY.graceNote} Returns and extensions within the grace period don't incur late fees. If the return time and the grace period have passed and the guest still has the ride, the guest can still extend. ${POLICY_COPY.lateExtensionRule}`,
  },
  {
    type: 'p',
    text: POLICY_COPY.autoExtendRule,
  },

  { type: 'section', title: 'Time between trips' },
  {
    type: 'p',
    text: 'Hosts set the time between trips (default 1 hour) so a vehicle can be returned and prepared. Same-day turnover is allowed when the buffer fits.',
  },

  { type: 'section', title: 'Charges' },
  {
    type: 'p',
    text: 'A Rent Your Ride trip day is 24 hours. Trips are charged in whole days only: any time up to 24 hours counts as 1 day, and each additional 24-hour period (or part of one) counts as another full day. The same rule applies to trip extensions, and extension days are rounded up.',
  },
];
