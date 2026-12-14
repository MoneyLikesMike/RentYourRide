import { button, callout, infoStack, inlineLink, link, row, steps, text, tripCard } from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

/**
 * Return reminders, late notices and the Terms update (EMAILS.md "Return reminders & Terms").
 * Every number is a variable filled from policy/rental-policy.mjs (see notice-email-vars.ts), never typed here.
 */
const NOTICE_SAMPLE = {
  ...BOOKING_SAMPLE,
  'Notice.GraceMinutes': '30',
  'Notice.ReturnTime': '2:30 PM',
  'Notice.GraceEndTime': '3:00 PM',
  'Notice.ReturnSpot': 'Same as pick-up',
  'Notice.LateExtFee': '$20.00',
  'Notice.LateExtProcessing': '$2.00',
  'Notice.Inconvenience': '$20.00',
  'Notice.HalfDayRange': '30 min \u2013 2 h',
  'Notice.FullDayFrom': '2 h',
  'Notice.FullDayFromLong': '2 hours',
  'Url.Directions': 'https://www.google.com/maps/dir/?api=1&destination=123%20Example%20St%2C%20Winnipeg',
};

const terms = (sections) => `See ${inlineLink(`Terms ${sections}`, '{{Url.Terms}}')}`;
const grace = (section) =>
  `There’s a {{Notice.GraceMinutes}}-minute grace period after your return time. ${terms(section)}.`;

const returnCard = () =>
  tripCard({ rows: [row('Return by', '{{Booking.ReturnLabel}}'), row('Return spot', '{{Notice.ReturnSpot}}')] });
const dueCard = (extra = []) =>
  tripCard({ rows: [...extra, row('Was due back', '{{Booking.ReturnLabel}}')] });

