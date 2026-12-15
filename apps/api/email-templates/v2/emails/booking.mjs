import {
  button, buttonPair, callout, guestPriceBox, hostPriceBox, inlineLink, link, priceBox, row, steps, text,
  tripCard, whenSet,
} from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

const cancelPolicy = (label = 'cancellation policy') => inlineLink(label, '{{Url.CancellationPolicy}}');

/** Trip card rows. `where` adds the address (hidden until the guest may see it). `who` is the other person. */
const tripRows = ({ where = false, who } = {}) => [
  row('Pick-up', '{{Booking.PickupLabel}}'),
  row('Return', '{{Booking.ReturnLabel}}'),
  ...(where ? [row('Where', '{{Booking.PickupAddress}}', { optional: 'Booking.PickupAddress' })] : []),
  ...(who ? [who] : []),
];

/**
 * Refund boxes are not a trip-price breakdown, but the shared check requires the guest fee name
 * wherever "Price details" appears. ShowTripFee stays '' so this row is not shown.
 */
const hiddenTripFee = row('Trip fee', '{{Booking.TripFee}}', { optional: 'Booking.ShowTripFee' });

const SAMPLE = {
  ...BOOKING_SAMPLE,
  'Booking.ReplyWindow': '8 hours',
  'Booking.ReplyHas': '8 hours',
  'Booking.ReplyWhen': 'within 8 hours',
  'Booking.InstantBook': '',
  'Booking.GuestConfirmSubject': 'Dana Confirmed Your Booking \u2705',
  'Booking.GuestConfirmLead': 'Hi Amara, Dana accepted your request. You\u2019re all set!',
  'Booking.HostConfirmSubject': 'You Confirmed Amara\u2019s Booking \u2705',
  'Booking.HostConfirmLead': 'Hi Dana, you accepted Amara\u2019s request. The dates are blocked on your calendar.',
  'Booking.CancelPreheader': 'Your refund of $144.10 is on its way.',
  'Booking.CancelLead': 'Hi Amara, you cancelled your trip with Dana. Here\u2019s your refund.',
  'Booking.HostPayoutLabel': '$0.00 (cancelled more than 24 h ahead)',
  'Booking.CardLabel': 'Visa •••• 4242',
  'Booking.ChargeTotalLabel': 'Charged to Visa •••• 4242',
  'Booking.PaidAmount': '$144.10',
  'Booking.CancellationFee': '$0.00',
  'Booking.RefundAmount': '$144.10',
  'Booking.HasRefund': 'yes',
  'Booking.RefundTotalLabel': 'Refund to Visa •••• 4242',
  'Booking.FullRefundLabel': 'Full refund to Visa •••• 4242',
  'Booking.CreditRefund': '',
  'Booking.ChargeFailed': '',
  'Booking.ShowTripFee': '',
  'Booking.HostPayout': '$0.00',
  'Booking.HostPayoutNote': 'cancelled more than 24 h ahead',
  'Booking.ShowHostPayout': 'yes',
  'Url.FindARide': 'https://fedev.rentyourride.ca/find-your-car',
  'Url.Calendar': 'https://fedev.rentyourride.ca/hosting/calendar?ride=listing-1',
  'Url.InstantBook': 'https://fedev.rentyourride.ca/list-your-ride/listing-1/6',
};

const findRide = () => button('Find another ride', '{{Url.FindARide}}');

