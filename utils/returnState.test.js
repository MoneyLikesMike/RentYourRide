import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RENTAL_POLICY } from '../constants/rentalPolicy.generated';
import { durationLabel, hostLateText, lateCardText, lateOptions, returnCardLine, returnState } from './returnState';

const MIN = 60_000;
// Dec 10 2026, 2:30 PM in Winnipeg, whatever offset this machine's time zone data says.
const clockIn = (ms, tz) =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(ms));
const END = Array.from({ length: 12 }, (_, i) => Date.UTC(2026, 11, 10, 17, 30) + i * 30 * MIN).find(
  (ms) => clockIn(ms, 'America/Winnipeg') === '2:30 PM',
);
const START = END - 3 * 86_400_000;
const NEW = RENTAL_POLICY.terms.version;

function trip(extra = {}, status = 'active') {
  return {
    id: 't1',
    status,
    termsVersion: NEW,
    bookingDates: { start: START, end: END, timeZone: 'America/Winnipeg' },
    ...extra,
  };
}

describe('returnState', () => {
  it('is hidden until the first reminder time', () => {
    assert.equal(returnState(trip(), END - 121 * MIN), null);
    assert.equal(returnState(trip(), END - 120 * MIN)?.kind, 'soon');
  });
  it('soon: minutes left, never zero', () => {
    assert.equal(returnState(trip(), END - 28 * MIN)?.minutesLeft, 28);
    assert.equal(returnState(trip(), END - 20_000)?.minutesLeft, 1);
    assert.equal(returnState(trip(), END)?.kind, 'soon');
  });
  it('grace: from the return time until the grace period ends', () => {
    const s = returnState(trip(), END + 18 * MIN);
    assert.equal(s.kind, 'grace');
    assert.equal(s.graceLeft, RENTAL_POLICY.graceMinutes - 18);
    assert.equal(returnState(trip(), END + RENTAL_POLICY.graceMinutes * MIN)?.kind, 'grace');
  });
  it('late: after the grace period, counting from the return time', () => {
    const s = returnState(trip(), END + 34 * MIN);
    assert.equal(s.kind, 'late');
    assert.equal(s.minutesLate, 34);
    assert.equal(lateCardText(s).headline, '34 min late');
    assert.equal(returnState(trip(), END + 100 * MIN).minutesLate, 100);
    assert.equal(lateCardText(returnState(trip(), END + 100 * MIN)).headline, '1 h 40 min late');
  });
  it('uses the booking time zone for the clock', () => {
    assert.equal(returnState(trip(), END - MIN)?.clock, '2:30 PM');
    const eastern = trip({ bookingDates: { start: START, end: END, timeZone: 'America/Toronto' } });
    assert.equal(returnState(eastern, END - MIN)?.clock, clockIn(END, 'America/Toronto'));
  });
  it('hides for trips booked before the new Terms, or without a stamp', () => {
    assert.equal(returnState(trip({ termsVersion: RENTAL_POLICY.terms.previousVersion }), END + 34 * MIN), null);
    assert.equal(returnState(trip({ termsVersion: undefined }), END + 34 * MIN), null);
    assert.equal(returnState(trip({ termsVersion: undefined, lifecycle: { termsVersion: NEW } }), END + 34 * MIN)?.kind, 'late');
  });
  it('hides once the guest has checked out, and for other statuses', () => {
    assert.equal(returnState(trip({ guestCheckedOutAt: END }), END + 34 * MIN), null);
    assert.equal(returnState(trip({}, 'completed'), END + 34 * MIN), null);
    assert.equal(returnState(trip({}, 'confirmed'), END - 10 * MIN), null);
  });
  it('an extension moves the states with the new return time', () => {
    const extended = trip({ bookingDates: { start: START, end: END + 86_400_000, timeZone: 'America/Winnipeg' } }, 'extended');
    assert.equal(returnState(extended, END + 34 * MIN), null);
  });
});

describe('copy comes from the policy', () => {
  it('durationLabel', () => {
    assert.equal(durationLabel(0), '1 min');
    assert.equal(durationLabel(60), '1 h');
    assert.equal(durationLabel(125), '2 h 5 min');
  });
  it('soon line uses graceNote', () => {
    const s = returnState(trip(), END - 28 * MIN);
    assert.match(returnCardLine(s), /^Need more time\? Extend before 2:30 PM — normal price, no late fee\. You have a 30-minute grace period/);
    assert.equal(returnCardLine(returnState(trip(), END + 10 * MIN)), 'Extend now with no late fee, or return the ride.');
  });
  it('late options', () => {
    const s = returnState(trip(), END + 34 * MIN);
    const o = lateOptions('Dana', s);
    assert.equal(o.extend.sub, 'Normal price from 2:30 PM + $20.00 late extension fee + $2.00 processing');
    assert.equal(o.returnNow.sub, 'Dana can add a late return fee: half a day under 2 h late, a full day after that, plus $20.00 and fees');
  });
  it('host late card', () => {
    const t = hostLateText('Amara', 'Escape', returnState(trip(), END + 34 * MIN));
    assert.equal(t.headline, 'Amara is 34 min late');
    assert.equal(t.body, 'The Escape was due back at 2:30 PM. We’ve sent Amara a late notice.');
    assert.match(t.note, /half a day if 30 min – 2 h late, a full day after that, plus the \$20\.00 inconvenience fee/);
    assert.match(t.note, /If Amara extends instead, you get the \$20\.00 late extension fee\.$/);
  });
});

describe('inbox tiles', () => {
  it('the late notice is orange with a warning icon; reminders are mint clocks; Terms is a document', async () => {
    const { notificationTone, notificationTypeIcon } = await import('./inAppNotifications');
    assert.equal(notificationTone('tripOverdue'), 'late');
    assert.equal(notificationTypeIcon('tripOverdue'), 'warning-outline');
    assert.equal(notificationTone('return_soon'), 'mint');
    assert.equal(notificationTypeIcon('return_soon'), 'time-outline');
    assert.equal(notificationTypeIcon('terms_update'), 'document-text-outline');
  });
});
