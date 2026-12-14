import { button, callout, inlineLink, priceBox, row, steps, text, tripCard } from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

const O = 'https://fedev.rentyourride.ca';
const MAPS = 'https://www.google.com/maps/dir/?api=1&destination=123%20Example%20St%2C%20Winnipeg';

const TRIP_SAMPLE = {
  ...BOOKING_SAMPLE,
  'Booking.PickupWhen': 'Wed, Dec 9 at 10:00 AM',
  'Booking.ReturnWhen': 'Thu, Dec 10 at 2:30 PM',
  'Booking.ReturnClock': '2:30 PM',
  'Booking.ReturnSpot': 'Same as pick-up',
  'Booking.ReturnedLabel': 'Thu, Dec 10 · 2:21 PM',
  'CheckIn.PhotoLabel': '12 photos',
  'Url.PickupDirections': MAPS,
  'Url.ReturnDirections': MAPS,
  'Url.TripPhotos': `${O}/profile/trips/4821abcd-0000-0000-0000-000000000000/photos`,
  'Url.TripInspection': `${O}/profile/trips/4821abcd-0000-0000-0000-000000000000/inspection`,
  'Url.FindARide': `${O}/find-your-car`,
  'Url.PaymentMethods': `${O}/profile/payments`,
  'Policy.LateExtensionAgreement':
    'Extending after the return time has passed adds a late extension fee of $20.00 plus a processing fee.',
  'Policy.ChargeWindow': '24 hours',
  'Policy.GraceLabel': '30 minutes',
  'Policy.HelpWindow': '48 hours',
  'Payment.CardLabel': 'Visa •••• 4242',
  'Payment.CardPhrase': 'Visa •••• 4242',
};

const guidelines = (who) =>
  inlineLink(`${who} guidelines`, who === 'guest' ? '{{Url.GuestGuidelines}}' : '{{Url.HostGuidelines}}');

const pickupCard = (extra = []) =>
  tripCard({
    rows: [
      row('Pick-up', '{{Booking.PickupLabel}}'),
      row('Return', '{{Booking.ReturnLabel}}'),
      row('Where', '{{Booking.PickupAddress}}', { optional: 'Booking.PickupAddress' }),
      ...extra,
    ],
  });

const returnCard = (label) =>
  tripCard({
    rows: [row(label, '{{Booking.ReturnLabel}}'), row('Return spot', '{{Booking.ReturnSpot}}')],
  });

/** Worked example from after-trip-charges.ts (exampleFacts + quoteCharges): lines sum to the charged total. */
const CHARGE_SAMPLE = {
  ...TRIP_SAMPLE,
  'Charge.KmLabel': 'Extra kilometres (38 km × $0.25)',
  'Charge.KmAmount': '$9.50',
  'Charge.FuelLabel': 'Fuel (2 quarters · refuel $40.00 + $10.00)',
  'Charge.FuelAmount': '$50.00',
  'Charge.CleaningLabel': '',
  'Charge.CleaningAmount': '',
  'Charge.SmokingLabel': '',
  'Charge.SmokingAmount': '',
  'Charge.LateLabel': 'Late return (132 min late · $58.00 + $20.00)',
  'Charge.LateAmount': '$78.00',
  'Charge.ImproperLabel': '',
  'Charge.ImproperAmount': '',
  'Charge.TripFee': '$5.80',
  'Charge.Processing': '$13.75',
  'Charge.Total': '$157.05',
  'Charge.TotalLabel': 'Charged to Visa •••• 4242',
  'Charge.HelpWindow': '48 hours',
  'Charge.RetryCallout': 'We’ll try again in 24 hours. Add or update a card now so it goes through.',
  'Charge.DeclinedPreheader': 'We couldn’t charge $157.05. We’ll try again in 24 hours.',
};

const chargeRow = (slot) =>
  row(`{{Charge.${slot}Label}}`, `{{Charge.${slot}Amount}}`, { optional: `Charge.${slot}Amount` });

const chargeBox = () =>
  priceBox({
    lines: [
      chargeRow('Km'),
      chargeRow('Fuel'),
      chargeRow('Cleaning'),
      chargeRow('Smoking'),
      chargeRow('Late'),
      chargeRow('Improper'),
      row('Trip fee', '{{Charge.TripFee}}', { optional: 'Charge.TripFee' }),
      row('Processing fee', '{{Charge.Processing}}', { optional: 'Charge.Processing' }),
    ],
    total: ['{{Charge.TotalLabel}}', '{{Charge.Total}}'],
  });