export default [
  {
    name: 'YouSentAReservationRequest',
    audience: 'guest',
    subject: 'You Sent A Booking Request',
    preheader: '{{Host.FirstName}} has {{Booking.ReplyHas}} to reply.',
    title: { image: 'BookingRequestSent', alt: 'Your Booking Request Was Sent' },
    body: [
      text('Hi {{Renter.FirstName}}, your request is with {{Host.FirstName}}. This isn’t a confirmed booking yet — you’ll hear back {{Booking.ReplyWhen}}.'),
      tripCard({ rows: tripRows({ where: true }) }),
      guestPriceBox({ totalLabel: 'Total', totalValue: '{{Booking.GuestPayTotal}}' }),
      callout('info', 'We’ve checked your card. You’re only charged if {{Host.FirstName}} accepts. If they don’t, any hold is released.'),
      button('View your request', '{{Url.Trip}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: `Need to cancel? Read our ${cancelPolicy()} first — fees may apply.`,
    sample: { ...SAMPLE },
  },
  {
    name: 'BookingRequest',
    audience: 'host',
    subject: 'You Have A Booking Request 😊',
    preheader: '{{Renter.FirstName}} wants your {{Vehicle.Model}} {{Booking.DateRangeShort}}. Reply {{Booking.ReplyWhen}}.',
    title: { image: 'BookingRequestHost', alt: 'Someone Would Like To Book Your Ride!' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} would like to book your ride. Reply {{Booking.ReplyWhen}} or the request expires.'),
      tripCard({ rows: tripRows({ where: true, who: row('Guest', '{{Renter.FirstName}}') }) }),
      hostPriceBox(),
      buttonPair(['Accept', '{{Url.Trip}}'], ['Decline', '{{Url.TripDecline}}']),
      text(`Questions first? ${link('Message {{Renter.FirstName}}', '{{Url.Messages}}', 'data-cta="link"')}`),
    ],
    policy: `If you accept and later cancel, penalties may apply. Read our ${cancelPolicy()}.`,
    sample: { ...SAMPLE },
  },
  {
    name: 'BookingRequestConfirmedGuest',
    audience: 'guest',
    subject: '{{Booking.GuestConfirmSubject}}',
    preheader: 'You’re all set for {{Booking.DateRangeShort}}. Here’s your receipt.',
    title: { image: 'BookingConfirmedGuest', alt: 'You’re Booked!' },
    body: [
      text('{{Booking.GuestConfirmLead}}'),
      tripCard({ rows: tripRows({ where: true, who: row('Host', '{{Host.FirstName}}') }) }),
      guestPriceBox({ totalLabel: '{{Booking.ChargeTotalLabel}}', totalValue: '{{Booking.GuestPayTotal}}' }),
      steps([
        'Message {{Host.FirstName}} to plan the pick-up.',
        'Bring your driver’s licence.',
        'Check in with photos in the app when you pick up the ride.',
      ]),
      button('View your trip', '{{Url.Trip}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: `Need to cancel? Read our ${cancelPolicy()} first — fees may apply.`,
    sample: { ...SAMPLE },
  },
  {
    name: 'ConfirmedBookingRequestHost',
    audience: 'host',
    subject: '{{Booking.HostConfirmSubject}}',
    preheader: '{{Booking.DateRangeShort}} is booked. You’ll earn {{Booking.HostRecieveTotal}}.',
    title: { image: 'BookingConfirmedHost', alt: 'You Confirmed A Booking' },
    body: [
      text('{{Booking.HostConfirmLead}}'),
      tripCard({ rows: tripRows({ where: true, who: row('Guest', '{{Renter.FirstName}}') }) }),
      hostPriceBox(),
      button('View the trip', '{{Url.Trip}}', { secondary: ['Message {{Renter.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: `If you cancel now, penalties may apply. Read our ${cancelPolicy()}.`,
    sample: { ...SAMPLE },
  },
  {
    name: 'YourBookingRequestWasDenied',
    audience: 'guest',
    subject: 'Your Booking Request Wasn’t Accepted',
    preheader: 'You weren’t charged. Let’s find you another ride.',
    title: { image: 'BookingDeniedGuest', alt: 'Let’s Find You Another Ride' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Host.FirstName}} couldn’t take your request for {{Booking.DateRangeShort}}. You weren’t charged, and any hold on your card is released.'),
      tripCard({ rows: tripRows() }),
      findRide(),
    ],
    policy: null,
    sample: { ...SAMPLE },
  },
  {
    name: 'YouDeniedABookingRequest',
    audience: 'host',
    subject: 'You Declined A Booking Request',
    preheader: 'We let {{Renter.FirstName}} know.',
    title: { image: 'BookingDeniedHost', alt: 'You Declined A Request' },
    body: [
      text('Hi {{Host.FirstName}}, you declined {{Renter.FirstName}}’s request for {{Booking.DateRangeShort}}. We’ve let them know.'),
      tripCard({ rows: tripRows() }),
      callout('info', 'Tip: keep your calendar up to date so you only get requests you can take.'),
      button('Update your calendar', '{{Url.Calendar}}'),
    ],
    policy: null,
    sample: { ...SAMPLE },
  },
  {
    name: 'BookingRequestExpiredGuest',
    audience: 'guest',
    subject: 'Your Booking Request Expired',
    preheader: '{{Host.FirstName}} didn’t reply in time. You weren’t charged.',
    title: { image: 'BookingExpiredGuest', alt: 'Your Request Expired' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Host.FirstName}} didn’t reply {{Booking.ReplyWhen}}, so your request expired. You weren’t charged, and any hold on your card is released.'),
      tripCard({ rows: tripRows() }),
      findRide(),
    ],
    policy: null,
    sample: { ...SAMPLE },
  },
  {
    name: 'BookingRequestExpiredHost',
    audience: 'host',
    subject: 'A Booking Request Expired',
    preheader: 'You didn’t reply to {{Renter.FirstName}} in time.',
    title: { image: 'BookingExpiredHost', alt: 'A Request Expired' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}}’s request for {{Booking.DateRangeShort}} expired because it wasn’t answered {{Booking.ReplyWhen}}.'),
      callout('info', 'Turn on Instant Book to skip requests.'),
      button('Turn on Instant Book', '{{Url.InstantBook}}'),
    ],
    policy: null,
    sample: { ...SAMPLE },
  },
  {
    name: 'YouCancelledYourTripGuest',
    audience: 'guest',
    subject: 'Your Trip Was Cancelled',
    preheader: '{{Booking.CancelPreheader}}',
    title: { image: 'CancelledByGuestGuest', alt: 'Your Trip Was Cancelled' },
    body: [
      text('{{Booking.CancelLead}}'),
      tripCard({ rows: tripRows() }),
      priceBox({
        lines: [
          row('Paid', '{{Booking.PaidAmount}}'),
          row('Cancellation fee', '{{Booking.CancellationFee}}'),
          row('Travel credit', '{{Booking.CreditRefund}}', { optional: 'Booking.CreditRefund' }),
          hiddenTripFee,
        ],
        total: ['{{Booking.RefundTotalLabel}}', '{{Booking.RefundAmount}}'],
      }),
      whenSet(
        'Booking.ChargeFailed',
        callout('warn', 'We couldn’t charge the cancellation amount yet. Update your card and we’ll try again.'),
      ),
      findRide(),
    ],
    policy: `See how refunds work in our ${cancelPolicy()}.`,
    sample: { ...SAMPLE },
  },
  {
    name: 'HostCancelledYourTripGuest',
    audience: 'guest',
    subject: '{{Host.FirstName}} Cancelled Your Trip',
    preheader: 'You’ll get a full refund. Let’s find you another ride.',
    title: { image: 'CancelledByHostGuest', alt: 'Your Host Cancelled' },
    body: [
      text('Hi {{Renter.FirstName}}, we’re sorry — {{Host.FirstName}} had to cancel your trip. You’ll get a full refund.'),
      tripCard({ rows: tripRows() }),
      priceBox({
        lines: [
          row('Paid', '{{Booking.PaidAmount}}'),
          row('Travel credit', '{{Booking.CreditRefund}}', { optional: 'Booking.CreditRefund' }),
          hiddenTripFee,
        ],
        total: ['{{Booking.FullRefundLabel}}', '{{Booking.RefundAmount}}'],
      }),
      button('Find another ride', '{{Url.FindARide}}', { secondary: ['Contact support', '{{Url.Contact}}'] }),
    ],
    policy: null,
    sample: { ...SAMPLE },
  },
  {
    name: 'GuestCancelledTripHost',
    audience: 'host',
    subject: '{{Renter.FirstName}} Cancelled Their Trip',
    preheader: '{{Booking.DateRangeShort}} is open again.',
    title: { image: 'CancelledHost', alt: 'A Trip Was Cancelled' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} cancelled their trip in your {{Vehicle.Model}}. Your calendar is open again for those dates.'),
      tripCard({
        rows: [
          ...tripRows(),
          row('Your payout', '{{Booking.HostPayoutLabel}}', { optional: 'Booking.ShowHostPayout' }),
        ],
      }),
      button('View your calendar', '{{Url.Calendar}}'),
    ],
    policy: null,
    sample: { ...SAMPLE },
  },
];
