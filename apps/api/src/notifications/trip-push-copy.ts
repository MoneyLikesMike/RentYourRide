import { formatZonedClock, formatZonedWeekdayDate } from '../bookings/booking-time';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import { shortVehicleName } from './inbox-copy';

const DEFAULT_TZ = 'America/Winnipeg';

function parts(ms: number, tz: string) {
  return {
    date: formatZonedWeekdayDate(ms, tz),
    time: formatZonedClock(ms, tz),
  };
}

/** "Sat, Dec 5, 10:30 PM" */
export function pushWhen(ms: number, tz = DEFAULT_TZ): string {
  const { date, time } = parts(ms, tz);
  return `${date}, ${time}`;
}

/** "10:30 PM" */
export function pushClock(ms: number, tz = DEFAULT_TZ): string {
  return parts(ms, tz).time;
}

export function moneyLabel(cents: number): string {
  return `$${(Number(cents) / 100).toFixed(2)}`;
}

export function afterTripChargesBody(hostFirst: string, guestCents: number): string {
  return `${hostFirst || 'Your host'} added ${moneyLabel(guestCents)} in after-trip charges`;
}

export function extensionApprovedBody(hostFirst: string, returnWhen: string): string {
  return `${hostFirst || 'Your host'} approved: your trip now ends ${returnWhen}`;
}

export function extensionDeclinedBody(hostFirst: string, returnWhen: string): string {
  return `${hostFirst || 'Your host'} can't extend this time. Return by ${returnWhen}`;
}

export function hostCancelledBody(hostFirst: string, ride: string): string {
  return `${hostFirst || 'Your host'} had to cancel your ${ride || 'ride'} trip. You'll get a full refund`;
}

export function returnSoonBody(endMs: number, tz = DEFAULT_TZ): string {
  return `Your trip ends at ${pushClock(endMs, tz)}. Start your return when you're there`;
}

export function inspectionReadyBody(guestFirst: string, ride: string): string {
  return `${guestFirst || 'Your guest'} returned your ${ride || 'ride'}. Anything to charge?`;
}

export function payoutSetupBody(guestFirst: string, hostCents: number): string {
  return `Finish payout setup to receive ${moneyLabel(hostCents)} from ${guestFirst || 'your guest'}'s trip`;
}

export const NO_SHOW_DISPUTE_LINE = "Were you there? Message us within 24 hours and we'll look into it.";

export function guestNoShowBody(amountCents: number): string {
  return `You didn't show up for this trip. You were charged ${moneyLabel(amountCents)}, the same as a late cancellation. ${NO_SHOW_DISPUTE_LINE}`;
}

export type ReturnNoticeKind = 'reminder2h' | 'reminder30m' | 'lateGuest' | 'lateHost' | 'followUpGuest';

/** The return-time notices. Wording comes from policy/rental-policy.mjs so the app, web and API agree. */
export function returnNoticeBody(kind: ReturnNoticeKind): string {
  switch (kind) {
    case 'reminder2h':
      return POLICY_COPY.reminder2h;
    case 'reminder30m':
      return POLICY_COPY.reminder30m;
    case 'lateGuest':
      return POLICY_COPY.lateNoticeGuest;
    case 'lateHost':
      return POLICY_COPY.lateNoticeHost;
    case 'followUpGuest':
      return POLICY_COPY.lateFollowUpGuest;
  }
}

function minutesWords(minutes: number): string {
  if (minutes % 60 === 0) {
    const h = minutes / 60;
    return `${h} hour${h === 1 ? '' : 's'}`;
  }
  return `${minutes} minutes`;
}

/**
 * Inbox rows for the return notices (design/redesign/09-return-states): a short title and one line.
 * Push and SMS keep the longer policy wording. Reminder lengths come from RENTAL_POLICY.reminders.
 */
export function returnInboxCopy(
  kind: ReturnNoticeKind,
  ctx: { returnTime: string; ride: string; guestFirst?: string },
): { title: string; body: string } {
  const offsets = [...RENTAL_POLICY.reminders.beforeReturnMinutes].sort((a, b) => b - a);
  const ride = shortVehicleName(ctx.ride);
  switch (kind) {
    case 'reminder2h':
      return { title: `Your trip ends in ${minutesWords(offsets[0])}`, body: `Return by ${ctx.returnTime}, or extend your trip.` };
    case 'reminder30m':
      return {
        title: `Your trip ends in ${minutesWords(offsets[offsets.length - 1])}`,
        body: `Extend before ${ctx.returnTime} to avoid late fees.`,
      };
    case 'lateGuest':
      return { title: 'Your return time has passed', body: `Return the ${ride} now or extend your trip. Late fees may apply.` };
    case 'lateHost':
      return {
        title: `${ctx.guestFirst || 'Your guest'} hasn’t returned your ${ride}`,
        body: 'The grace period has ended. You can add a late return fee when you close the trip.',
      };
    case 'followUpGuest':
      return { title: `You’re over ${minutesWords(RENTAL_POLICY.reminders.lateFollowUpAfterMinutes)} late`, body: POLICY_COPY.lateFollowUpGuest };
  }
}
