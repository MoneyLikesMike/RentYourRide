import { button, buttonPair, callout, priceBox, row, text, tripCard } from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

const O = 'https://fedev.rentyourride.ca';
const MAPS = 'https://www.google.com/maps/dir/?api=1&destination=123%20Example%20St%2C%20Winnipeg';

/**
 * One extra day at $58. Service fee is 25% of that day ($14.50); the guest trip fee is 10% ($5.80).
 * Late-extension rows stay empty here and appear only when the saved pricing has them.
 */
const EXT = {
  ...BOOKING_SAMPLE,
  'Booking.PricePerDay': '$58.00',
  'Booking.TripDaysLabel': '1 day',
  'Booking.BaseTripSubtotal': '$58.00',
  'Booking.DiscountLabel': '',
  'Booking.DiscountAmount': '',
  'Booking.ExtraKms': '',
  'Booking.ExtraFuel': '',
  'Booking.ExtraClean': '',
  'Booking.ExtraDelivery': '',
  'Booking.HasExtras': '',
  'Booking.Subtotal': '$58.00',
  'Booking.TripFee': '$5.80',
  'Booking.GuestPayTotal': '$63.80',
  'Booking.ServiceFeeLabel': 'Service fee (25%)',
  'Booking.ServiceFeeDeduction': '($14.50)',
  'Booking.ServiceFeeMinus': '\u2212$14.50',
  'Booking.HostRecieveTotal': '$43.50',
  'Extension.StartDate': 'December 10, 2026 at 2:30 PM CT',
  'Extension.EndDate': 'December 11, 2026 at 2:30 PM CT',
  'Extension.CurrentReturnLabel': 'Thu, Dec 10 · 2:30 PM',
  'Extension.NewReturnLabel': 'Fri, Dec 11 · 2:30 PM',
  'Extension.OriginalReturn': 'Thu, Dec 10 at 2:30 PM',
  'Extension.NewReturn': 'Fri, Dec 11 at 2:30 PM',
  'Extension.LateFee': '',
  'Extension.LateProcessing': '',
  'Extension.TotalLabel': 'Total',
  'Extension.GuestSubject': 'Dana Confirmed Your Extension ✅',
  'Extension.GuestIntro': 'Dana accepted. Enjoy the extra time!',
  'Extension.HostSubject': 'You Confirmed A Trip Extension ✅',
  'Extension.HostIntro': 'you accepted Amara’s extension. Your calendar is updated.',
  'Extension.GuestPreheader': 'Dana has until your return time to reply.',
  'Extension.HostPreheader': 'One more day: until Fri, Dec 11 at 2:30 PM.',
  'Url.ReturnDirections': MAPS,
  'Url.FindARide': `${O}/find-your-car`,
  'Policy.GraceLabel': '30-minute',
  'Payment.CardLabel': 'Visa •••• 4242',
};

const datesCard = (rows) => tripCard({ rows });

const extensionLines = (audience) => {
  const fee =
    audience === 'guest'
      ? row('Trip fee', '{{Booking.TripFee}}')
      : row('Service fee', '{{Booking.ServiceFeeMinus}}');
  return [
    row('{{Booking.PricePerDay}} × {{Booking.TripDaysLabel}}', '{{Booking.BaseTripSubtotal}}'),
    row('{{Booking.DiscountLabel}}', '{{Booking.DiscountAmount}}', { optional: 'Booking.DiscountAmount' }),
    fee,
    row('Late extension fee', '{{Extension.LateFee}}', { optional: 'Extension.LateFee' }),
    ...(audience === 'guest'
      ? [row('Processing fee', '{{Extension.LateProcessing}}', { optional: 'Extension.LateProcessing' })]
      : []),
  ];
};

const guestBox = () => priceBox({ lines: extensionLines('guest'), total: ['{{Extension.TotalLabel}}', '{{Booking.GuestPayTotal}}'] });
const hostBox = () => priceBox({ lines: extensionLines('host'), total: ['You earn', '{{Booking.HostRecieveTotal}}'] });

const bothReturns = () =>
  datesCard([
    row('Current return', '{{Extension.CurrentReturnLabel}}'),
    row('New return', '{{Extension.NewReturnLabel}}'),
  ]);

