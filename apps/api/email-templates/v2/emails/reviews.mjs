import { button, messageCard, reviewCard, row, text, tripCard } from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

const REVIEW_GUEST = {
  ...BOOKING_SAMPLE,
  'Vehicle.ShortName': 'Escape',
};

const REVIEW_HOST = {
  ...REVIEW_GUEST,
  'Vehicle.CoverImage': '',
};

const RECEIVED = {
  ...REVIEW_GUEST,
  'Review.Stars': '★★★★★',
  'Review.Comment': 'Super clean and easy pick-up. Dana was really helpful!',
  'Review.StarsLabel': '5 stars',
  'Review.Rating': '5',
};

export default [
  {
    name: 'WriteAReviewGuest',
    audience: 'guest',
    subject: 'How Was Your Trip With {{Host.FirstName}}? ⭐',
    preheader: 'Leave a review — it takes a minute.',
    title: { image: 'WriteReviewGuest', alt: 'Leave A Review!' },
    body: [
      text('Hi {{Renter.FirstName}}, how was your trip in {{Host.FirstName}}’s {{Vehicle.ShortName}}? Reviews keep Rent Your Ride a trusted community.'),
      tripCard(),
      button('Review {{Host.FirstName}}', '{{Url.TripReview}}'),
    ],
    policy: null,
    sample: REVIEW_GUEST,
  },
  {
    name: 'WriteAReviewForGuestName',
    audience: 'host',
    subject: 'How Was {{Renter.FirstName}} As A Guest? ⭐',
    preheader: 'Leave a review — it takes a minute.',
    title: { image: 'WriteReviewHost', alt: 'Leave A Review!' },
    body: [
      text('Hi {{Host.FirstName}}, how was {{Renter.FirstName}} as a guest? Your review helps other hosts.'),
      tripCard({
        header: {
          name: '{{Renter.FirstName}}',
          sub: 'Trip in your {{Vehicle.Model}}',
          cover: 'Vehicle.CoverImage',
        },
        rows: [row('Dates', '{{Booking.DateRangeShort}}')],
      }),
      button('Review {{Renter.FirstName}}', '{{Url.TripReview}}'),
    ],
    policy: null,
    sample: REVIEW_HOST,
  },
  {
    name: 'GuestNameWroteAReview',
    audience: 'host',
    subject: '{{Renter.FirstName}} Left You A Review ⭐',
    preheader: '{{Review.StarsLabel}} for your {{Vehicle.ShortName}}.',
    title: { image: 'ReviewReceivedHost', alt: 'You Got A Review' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} reviewed their trip in your {{Vehicle.ShortName}}.'),
      reviewCard({ by: '{{Renter.FirstName}}' }),
      button('Reply to the review', '{{Url.TripReview}}'),
    ],
    policy: null,
    sample: RECEIVED,
  },
  {
    name: 'HostWroteYouAReview',
    audience: 'guest',
    subject: '{{Host.FirstName}} Left You A Review ⭐',
    preheader: '{{Review.StarsLabel}} for your trip.',
    title: { image: 'ReviewReceivedGuest', alt: 'You Got A Review' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Host.FirstName}} reviewed your trip.'),
      reviewCard({
        quote: '{{Review.Comment}}',
        by: '{{Host.FirstName}}',
      }),
      button('Review {{Host.FirstName}}', '{{Url.TripReview}}'),
    ],
    policy: null,
    sample: {
      ...RECEIVED,
      'Review.Comment': 'Great guest — returned the car on time and spotless.',
    },
  },
  {
    name: 'NewMessageFromHost',
    audience: 'guest',
    subject: 'New Message From {{Host.FirstName}}',
    preheader: '{{Message.Preview}}',
    title: { image: 'NewMessage', alt: 'You Have A New Message' },
    body: [
      text('Hi {{Renter.FirstName}}, {{Host.FirstName}} sent you a message about your trip.'),
      messageCard(),
      button('Reply', '{{Url.Messages}}'),
    ],
    policy: null,
    sample: {
      ...BOOKING_SAMPLE,
      'Sender.Initial': 'D',
      'Sender.FirstName': 'Dana',
      'Message.Text': 'Hi Amara! The keys are in the lockbox by the side door. I’ll send the code the morning of your trip.',
      'Message.Preview': 'The keys are in the lockbox, code…',
    },
  },
  {
    name: 'NewMessageFromRenter',
    audience: 'host',
    subject: 'New Message From {{Renter.FirstName}}',
    preheader: '{{Message.Preview}}',
    title: { image: 'NewMessage', alt: 'You Have A New Message' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}} sent you a message about your trip.'),
      messageCard(),
      button('Reply', '{{Url.Messages}}'),
    ],
    policy: null,
    sample: {
      ...BOOKING_SAMPLE,
      'Sender.Initial': 'A',
      'Sender.FirstName': 'Amara',
      'Message.Text': 'Hi Dana! We should land around 10. Is the lockbox still by the side door?',
      'Message.Preview': 'Hi Dana! We should land around 10. Is the lockbox…',
    },
  },
];