export default [
  {
    name: 'YourTripIsBeginningSoonGuest',
    audience: 'guest',
    subject: 'Your Trip With {{Host.FirstName}} Starts Tomorrow 👀',
    preheader: 'Pick-up {{Booking.PickupWhen}}.',
    title: { image: 'TripStartsSoonGuest', alt: 'Your Trip Is Starting Soon' },
    body: [
      text('Hi {{Renter.FirstName}}, your trip with {{Host.FirstName}} starts tomorrow. Here’s what to have ready.'),
      pickupCard(),
      steps([
        'Confirm the pick-up details with {{Host.FirstName}}.',
        'Bring your driver’s licence.',
        'Check in with photos before you drive away.',
      ]),
      button('Get directions', '{{Url.PickupDirections}}', {
        secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'],
      }),
    ],
    policy: `Read our ${guidelines('guest')} · ${inlineLink('cancellation policy', '{{Url.CancellationPolicy}}')}`,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'TripBeginningSoonHost',
    audience: 'host',
    subject: 'Your Trip With {{Renter.FirstName}} Starts Tomorrow 👀',
    preheader: 'Pick-up {{Booking.PickupWhen}}.',
    title: { image: 'TripStartsSoonHost', alt: 'Your Trip Is Starting Soon' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} picks up your {{Vehicle.Model}} tomorrow.'),
      pickupCard([row('Guest', '{{Renter.FirstName}}')]),
      steps([
        'Confirm the pick-up details with {{Renter.FirstName}}.',
        'Clean the ride and top up the fuel.',
        'Check in with photos at hand-over.',
      ]),
      button('Message {{Renter.FirstName}}', '{{Url.Messages}}'),
    ],
    policy: `Read our ${guidelines('host')}`,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'YoureCheckedInGuest',
    audience: 'guest',
    subject: 'You’re Checked In 😀',
    preheader: 'Enjoy the drive. Return by {{Booking.ReturnWhen}}.',
    title: { image: 'CheckedInGuest', alt: 'You’re Checked In' },
    body: [
      text('Hi {{Renter.FirstName}}, you’re checked in to {{Host.FirstName}}’s {{Vehicle.Model}}. Enjoy the drive!'),
      returnCard('Return by'),
      callout(
        'info',
        'Need more time? Extend in the app before {{Booking.ReturnClock}}. It’s the normal daily price, with no late fee.',
      ),
      button('Open your trip', '{{Url.Trip}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: null,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'GuestHasCheckedInUsingYourRide',
    audience: 'host',
    subject: '{{Renter.FirstName}} Has Checked In 👍',
    preheader: 'Your {{Vehicle.Model}} is on the road until {{Booking.ReturnWhen}}.',
    title: { image: 'CheckedInHost', alt: 'Your Guest Has Checked In' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} checked in and is on the road with your {{Vehicle.Model}}.'),
      tripCard({
        rows: [
          row('Due back', '{{Booking.ReturnLabel}}'),
          row('Check-in photos', '{{CheckIn.PhotoLabel}}', { optional: 'CheckIn.PhotoLabel' }),
        ],
      }),
      button('See check-in photos', '{{Url.TripPhotos}}', {
        secondary: ['Message {{Renter.FirstName}}', '{{Url.Messages}}'],
      }),
    ],
    policy: null,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'YourTripIsEndingSoonGuest',
    audience: 'guest',
    subject: 'Your Trip Ends Tomorrow 👀',
    preheader: 'Return by {{Booking.ReturnWhen}}.',
    title: { image: 'TripEndingSoonGuest', alt: 'Your Trip Is Ending Soon' },
    body: [
      text('Hi {{Renter.FirstName}}, your trip ends tomorrow at {{Booking.ReturnClock}}.'),
      returnCard('Return by'),
      callout(
        'warn',
        'Need more time? Extend in the app before your return time. {{Policy.LateExtensionAgreement}}',
      ),
      button('Extend your trip', '{{Url.TripExtend}}', {
        secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'],
      }),
    ],
    policy: `Read our ${guidelines('guest')}`,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'YourTripIsEndingSoonHost',
    audience: 'host',
    subject: '{{Renter.FirstName}}’s Trip Ends Tomorrow 👀',
    preheader: 'Your {{Vehicle.Model}} is due back {{Booking.ReturnWhen}}.',
    title: { image: 'TripEndingSoonHost', alt: 'Your Trip Is Ending Soon' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}}’s trip ends tomorrow at {{Booking.ReturnClock}}. Send them any return details.'),
      tripCard({
        rows: [row('Due back', '{{Booking.ReturnLabel}}'), row('Guest', '{{Renter.FirstName}}')],
      }),
      button('Message {{Renter.FirstName}}', '{{Url.Messages}}'),
    ],
    policy: `Read our ${guidelines('host')}`,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'YoureCheckedOutGuest',
    audience: 'guest',
    subject: 'Thanks For Riding With {{Host.FirstName}} 👋',
    preheader: 'Your trip is over. How did it go?',
    title: { image: 'CheckedOutGuest', alt: 'You’re Checked Out' },
    body: [
      text('Hi {{Renter.FirstName}}, thanks for returning the {{Vehicle.Model}}. Your trip is complete.'),
      tripCard({
        rows: [
          row('Returned', '{{Booking.ReturnedLabel}}', { optional: 'Booking.ReturnedLabel' }),
          row('Total paid', '{{Booking.GuestPayTotal}}'),
        ],
      }),
      text('Reviews keep Rent Your Ride a trusted community. It only takes a moment.'),
      button('Review {{Host.FirstName}}', '{{Url.TripReview}}'),
    ],
    policy: null,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'GuestCheckedOutOfYourRide',
    audience: 'host',
    subject: '{{Renter.FirstName}} Has Checked Out',
    preheader: 'Your {{Vehicle.Model}} is back. Review your guest.',
    title: { image: 'CheckedOutHost', alt: 'Your Ride Is Back' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} returned your {{Vehicle.Model}} and checked out.'),
      tripCard({
        rows: [
          row('Returned', '{{Booking.ReturnedLabel}}', { optional: 'Booking.ReturnedLabel' }),
          row('Your payout', '{{Booking.HostRecieveTotal}}'),
        ],
      }),
      callout(
        'info',
        'Something wrong? You have {{Policy.ChargeWindow}} to add after-trip charges like fuel, cleaning or a late return fee.',
      ),
      button('Review {{Renter.FirstName}}', '{{Url.TripReview}}', {
        secondary: ['Add after-trip charges', '{{Url.TripInspection}}'],
      }),
    ],
    policy: null,
    sample: { ...TRIP_SAMPLE },
  },
  {
    name: 'AfterTripChargesGuest',
    audience: 'guest',
    subject: 'After-Trip Charges From {{Host.FirstName}}',
    preheader: '{{Host.FirstName}} added {{Charge.Total}} after your trip.',
    title: { image: 'AfterTripCharges', alt: 'After-Trip Charges' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Host.FirstName}} added charges after your trip. Here’s what they’re for.'),
      chargeBox(),
      text('Think something’s wrong? Ask for help within {{Charge.HelpWindow}}.'),
      button('See the details', '{{Url.TripCharges}}', { secondary: ['Contact support', '{{Url.Contact}}'] }),
    ],
    policy: `See ${inlineLink('Terms §8.7 and §8.10', '{{Url.Terms}}')} for how after-trip charges work.`,
    sample: { ...CHARGE_SAMPLE },
  },
  {
    name: 'UpdateYourCardGuest',
    audience: 'guest',
    subject: 'Action Needed: Update Your Card',
    preheader: '{{Charge.DeclinedPreheader}}',
    title: { image: 'CardDeclined', alt: 'Please Update Your Card' },
    body: [
      text('Hi {{Renter.FirstName}}, we couldn’t charge your {{Payment.CardPhrase}} for {{Charge.Total}} in after-trip charges.'),
      callout('warn', '{{Charge.RetryCallout}}'),
      button('Update your card', '{{Url.PaymentMethods}}'),
    ],
    policy: null,
    sample: { ...CHARGE_SAMPLE },
  },
];