export default [
  {
    name: 'YouRequestedATripExtension',
    audience: 'guest',
    subject: 'You Sent A Trip Extension Request',
    preheader: '{{Extension.GuestPreheader}}',
    title: { image: 'ExtRequestSent', alt: 'Your Extension Request Was Sent' },
    body: [
      text('Hi {{Renter.FirstName}}, your request to keep the {{Vehicle.Model}} longer is with {{Host.FirstName}}. It isn’t confirmed yet.'),
      bothReturns(),
      guestBox(),
      callout(
        'info',
        'Until {{Host.FirstName}} accepts, your return time stays {{Extension.OriginalReturn}}. You’re only charged if they accept.',
      ),
      button('View your trip', '{{Url.Trip}}'),
    ],
    policy: null,
    sample: { ...EXT },
  },
  {
    name: 'TripExtensionRequestHost',
    audience: 'host',
    subject: '{{Renter.FirstName}} Wants To Extend Their Trip 😊',
    preheader: '{{Extension.HostPreheader}}',
    title: { image: 'ExtRequestHost', alt: 'Someone Would Like To Extend' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} would like to keep your {{Vehicle.Model}} longer. Let them know if it works.'),
      bothReturns(),
      hostBox(),
      buttonPair(['Accept', '{{Url.TripExtension}}'], ['Decline', '{{Url.TripExtension}}']),
    ],
    policy: null,
    sample: { ...EXT },
  },
  {
    name: 'YourTripExtensionIsConfirmedGuest',
    audience: 'guest',
    // An Instant Book ride is extended on the spot: nobody confirms it, so the subject and line change.
    subject: '{{Extension.GuestSubject}}',
    preheader: 'Your new return time is {{Extension.NewReturn}}.',
    title: { image: 'ExtApprovedGuest', alt: 'Your Trip Is Extended' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Extension.GuestIntro}}'),
      bothReturns(),
      guestBox(),
      button('View your trip', '{{Url.Trip}}'),
    ],
    policy: null,
    sample: { ...EXT, 'Extension.TotalLabel': 'Charged to Visa •••• 4242' },
  },
  {
    name: 'YouConfirmedATripExtension',
    audience: 'host',
    subject: '{{Extension.HostSubject}}',
    preheader: '{{Renter.FirstName}} now returns {{Extension.NewReturn}}.',
    title: { image: 'ExtApprovedHost', alt: 'You Confirmed An Extension' },
    body: [
      text('Hi {{Host.FirstName}}, {{Extension.HostIntro}}'),
      bothReturns(),
      hostBox(),
      button('View the trip', '{{Url.Trip}}'),
    ],
    policy: null,
    sample: { ...EXT },
  },
  {
    name: 'YourTripExtensionRequestWasDenied',
    audience: 'guest',
    subject: 'Your Extension Request Wasn’t Accepted',
    preheader: 'Please return the {{Vehicle.Model}} by {{Extension.OriginalReturn}}.',
    title: { image: 'ExtDeniedGuest', alt: 'Your Extension Wasn’t Accepted' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Host.FirstName}} can’t extend your trip this time. You weren’t charged.'),
      callout(
        'warn',
        'Please return the {{Vehicle.Model}} by your original time: {{Extension.OriginalReturn}}. Late fees may apply after the {{Policy.GraceLabel}} grace period.',
      ),
      button('Get directions', '{{Url.ReturnDirections}}', { secondary: ['Find another ride', '{{Url.FindARide}}'] }),
    ],
    policy: null,
    sample: { ...EXT },
  },
  {
    name: 'YouHaveDeniedATripExtenison',
    audience: 'host',
    subject: 'You Declined A Trip Extension',
    preheader: '{{Renter.FirstName}} still returns {{Extension.OriginalReturn}}.',
    title: { image: 'ExtDeniedHost', alt: 'You Declined An Extension' },
    body: [
      text('Hi {{Host.FirstName}}, you declined {{Renter.FirstName}}’s extension. Their return time stays {{Extension.OriginalReturn}}. We’ve let them know.'),
      datesCard([row('Current return', '{{Extension.CurrentReturnLabel}}')]),
      button('Message {{Renter.FirstName}}', '{{Url.Messages}}'),
    ],
    policy: null,
    sample: { ...EXT },
  },
];
