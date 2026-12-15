import { DEFAULT_PUBLIC_WEB_ORIGIN } from '../common/public-web-origin';
import { formatZonedDateLong } from '../bookings/booking-time';
import { effectiveAtMs } from '../policy/late-policy';
import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import { TemplateName } from './template-names';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';
import type { ReturnNoticeKind } from './trip-push-copy';

/**
 * Variables for the return-reminder, late-notice and Terms-update emails (design/redesign/08-emails/EMAILS.md,
 * "Return reminders & Terms").
 *
 * The templates are static HTML, so every number and policy sentence is passed in as a variable. They come from
 * policy/rental-policy.mjs (via RENTAL_POLICY / POLICY_COPY), so the app, the website and the emails cannot drift apart.
 */

export type ReturnEmailAudience = 'guest' | 'host';

/** Every link the templates build comes from the website origin the caller passes in (`publicWebOrigin()`). */
function originOf(webOrigin: string | undefined | null): string {
  return (String(webOrigin ?? '').trim() || DEFAULT_PUBLIC_WEB_ORIGIN).replace(/\/$/, '');
}

/** The template for a return notice. The guest's "late" email is the same for `lateGuest` and `lateHost`. */
export function returnEmailTemplate(kind: ReturnNoticeKind, audience: ReturnEmailAudience): TemplateName {
  if (audience === 'host') return TemplateName.YourGuestHasntReturnedYourRideHost;
  switch (kind) {
    case 'reminder2h':
      return TemplateName.YourTripEndsIn2HoursGuest;
    case 'reminder30m':
      return TemplateName.YourTripEndsIn30MinutesGuest;
    case 'lateGuest':
    case 'lateHost':
      return TemplateName.YourReturnTimeHasPassedGuest;
    case 'followUpGuest':
      return TemplateName.YoureOverTwoHoursLateGuest;
  }
}

function first(vars: PinpointSubstitutions, key: string): string {
  return vars[key]?.[0] ?? '';
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** 120 → "2 h", 30 → "30 min", 90 → "1 h 30 min". */
function shortDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}

/** 120 → "2 hours", 30 → "30 minutes", 90 → "1 hour 30 minutes". */
function longDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} hour${h === 1 ? '' : 's'}` : '', m ? `${m} minute${m === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ');
}

/** The policy numbers the late-notice emails quote. Never typed into a template. */
export function policyNoticeVars(): PinpointSubstitutions {
  const { graceMinutes, lateReturn, lateExtension } = RENTAL_POLICY;
  const processingCents = Math.max(
    lateExtension.processingMinCents,
    Math.round(lateExtension.feeCents * lateExtension.processingRate),
  );
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Notice.GraceMinutes', String(graceMinutes))
    .setVariable('Notice.LateExtFee', money(lateExtension.feeCents))
    .setVariable('Notice.LateExtProcessing', money(processingCents))
    .setVariable('Notice.Inconvenience', money(lateReturn.inconvenienceCents))
    .setVariable(
      'Notice.HalfDayRange',
      `${shortDuration(lateReturn.halfDayFromMinutes)} \u2013 ${shortDuration(lateReturn.fullDayFromMinutes)}`,
    )
    .setVariable('Notice.FullDayFrom', shortDuration(lateReturn.fullDayFromMinutes))
    .setVariable('Notice.FullDayFromLong', longDuration(lateReturn.fullDayFromMinutes))
    .build();
}

export type ReturnNoticeEmailInput = {
  audience: ReturnEmailAudience;
  /**
   * `BookingNotificationContext.v2Vars(audience, …)`: names, vehicle, Booking.TripCode / ReturnLabel / PricePerDay,
   * and the Url.* trip links.
   */
  bookingVars: PinpointSubstitutions;
  /** `BookingNotificationContext.returnNoticeParts(graceMinutes)`. */
  parts: { returnTime: string; graceEndTime: string; returnSpot: string; directionsUrl: string };
};

/**
 * Variables for YourTripEndsIn2HoursGuest, YourTripEndsIn30MinutesGuest, YourReturnTimeHasPassedGuest,
 * YoureOverTwoHoursLateGuest and YourGuestHasntReturnedYourRideHost.
 */
