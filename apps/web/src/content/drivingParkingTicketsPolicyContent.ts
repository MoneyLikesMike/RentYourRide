import type { ContentBlock } from '../pages/legalContentTypes';

export const DRIVING_PARKING_TICKETS_POLICY_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: 'Last updated: December 7, 2026' },
  { type: 'section', title: 'Responsibilities' },
  {
    type: 'p',
    text: 'If you receive a ticket or toll during your trip, notify your host as soon as possible. Pay the full cost immediately when you can. If you pay the issuer directly, send your host proof of payment — you will not be charged an inconvenience fee or processing fee for that ticket.',
  },
  {
    type: 'p',
    text: 'When a host receives a ticket or toll in the mail, they may charge it through after-trip charges on Rent Your Ride. The charge includes the ticket or toll amount, a $10 inconvenience fee, and the processing fee. Any late fees from the issuer may be your responsibility if the ticket was not paid on time.',
  },
  {
    type: 'p',
    text: 'If you disagree with a charge, ask for help within 48 hours of the charge from the trip page or the Help centre. Hosts have up to 90 days after the trip to submit a ticket that arrives by mail.',
  },
  { type: 'section', title: 'Toll fees' },
  {
    type: 'p',
    text: 'Guests are responsible for tolls incurred during the trip. If a toll is not paid properly, any toll and administration costs are the guest’s responsibility.',
  },
  {
    type: 'p',
    text: 'For electronic tolls, the guest should pay through after-trip charges on Rent Your Ride. Paying a host directly outside the platform is not permitted.',
  },
  { type: 'section', title: 'Tickets received during a trip' },
  {
    type: 'p',
    text: 'If a ticket is issued during your trip, you are responsible for paying it in full before or when you return the vehicle.',
  },
  {
    type: 'p',
    text: 'If a ticket arrives later and matches your trip window, send it to Rent Your Ride support. We authenticate it, match it to the guest, and add it through after-trip charges if needed.',
  },
  {
    type: 'p',
    text: 'Notify your host when you pay a fine during the trip and share proof so they know it is settled.',
  },
  {
    type: 'p',
    text: 'For camera violations mailed to the host, Rent Your Ride can provide information so the host may contest or transfer liability to the guest when permitted.',
  },
  { type: 'section', title: 'Cars towed to impound lots' },
  {
    type: 'p',
    text: 'If the vehicle is towed to an impound lot during a trip, the guest is responsible for tow and impound fees. Rent Your Ride can share documentation the host or guest needs to retrieve the vehicle when requested.',
  },
  { type: 'section', title: 'Parking rules for street parking' },
  {
    type: 'p',
    text: 'At the end of a trip, park where the vehicle can stay legally for at least 24 hours — no expired meters, street-cleaning windows, or time limits that would cause a ticket or tow.',
  },
  {
    type: 'p',
    text: 'If the vehicle is ticketed or towed because of where it was left, the guest is responsible for all related fines and fees.',
  },
];