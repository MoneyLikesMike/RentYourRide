import {
  button, buttonPair, callout, guestPriceBox, hostPriceBox, inlineLink, link, row, text, tripCard,
} from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

const cancelPolicy = (label = 'cancellation policy') => inlineLink(label, '{{Url.CancellationPolicy}}');

/** Trip card rows shared by the booking emails. `who` adds the other person. */
const tripRows = ({ who } = {}) => [
  row('Pick-up', '{{Booking.PickupLabel}}'),
  row('Return', '{{Booking.ReturnLabel}}'),
  row('Where', '{{Booking.PickupAddress}}', { optional: 'Booking.PickupAddress' }),
  ...(who ? [who] : []),
];

export default [
  {
    name: 'YouSentAReservationRequest',
    audience: 'guest',
    subject: 'You Sent A Booking Request',
    preheader: '{{Host.FirstName}} has 24 hours to reply.',
    title: { image: 'BookingRequestSent', alt: 'Your Booking Request Was Sent' },
    body: [
      text('Hi {{Renter.FirstName}}, your request is with {{Host.FirstName}}. This isn’t a confirmed booking yet — you’ll hear back within 24 hours.'),
      tripCard({ rows: tripRows() }),
      guestPriceBox({ totalLabel: 'Total', totalValue: '{{Booking.GuestPayTotal}}' }),
      callout('info', 'We’ve checked your card. You’re only charged if {{Host.FirstName}} accepts. If they don’t, any hold is released.'),
      button('View your request', '{{Url.Trip}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: `Need to cancel? Read our ${cancelPolicy('cancellation policy')} first — fees may apply.`,
    sample: { ...BOOKING_SAMPLE },
  },
  {
    name: 'BookingRequest',
    audience: 'host',
    subject: 'You Have A Booking Request 😊',
    preheader: '{{Renter.FirstName}} wants your {{Vehicle.Model}} {{Booking.DateRangeShort}}. Reply within 24 hours.',
    title: { image: 'BookingRequestHost', alt: 'Someone Would Like To Book Your Ride!' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} would like to book your ride. Reply within 24 hours or the request expires.'),
      tripCard({ rows: tripRows({ who: row('Guest', '{{Renter.FirstName}}') }) }),
      hostPriceBox(),
      buttonPair(['Accept', '{{Url.Trip}}'], ['Decline', '{{Url.TripDecline}}']),
      text(`Questions first? ${link('Message {{Renter.FirstName}}', '{{Url.Messages}}', 'data-cta="link"')}`),
    ],
    policy: `If you accept and later cancel, penalties may apply. Read our ${cancelPolicy('cancellation policy')}.`,
    sample: { ...BOOKING_SAMPLE },
  },
];
