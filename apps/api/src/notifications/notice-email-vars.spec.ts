import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { describe, it } from 'node:test';
import type { BookingEntity } from '../entities/booking.entity';
import type { UserEntity } from '../entities/user.entity';
import { DEFAULT_PUBLIC_WEB_ORIGIN, publicWebOrigin } from '../common/public-web-origin';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import { formatTimeLabel, formatZonedClock, parseTimeLabel } from '../bookings/booking-time';
import { BookingNotificationContext } from './booking-context';
import { assertSendCovers } from './email-v2-test-utils';
import {
  policyNoticeVars,
  returnEmailTemplate,
  returnNoticeEmailVars,
  sendBrandedEmail,
  termsEffectiveLabel,
  termsUpdateEmailVars,
} from './notice-email-vars';
import { TemplateName } from './template-names';
import type { PinpointSubstitutions } from './template-variables.builder';
import type { ReturnNoticeKind } from './trip-push-copy';

const DAY = 24 * 60 * 60 * 1000;
const END = Date.UTC(2026, 11, 10, 20, 30);
const ORIGIN = 'https://fedev.rentyourride.ca';

const host = { firstName: 'Dana', phone: '' } as UserEntity;
const guest = { firstName: 'Amara', lastName: 'S', avatarUrl: '' } as UserEntity;
const booking = {
  id: '4821abcd-0000-0000-0000-000000000000',
  bookingDates: { start: END - DAY, end: END, timeZone: 'America/Winnipeg' },
  pricing: { tripDays: 1, pricePerDay: 58, baseTripSubtotal: 58, discountedTripSubtotal: 58, subtotal: 58, tripFee: 5.8, grandTotal: 63.8 },
  listingSnapshot: { title: '2017 Ford Escape' },
  pickupAddress: '123 Example St, Winnipeg',
  dropoffAddress: null,
  introMessage: '',
} as unknown as BookingEntity;
const ctx = new BookingNotificationContext(booking, guest, host, 'America/Winnipeg');

const sendVars = (audience: 'guest' | 'host') =>
  returnNoticeEmailVars({
    audience,
    bookingVars: ctx.v2Vars(audience, { webOrigin: ORIGIN, showAddress: true }),
    parts: ctx.returnNoticeParts(RENTAL_POLICY.graceMinutes),
  });

