import type { ContentBlock } from '../pages/legalContentTypes';

export const OUT_OF_APP_POLICY_BLOCKS: ContentBlock[] = [
  { type: 'updated', text: 'Last updated: December 7, 2026' },
  {
    type: 'p',
    text: 'Rent Your Ride cannot condone or guarantee the safety of payments made outside the app or website — for example PayPal, Interac e-Transfer, cash, cheque, credit card or cryptocurrency sent directly between guest and host. Those off-platform transactions are prohibited.',
  },
  { type: 'section', title: 'Also prohibited outside Rent Your Ride' },
  {
    type: 'bullets',
    items: [
      'Booking or extending a trip without using the platform',
      'Collecting a hold or deposit outside Rent Your Ride (the app charges none)',
      'Paying for fuel, kilometres, cleaning or other after-trip charges outside after-trip charges in the app or website',
      'Arranging delivery or extras without listing them on the trip',
    ],
  },
  {
    type: 'p',
    text: 'Keep trip money and after-trip charges on Rent Your Ride so both sides stay protected. Message us from Help if someone asks you to pay outside the platform.',
  },
];
