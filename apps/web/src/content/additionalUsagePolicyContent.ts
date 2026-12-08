import type { ContentBlock } from '../pages/legalContentTypes';

export const ADDITIONAL_USAGE_POLICY_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: 'Last updated: December 7, 2026' },
  {
    type: 'p',
    text: 'Guests must return the vehicle at the scheduled trip end time. A late return can disrupt the host’s next trip. If you need more time, message your host as soon as you know and request an extension in the app or on the website. Extensions are only valid when booked through Rent Your Ride.',
  },
  { type: 'section', title: 'Guest obligation' },
  {
    type: 'p',
    text: 'Return the vehicle on time. If you might be late, contact the host and Rent Your Ride support right away and send a trip extension. An extension can’t be booked if there aren’t enough funds or the vehicle isn’t available — in that case, return it at the scheduled end time.',
  },
  { type: 'section', title: 'Host obligation' },
  {
    type: 'p',
    text: 'Hosts should try to accommodate late returns or extensions within reason, and stay in contact about return times. To charge for additional usage, message the guest promptly to extend the trip.',
  },
  { type: 'section', title: 'Late return charges' },
  {
    type: 'p',
    text: 'There is a 30-minute grace period after the scheduled return. Returning the vehicle late without the host’s approval is not permitted.',
  },
  {
    type: 'p',
    text: 'A return 30 minutes to 1 hour 59 minutes late is charged half of the trip’s average daily rate. A return 2 hours or more late is charged the full average daily rate. In either case the guest also pays the trip fee, a $20 inconvenience fee (to the host) and the processing fee.',
  },
  { type: 'section', title: 'Fuel' },
  {
    type: 'p',
    text: 'Return the vehicle with the same fuel (or charge) level as at pickup, unless you bought prepaid fuel. If it comes back lower, you pay the cost to refill to the pickup level using the host’s refuel price, plus a $10 inconvenience fee and the processing fee. With prepaid fuel there’s no fuel charge.',
  },
  { type: 'section', title: 'Kilometres' },
  {
    type: 'p',
    text: 'The listing’s daily kilometre allowance × trip days is included. Extra kilometres are charged at the listing’s overage rate (default $0.25/km) after the trip from the odometer photos, only if the host chooses. Unlimited kilometres has no overage charge.',
  },
  { type: 'section', title: 'Improper return' },
  {
    type: 'p',
    text: 'If the vehicle is returned to the wrong spot, abandoned, or the guest stops responding, an improper return fee of $50 plus the processing fee may be charged, in addition to any other charges.',
  },
];