describe('return notice emails', () => {
  const cases: Array<[ReturnNoticeKind, 'guest' | 'host', TemplateName]> = [
    ['reminder2h', 'guest', TemplateName.YourTripEndsIn2HoursGuest],
    ['reminder30m', 'guest', TemplateName.YourTripEndsIn30MinutesGuest],
    ['lateGuest', 'guest', TemplateName.YourReturnTimeHasPassedGuest],
    ['lateHost', 'guest', TemplateName.YourReturnTimeHasPassedGuest],
    ['followUpGuest', 'guest', TemplateName.YoureOverTwoHoursLateGuest],
    ['lateHost', 'host', TemplateName.YourGuestHasntReturnedYourRideHost],
  ];

  for (const [kind, audience, template] of cases) {
    it(`${template} (${kind} -> ${audience}) is sent every variable it renders`, async () => {
      assert.equal(returnEmailTemplate(kind, audience), template);
      await assertSendCovers(template, sendVars(audience));
    });
  }

  it('quotes the policy numbers, never numbers typed into the template', () => {
    const v = policyNoticeVars();
    assert.deepEqual(v['Notice.GraceMinutes'], [String(RENTAL_POLICY.graceMinutes)]);
    assert.deepEqual(v['Notice.LateExtFee'], [POLICY_COPY.lateExtensionFeeLabel]);
    assert.deepEqual(v['Notice.Inconvenience'], [POLICY_COPY.inconvenienceLabel]);
    assert.deepEqual(v['Notice.LateExtProcessing'], ['$2.00']); // 10% of $20.00, never below the $1.00 minimum
    assert.deepEqual(v['Notice.HalfDayRange'], ['30 min \u2013 2 h']);
    assert.deepEqual(v['Notice.FullDayFrom'], ['2 h']);
    assert.deepEqual(v['Notice.FullDayFromLong'], ['2 hours']);
  });

  it('knows the return time, when the grace period ends, and where to return the ride', () => {
    const v = sendVars('guest');
    // Computed with the app's own time helpers (the zone's UTC offset comes from the bundled tz data).
    const clock = formatZonedClock(END, 'America/Winnipeg');
    assert.deepEqual(v['Notice.ReturnTime'], [clock]);
    assert.deepEqual(v['Notice.GraceEndTime'], [formatTimeLabel(parseTimeLabel(clock)! + RENTAL_POLICY.graceMinutes)]);
    assert.deepEqual(v['Notice.ReturnSpot'], ['Same as pick-up']);
    assert.deepEqual(v['Booking.PricePerDay'], ['$58.00']);
    assert.match(v['Url.Directions'][0], /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=123%20Example/);
  });

  it('shows another return spot, and hides directions when the booking has no address', () => {
    const other = new BookingNotificationContext(
      { ...booking, pickupAddress: '', dropoffAddress: '9 Elsewhere Ave' } as unknown as BookingEntity,
      guest,
      host,
      'America/Winnipeg',
    );
    assert.equal(other.returnNoticeParts(30).returnSpot, '9 Elsewhere Ave');
    const none = new BookingNotificationContext(
      { ...booking, pickupAddress: '', dropoffAddress: null } as unknown as BookingEntity,
      guest,
      host,
    );
    assert.equal(none.returnNoticeParts(30).directionsUrl, '');
    assert.equal(none.returnNoticeParts(30).returnSpot, 'Same as pick-up');
  });

  it('uses the booked clock time when the booking stores one', () => {
    const legacy = new BookingNotificationContext(
      { ...booking, bookingDates: { start: 0, end: 0, endTime: '11:45 PM' } } as unknown as BookingEntity,
      guest,
      host,
    );
    const p = legacy.returnNoticeParts(30);
    assert.equal(p.returnTime, '11:45 PM');
    assert.equal(p.graceEndTime, '12:15 AM');
  });

  it('links come from the website origin', () => {
    const v = sendVars('guest');
    for (const key of ['Url.Trip', 'Url.TripExtend', 'Url.Messages']) assert.ok(v[key][0].startsWith(`${ORIGIN}/`), key);
    assert.equal(v['Url.TripExtend'][0], `${ORIGIN}/profile/trips/${booking.id}/extend`);
  });

  it('falls back to a friendly name when a first name is missing', () => {
    const blank = { ...ctx.v2Vars('guest', { webOrigin: ORIGIN }), 'Renter.FirstName': [' '], 'Host.FirstName': [''] };
    const parts = ctx.returnNoticeParts(30);
    const g = returnNoticeEmailVars({ audience: 'guest', bookingVars: blank, parts });
    assert.deepEqual(g['Renter.FirstName'], ['there']);
    const h = returnNoticeEmailVars({ audience: 'host', bookingVars: blank, parts });
    assert.deepEqual(h['Renter.FirstName'], ['Your guest']);
    assert.deepEqual(h['Host.FirstName'], ['there']);
  });
});

describe('sendBrandedEmail', () => {
  const vars: PinpointSubstitutions = { a: ['b'] };
  it('returns true when the template send is delivered', async () => {
    const calls: unknown[][] = [];
    const ok = await sendBrandedEmail(
      { sendTemplateEmail: async (...args) => (calls.push(args), true) },
      'a@b.c',
      TemplateName.YourTripEndsIn2HoursGuest,
      vars,
    );
    assert.equal(ok, true);
    assert.deepEqual(calls, [['a@b.c', 'YourTripEndsIn2HoursGuest', vars]]);
  });

  it('returns false when it is not delivered or throws, so the caller falls back', async () => {
    const notSent = await sendBrandedEmail({ sendTemplateEmail: async () => false }, 'a@b.c', TemplateName.TermsUpdateNotice, vars);
    assert.equal(notSent, false);
    const threw = await sendBrandedEmail(
      {
        sendTemplateEmail: async () => {
          throw new Error('TemplateNotFound');
        },
      },
      'a@b.c',
      TemplateName.TermsUpdateNotice,
      vars,
    );
    assert.equal(threw, false);
  });
});