export default [
  {
    name: 'YourTripEndsIn2HoursGuest',
    audience: 'guest',
    subject: 'Your Trip Ends In 2 Hours ⏰',
    preheader: 'Return by {{Notice.ReturnTime}}, or extend in the app.',
    title: { image: 'RemindEnds2h', alt: 'Your Trip Ends In 2 Hours' },
    body: [
      text('Hi {{Renter.FirstName}}, your trip in {{Host.FirstName}}’s {{Vehicle.Model}} ends today at {{Notice.ReturnTime}}. Please return it to the same spot you picked it up.'),
      returnCard(),
      callout('info', 'Need more time? Extend in the app before {{Notice.ReturnTime}}. It’s the normal daily price, with no late fee.'),
      button('Extend your trip', '{{Url.TripExtend}}', { secondary: ['Get directions', '{{Url.Directions}}', 'Url.Directions'] }),
    ],
    policy: grace('§8.5'),
    sample: { ...NOTICE_SAMPLE },
  },
  {
    name: 'YourTripEndsIn30MinutesGuest',
    audience: 'guest',
    subject: 'Your Trip Ends In 30 Minutes ⏰',
    preheader: 'Extend before {{Notice.ReturnTime}} to avoid late fees.',
    title: { image: 'RemindEnds30m', alt: 'Your Trip Ends In 30 Minutes' },
    body: [
      text('Hi {{Renter.FirstName}}, your trip in {{Host.FirstName}}’s {{Vehicle.Model}} ends at {{Notice.ReturnTime}} — in 30 minutes.'),
      returnCard(),
      callout('info', 'Need more time? Extend before {{Notice.ReturnTime}} to avoid late fees. After {{Notice.GraceEndTime}}, extending adds a {{Notice.LateExtFee}} late extension fee.'),
      button('Extend your trip', '{{Url.TripExtend}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: grace('§8.5'),
    sample: { ...NOTICE_SAMPLE },
  },
  {
    name: 'YourReturnTimeHasPassedGuest',
    audience: 'guest',
    subject: 'Your Return Time Has Passed ⚠️',
    preheader: 'Return the {{Vehicle.Model}} now, or extend your trip.',
    title: { image: 'LateGuest', alt: 'Your Return Time Has Passed' },
    body: [
      text('Hi {{Renter.FirstName}}, your trip ended at {{Notice.ReturnTime}} and the {{Notice.GraceMinutes}}-minute grace period is over. Please return the ride now, or extend your trip.'),
      callout('warn', 'You’re now late. Late fees may apply.'),
      infoStack([
        ['Extend now', 'Normal price from {{Notice.ReturnTime}} + {{Notice.LateExtFee}} late extension fee + {{Notice.LateExtProcessing}} processing'],
        ['Return late', '{{Host.FirstName}} can add a late return fee: half a day ({{Notice.HalfDayRange}} late) or a full day ({{Notice.FullDayFrom}} or more), plus a {{Notice.Inconvenience}} inconvenience fee and fees'],
      ]),
      text('You’re never charged a late return fee and a late extension fee for the same hours.'),
      button('Extend your trip', '{{Url.TripExtend}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: `${terms('§8.7')} and ${inlineLink('§8.8', '{{Url.Terms}}')} for late returns and late extensions.`,
    sample: { ...NOTICE_SAMPLE },
  },
  {
    name: 'YourGuestHasntReturnedYourRideHost',
    audience: 'host',
    subject: 'Your Guest Hasn’t Returned Your Ride ⚠️',
    preheader: '{{Renter.FirstName}} was due back at {{Notice.ReturnTime}}. We’ve let them know.',
    title: { image: 'LateHost', alt: 'Your Guest Hasn’t Returned Your Ride' },
    body: [
      text('Hi {{Host.FirstName}}, {{Renter.FirstName}}’s trip in your {{Vehicle.Model}} ended at {{Notice.ReturnTime}} and the {{Notice.GraceMinutes}}-minute grace period is over. We’ve sent {{Renter.FirstName}} a late notice.'),
      tripCard({ rows: [row('Guest', '{{Renter.FirstName}}'), row('Was due back', '{{Booking.ReturnLabel}}')] }),
      callout('info', 'When you close the trip, a late return fee is filled in for you — half a day if {{Notice.HalfDayRange}} late, a full day after that, plus the {{Notice.Inconvenience}} inconvenience fee. It’s only charged if you send it. If {{Renter.FirstName}} extends instead, you get the {{Notice.LateExtFee}} late extension fee.'),
      button('Message {{Renter.FirstName}}', '{{Url.Messages}}', { secondary: ['View the trip', '{{Url.Trip}}'] }),
      text(`Can’t reach your guest? ${link('Contact support', '{{Url.Contact}}', 'data-cta="link"')}.`),
    ],
    policy: `${terms('§8.10')} for after-trip charges.`,
    sample: { ...NOTICE_SAMPLE },
  },
  {
    name: 'YoureOverTwoHoursLateGuest',
    audience: 'guest',
    subject: 'You’re Over 2 Hours Late ⚠️',
    preheader: 'A full day now applies. Return the ride or extend.',
    title: { image: 'LateFollowUp', alt: 'You’re Over 2 Hours Late' },
    body: [
      text('Hi {{Renter.FirstName}}, your trip in {{Host.FirstName}}’s {{Vehicle.Model}} ended at {{Notice.ReturnTime}}. You’re now over {{Notice.FullDayFromLong}} late.'),
      callout('warn', 'A full day now applies: {{Host.FirstName}} can charge {{Booking.PricePerDay}} plus fees. Return the ride now, or extend your trip so the extra time is booked.'),
      dueCard(),
      button('Extend your trip', '{{Url.TripExtend}}', { secondary: ['Message {{Host.FirstName}}', '{{Url.Messages}}'] }),
    ],
    policy: `${terms('§8.7')} for late return fees.`,
    sample: { ...NOTICE_SAMPLE },
  },
  {
    name: 'TermsUpdateNotice',
    audience: 'any',
    subject: 'We’ve Updated Our Terms Of Service',
    preheader: 'What’s new, and when it starts.',
    title: { image: 'TermsUpdate', alt: 'We’ve Updated Our Terms' },
    body: [
      text('Hi {{User.FirstName}}, we’ve updated our Terms of Service. Here’s what’s new:'),
      steps(['{{Terms.Change1}}', '{{Terms.Change2}}', '{{Terms.Change3}}', '{{Terms.Change4}}', '{{Terms.Change5}}']),
      callout('info', 'These changes apply to bookings made on or after {{Terms.EffectiveLabel}}. Earlier bookings keep the terms they were booked under.'),
      button('Read the Terms', '{{Terms.Url}}'),
    ],
    policy: null,
    sample: {
      ...NOTICE_SAMPLE,
      'User.FirstName': 'Amara',
      'Terms.Change1': 'Return reminders and a late notice',
      'Terms.Change2': 'A late extension fee when a trip is extended after the return time (always shown before confirming)',
      'Terms.Change3': 'Booking the same ride again while you still have it now extends your trip',
      'Terms.Change4': 'Hosts can add a late return fee after a trip',
      'Terms.Change5': 'Apple Pay and Google Pay are supported',
      'Terms.EffectiveLabel': 'December 28, 2026',
      'Terms.Url': 'https://fedev.rentyourride.ca/terms-conditions',
    },
  },
];
