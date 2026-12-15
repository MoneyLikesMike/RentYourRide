import { button, callout, row, text, tripCard } from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

const MERGE = {
  ...BOOKING_SAMPLE,
  'Merge.PickupLabel': 'Wed, Dec 9 · 10:00 AM',
  'Merge.NewReturnLabel': 'Sat, Dec 12 · 2:30 PM',
  'Merge.NewReturn': 'Sat, Dec 12 at 2:30 PM',
  'Merge.ExtraChargeLabel': '$63.80',
  'Merge.ChargeLine': 'Extra charge: $63.80 for the gap, charged to Visa •••• 4242.',
  'Merge.PaymentMovedLine': 'Your $38.20 payment for RYR-565F now counts toward this trip.',
  'Merge.HostEarnLabel': '$43.50 more',
};

const datesCard = (rows) => tripCard({ rows });

export default [
  {
    name: 'TripsCombinedGuest',
    audience: 'guest',
    subject: 'We Combined Your Trips ✅',
    preheader: 'Your trip now ends {{Merge.NewReturn}}.',
    title: { image: 'TripsCombinedGuest', alt: 'Your Trips Are Combined' },
    body: [
      text('Hi {{Renter.FirstName}}, we combined your two trips on the {{Vehicle.Model}} into one. Your trip now ends {{Merge.NewReturn}}.'),
      datesCard([
        row('Pick-up', '{{Merge.PickupLabel}}'),
        row('New return', '{{Merge.NewReturnLabel}}'),
        row('Extra charge', '{{Merge.ExtraChargeLabel}}'),
      ]),
      text('{{Merge.PaymentMovedLine}}'),
      callout('info', '{{Merge.ChargeLine}}'),
      button('View your trip', '{{Url.Trip}}'),
    ],
    policy: null,
    sample: { ...MERGE },
  },
  {
    name: 'TripsCombinedHost',
    audience: 'host',
    subject: '{{Renter.FirstName}}’s Two Trips Are Now One',
    preheader: 'The trip now ends {{Merge.NewReturn}}.',
    title: { image: 'TripsCombinedHost', alt: 'Two Trips, Now One' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}}’s two trips on your {{Vehicle.Model}} are now one. Your calendar stays blocked through the new return.'),
      datesCard([
        row('Pick-up', '{{Merge.PickupLabel}}'),
        row('New return', '{{Merge.NewReturnLabel}}'),
        row('You earn', '{{Merge.HostEarnLabel}}'),
      ]),
      button('View the trip', '{{Url.Trip}}'),
    ],
    policy: null,
    sample: { ...MERGE },
  },
];