export function returnNoticeEmailVars(input: ReturnNoticeEmailInput): PinpointSubstitutions {
  const { audience, bookingVars, parts } = input;
  const guestFirst = first(bookingVars, 'Renter.FirstName').trim();
  const hostFirst = first(bookingVars, 'Host.FirstName').trim();
  return new TemplateVariablesBuilder()
    .init()
    .mergeWith(bookingVars)
    .setVariable('Renter.FirstName', guestFirst || (audience === 'guest' ? 'there' : 'Your guest'))
    .setVariable('Host.FirstName', hostFirst || (audience === 'guest' ? 'your host' : 'there'))
    .mergeWith(policyNoticeVars())
    .setVariable('Notice.ReturnTime', parts.returnTime)
    .setVariable('Notice.GraceEndTime', parts.graceEndTime)
    .setVariable('Notice.ReturnSpot', parts.returnSpot)
    // '' hides the "Get directions" link (no address on the booking).
    .setVariable('Url.Directions', parts.directionsUrl)
    .build();
}

const EFFECTIVE_TZ = 'America/Winnipeg';

/**
 * The date the new Terms apply from. It follows RENTAL_POLICY_EFFECTIVE_AT, the same value the API uses to decide
 * which bookings fall under the new rules (set at the prod release with scripts/set-effective-date.mjs), so the
 * email can never name a different day. When that is unset it falls back to the date in policy/rental-policy.mjs.
 */
export function termsEffectiveLabel(env: Record<string, string | undefined> = process.env): string {
  const at = effectiveAtMs(env.RENTAL_POLICY_EFFECTIVE_AT);
  return at == null ? RENTAL_POLICY.terms.effectiveLabel : formatZonedDateLong(at, EFFECTIVE_TZ);
}

export type TermsUpdateEmailOptions = {
  firstName?: string | null;
  /** Public website origin, no trailing slash (scripts pass `publicWebOrigin(process.env)`). Defaults to the production website. */
  webOrigin?: string;
  /** Environment holding RENTAL_POLICY_EFFECTIVE_AT. Defaults to process.env; tests pass their own. */
  env?: Record<string, string | undefined>;
};

/**
 * Variables for the TermsUpdateNotice template. Call it once per user from scripts/terms-update-notice.cjs:
 *
 *   const { publicWebOrigin } = require('../dist/common/public-web-origin');
 *   const { termsUpdateEmailVars } = require('../dist/notifications/notice-email-vars');
 *   const { TemplateName } = require('../dist/notifications/template-names');
 *   await pinpoint.sendTemplateEmail(user.email, TemplateName.TermsUpdateNotice,
 *     termsUpdateEmailVars({ firstName: user.firstName, webOrigin: publicWebOrigin(process.env) }));
 *
 * The bullets are POLICY_COPY.termsUpdateItems and the date is the Terms effective date, the same source as the
 * in-app notice, so the two cannot drift.
 */
export function termsUpdateEmailVars(opts: TermsUpdateEmailOptions = {}): PinpointSubstitutions {
  const origin = originOf(opts.webOrigin);
  const builder = new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', (opts.firstName ?? '').trim() || 'there');
  POLICY_COPY.termsUpdateItems.forEach((item, i) => builder.setVariable(`Terms.Change${i + 1}`, item));
  return builder
    .setVariable('Terms.EffectiveLabel', termsEffectiveLabel(opts.env))
    .setVariable('Terms.Url', `${origin}/terms-conditions`)
    .build();
}

type TemplateSender = {
  sendTemplateEmail(to: string, template: string, vars: PinpointSubstitutions): Promise<boolean>;
};

/** Send a branded email. Never throws; returns false when it was not delivered, so the caller can fall back. */
export async function sendBrandedEmail(
  pinpoint: TemplateSender,
  to: string,
  template: TemplateName,
  vars: PinpointSubstitutions,
): Promise<boolean> {
  try {
    return (await pinpoint.sendTemplateEmail(to, template, vars)) === true;
  } catch {
    return false;
  }
}
