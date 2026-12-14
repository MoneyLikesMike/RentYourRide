import { button, customCard, small, text, tripCard, row } from '../layout.mjs';
import { BOOKING_SAMPLE } from '../samples.mjs';

/**
 * Return reminders, late notices and the Terms update. Copy is unchanged from the earlier branded versions
 * (it comes from policy/rental-policy.mjs through POLICY_COPY, see notice-email-vars.ts). There is no title art for
 * these yet, so each has the banner slot (Banner.Url) with a text headline until the banners ship.
 */
const NOTICE_SAMPLE = {
  ...BOOKING_SAMPLE,
  'Notice.Url': BOOKING_SAMPLE['Url.Trip'],
  'Notice.Detail': 'Returns and extensions within the grace period don’t incur late fees.',
  'Terms.Url': 'https://fedev.rentyourride.ca/terms-conditions',
};

const guestNotice = ({ name, subject, preheader, headline, message, cta }) => ({
  name,
  audience: 'guest',
  subject,
  preheader,
  title: { headline, alt: headline },
  body: [
    text('Hi {{Renter.FirstName}},'),
    text('{{Notice.Message}}'),
    tripCard({ header: { sub: '' }, rows: [row('Return time', '{{Booking.EndDate}}')] }),
    small('{{Notice.Detail}}'),
    button(cta, '{{Notice.Url}}'),
  ],
  policy: null,
  sample: { ...NOTICE_SAMPLE, 'Notice.Message': message },
});

export default [
  guestNotice({
    name: 'YourTripEndsIn2HoursGuest',
    subject: 'Your Trip Ends in 2 Hours ⏰',
    preheader: 'Return {{Vehicle.Model}} by {{Booking.EndDate}}.',
    headline: 'Your trip ends in 2 hours',
    message: 'Your trip with the 2017 Ford Escape ends in 2 hours. Return it by the time shown below.',
    cta: 'Extend your trip',
  }),
  guestNotice({
    name: 'YourTripEndsIn30MinutesGuest',
    subject: 'Your Trip Ends in 30 Minutes ⏰',
    preheader: 'Return {{Vehicle.Model}} by {{Booking.EndDate}}.',
    headline: 'Your trip ends in 30 minutes',
    message: 'Your trip with the 2017 Ford Escape ends in 30 minutes. Return it by the time shown below.',
    cta: 'Extend your trip',
  }),
  guestNotice({
    name: 'YourReturnTimeHasPassedGuest',
    subject: 'Your Return Time Has Passed ⚠️',
    preheader: 'Your return time for {{Vehicle.Model}} has passed.',
    headline: 'Your return time has passed',
    message: 'Your return time for the 2017 Ford Escape has passed. Please return it now or extend your trip.',
    cta: 'Extend your trip',
  }),
  guestNotice({
    name: 'YoureOverTwoHoursLateGuest',
    subject: 'You\u2019re Over 2 Hours Late ⚠️',
    preheader: 'Please return {{Vehicle.Model}} now.',
    headline: 'You’re over 2 hours late',
    message: 'You’re more than 2 hours past your return time for the 2017 Ford Escape. Please return it now.',
    cta: 'Open your trip',
  }),
  {
    name: 'YourGuestHasntReturnedYourRideHost',
    audience: 'host',
    subject: 'Your Guest Hasn\u2019t Returned Your Ride ⚠️',
    preheader: '{{Renter.FirstName}} hasn’t returned your {{Vehicle.Model}} yet.',
    title: { headline: 'Your guest hasn’t returned your ride', alt: 'Your Guest Hasn’t Returned Your Ride' },
    body: [
      text('Hi {{Host.FirstName}},'),
      text('{{Notice.Message}}'),
      tripCard({
        header: { sub: '' },
        rows: [row('Guest', '{{Renter.FirstName}}'), row('Return time', '{{Booking.EndDate}}')],
      }),
      small('{{Notice.Detail}}'),
      text('Can’t reach your guest? Contact us at <a href="mailto:support@rentyourride.ca" style="color:#2B7A78;font-weight:800;text-decoration:none;">support@rentyourride.ca</a>.'),
      button('Open the trip', '{{Notice.Url}}'),
    ],
    policy: null,
    sample: {
      ...NOTICE_SAMPLE,
      'Notice.Message': 'Your guest hasn’t returned your 2017 Ford Escape yet.',
    },
  },
  {
    name: 'TermsUpdateNotice',
    audience: 'any',
    subject: 'We\u2019ve Updated Our Terms of Service',
    preheader: 'What’s new, and when it takes effect.',
    title: { headline: 'Terms of Service update', alt: 'We’ve Updated Our Terms' },
    body: [
      text('Hi {{User.FirstName}},'),
      text('{{Terms.Intro}}'),
      customCard(
        `<div style="font-family:Nunito,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:13px;font-weight:800;color:#2B7A78;letter-spacing:0.06em;text-transform:uppercase;padding:0 0 6px 0;">What’s new</div>${[1, 2, 3, 4, 5]
          .map(
            (n) =>
              `<div style="font-family:Nunito,'Helvetica Neue',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#3E5F66;padding:5px 0 5px 0;text-align:left;">•&nbsp; {{Terms.Change${n}}}</div>`,
          )
          .join('')}`,
      ),
      small('Last updated {{Terms.LastUpdated}}'),
      text('{{Terms.Effective}}'),
      button('Read the terms', '{{Terms.Url}}'),
    ],
    policy: null,
    sample: {
      ...NOTICE_SAMPLE,
      'User.FirstName': 'Amara',
      'Terms.Intro': 'We’ve updated our Terms of Service.',
      'Terms.Change1': 'Late returns: a late fee applies after the grace period.',
      'Terms.Change2': 'Cancellations: refunds depend on how far ahead you cancel.',
      'Terms.Change3': 'Extensions: ask in the app before your return time.',
      'Terms.Change4': 'Payments: debit cards are held like credit cards.',
      'Terms.Change5': 'Security deposits: none are taken.',
      'Terms.Effective': 'These changes take effect on December 1, 2026.',
      'Terms.LastUpdated': 'December 1, 2026',
    },
  },
];