describe('termsUpdateEmailVars', () => {
  it('is sent every variable the template renders', async () => {
    await assertSendCovers(TemplateName.TermsUpdateNotice, termsUpdateEmailVars({ firstName: 'Alex' }));
  });

  it('takes the bullets and the date from the shared policy', () => {
    const v = termsUpdateEmailVars({ firstName: ' Alex ', webOrigin: `${ORIGIN}/` });
    assert.deepEqual(v['User.FirstName'], ['Alex']);
    assert.deepEqual(v['Terms.EffectiveLabel'], [termsEffectiveLabel(process.env)]);
    assert.deepEqual(v['Terms.Url'], [`${ORIGIN}/terms-conditions`]);
    assert.equal(POLICY_COPY.termsUpdateItems.length, 5);
    POLICY_COPY.termsUpdateItems.forEach((item, i) => {
      assert.equal(v[`Terms.Change${i + 1}`][0], item);
      assert.match(item, /^[A-Z].*\.$/, 'a sentence with a capital and a full stop');
    });
    assert.equal(v['Terms.Change6'], undefined);
  });

  it('names the day from RENTAL_POLICY_EFFECTIVE_AT, falling back to the policy file', () => {
    const at = (value: string) => termsUpdateEmailVars({ env: { RENTAL_POLICY_EFFECTIVE_AT: value } })['Terms.EffectiveLabel'][0];
    assert.equal(at('2027-01-05'), 'January 5, 2027');
    assert.equal(at('2027-03-09T12:00:00Z'), 'March 9, 2027');
    assert.equal(termsEffectiveLabel({}), RENTAL_POLICY.terms.effectiveLabel);
    assert.equal(termsEffectiveLabel({ RENTAL_POLICY_EFFECTIVE_AT: 'not a date' }), RENTAL_POLICY.terms.effectiveLabel);
  });

  it('works with no options', () => {
    const v = termsUpdateEmailVars();
    assert.deepEqual(v['User.FirstName'], ['there']);
    assert.deepEqual(v['Terms.Url'], [`${DEFAULT_PUBLIC_WEB_ORIGIN}/terms-conditions`]);
  });
});

describe('terms-update-notice.cjs buildNotice', () => {
  const { buildNotice } = createRequire(__filename)('../../scripts/terms-update-notice.cjs') as {
    buildNotice: (copy: typeof POLICY_COPY, webOrigin: string) => Record<string, string>;
  };

  it('uses the shared summary: in-app body, email text and a website link', () => {
    const n = buildNotice(POLICY_COPY, `${ORIGIN}/`);
    assert.equal(n.body, `See what's new. Applies to bookings from ${POLICY_COPY.termsEffectiveLabel}.`);
    assert.equal(n.emailText, `${POLICY_COPY.termsUpdateSummary}\n\nRead the full Terms: ${ORIGIN}/terms-conditions\n\nRent Your Ride`);
    assert.equal(n.termsUrl, `${ORIGIN}/terms-conditions`);
    assert.equal(n.title, "We've updated our Terms");
  });
});

describe('website origin for email links', () => {
  it('PUBLIC_WEB_ORIGIN wins, then WEB_BASE_URL, then WEB_PUBLIC_ORIGIN, then the production site', () => {
    const all = { PUBLIC_WEB_ORIGIN: 'https://a.test/', WEB_BASE_URL: 'https://b.test', WEB_PUBLIC_ORIGIN: 'https://c.test' };
    assert.equal(publicWebOrigin(all), 'https://a.test');
    assert.equal(publicWebOrigin({ WEB_BASE_URL: 'https://b.test/', WEB_PUBLIC_ORIGIN: 'https://c.test' }), 'https://b.test');
    assert.equal(publicWebOrigin({ WEB_PUBLIC_ORIGIN: 'https://c.test' }), 'https://c.test');
    assert.equal(publicWebOrigin({}), DEFAULT_PUBLIC_WEB_ORIGIN);
  });

  it('never reads PUBLIC_BASE_URL (that is the API origin)', () => {
    assert.equal(publicWebOrigin({ PUBLIC_BASE_URL: 'https://backend.rentyourride.ca' }), DEFAULT_PUBLIC_WEB_ORIGIN);
  });
});
