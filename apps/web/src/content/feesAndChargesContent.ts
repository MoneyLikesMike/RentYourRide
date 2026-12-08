import type { ContentBlock } from '../pages/legalContentTypes';

export const FEES_AND_CHARGES_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: 'Last updated: December 7, 2026' },
  {
    type: 'p',
    text: 'Prices on Rent Your Ride include all fees, so the total you see before you book is what you pay for the trip. Here’s what makes up that total, and what can be charged after a trip.',
  },

  { type: 'section', title: 'When you book' },
  {
    type: 'table',
    headers: ['Fee', 'Who pays', 'Amount'],
    rows: [
      [
        'Trip fee',
        'Guest',
        '10% of the trip price (after any longer-trip discount). Refunded when a trip is cancelled.',
      ],
      [
        'Rent Your Ride fee',
        'Host',
        '25% of the daily rate. Hosts keep 75%.',
      ],
      [
        'Extras (prepaid fuel, unlimited km, prepaid cleaning)',
        'Guest',
        'Set by the host. Paid to the host in full.',
      ],
      ['Delivery, both ways', 'Guest', 'Set by the host. Paid to the host in full.'],
      [
        'Longer-trip discount',
        '—',
        'Weekly (7+ days) and monthly (28+ days) discounts set by the host or smart pricing.',
      ],
    ],
  },

  { type: 'section', title: 'After the trip' },
  {
    type: 'p',
    text: 'Hosts choose whether to charge. Charges use the check-in and return photos and the rates on the listing, and go to the card the trip was booked with.',
  },
  {
    type: 'table',
    headers: ['Charge', 'Amount', 'Inconvenience fee'],
    rows: [
      [
        'Extra kilometres',
        'Kilometres over the trip allowance × the listing’s rate (for example $0.25/km)',
        '—',
      ],
      [
        'Fuel',
        'The cost to refill to the pickup level, using the host’s refuel price',
        '$10',
      ],
      ['Cleaning', '$150, with a photo', '$10'],
      ['Smoking or pets', '$150, with a photo', '$10'],
      [
        'Late return',
        '30 min grace. 30 min to 1 h 59 min: half the average daily rate. 2 h or more: the full average daily rate. Plus the trip fee.',
        '$20',
      ],
      [
        'Improper return',
        '$50 if it’s returned to the wrong spot, abandoned, or the guest stops responding',
        '—',
      ],
      ['Tickets and tolls', 'The amount of the ticket or toll', '$10'],
      ['Processing fee', '10% of after-trip charges (minimum $1)', '—'],
    ],
  },

  { type: 'section', title: 'Cancellation' },
  {
    type: 'p',
    text: 'Guest cancellation fees and refunds are in the Cancellation policy. The trip fee is refunded when you cancel according to that policy.',
  },

  { type: 'section', title: 'Travel credit and invites' },
  {
    type: 'p',
    text: 'Give $25, get $25: when someone signs up with your invite code, you both receive $25 in travel credit. One welcome credit per new account.',
  },
  {
    type: 'p',
    text: 'Credit applies to the trip price, not the trip fee or after-trip charges. It can’t be cashed out, doesn’t expire while your account is open, and returns in full if a trip is cancelled.',
  },

  { type: 'section', title: 'Payouts and taxes' },
  {
    type: 'p',
    text: 'Hosts are paid through Stripe the day after each trip ends. Banks usually show it 2 business days later. Hosts can choose weekly payouts on Mondays.',
  },
  {
    type: 'p',
    text: 'RentYourRide Ltd. sends hosts and the CRA a yearly earnings summary. Hosts add a SIN or business number (and GST/HST if registered) in Payout settings.',
  },

  {
    type: 'p',
    text: 'Questions about a charge? Guests can ask for help within 48 hours of a charge, from the trip page or the Help centre. Never pay a host outside Rent Your Ride.',
  },
];