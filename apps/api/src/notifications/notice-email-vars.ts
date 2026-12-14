import { POLICY_COPY, RENTAL_POLICY } from '../policy/rental-policy.generated';
import { TemplateName } from './template-names';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';
import { returnNoticeBody, type ReturnNoticeKind } from './trip-push-copy';

/**
 * Variables for the branded return-notice and Terms-update emails.
 *
 * The templates are static HTML, so every policy sentence is passed in as a variable. The wording stays in
 * policy/rental-policy.mjs (via POLICY_COPY) and the app, website and emails cannot drift apart.
 */

export type ReturnEmailAudience = 'guest' | 'host';

/** Set `BRANDED_RETURN_EMAILS=1` to send the branded return emails. Anything else keeps the plain emails. */
export function brandedReturnEmailsEnabled(value: string | undefined | null): boolean {
  return String(value ?? '').trim() === '1';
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

/** The second, smaller line under the main sentence. */
function returnNoticeDetail(kind: ReturnNoticeKind, audience: ReturnEmailAudience): string {
  if (audience === 'host') return POLICY_COPY.lateChargeHostNote;
  switch (kind) {
    case 'reminder2h':
    case 'reminder30m':
      return POLICY_COPY.graceNote;
    case 'lateGuest':
    case 'lateHost':
      return POLICY_COPY.lateExtensionAgreement;
    case 'followUpGuest':
      return POLICY_COPY.paymentMethodsRule;
  }
}

function first(vars: PinpointSubstitutions, key: string): string {
  return vars[key]?.[0] ?? '';
}

export type ReturnNoticeEmailInput = {
  kind: ReturnNoticeKind;
  audience: ReturnEmailAudience;
  /** `BookingNotificationContext.baseBookingVars()`: first names, Vehicle.Model, Vehicle.CoverImage, Booking.EndDate. */
  bookingVars: PinpointSubstitutions;
  bookingId: string;
  /** Public website origin, no trailing slash. */
  webOrigin: string;
};

/**
 * Variables for YourTripEndsIn2HoursGuest, YourTripEndsIn30MinutesGuest, YourReturnTimeHasPassedGuest,
 * YoureOverTwoHoursLateGuest and YourGuestHasntReturnedYourRideHost.
 */
export function returnNoticeEmailVars(input: ReturnNoticeEmailInput): PinpointSubstitutions {
  const { kind, audience, bookingVars, bookingId, webOrigin } = input;
  // A guest never gets the host wording, even when the scheduler's kind is `lateHost`.
  const message = returnNoticeBody(audience === 'guest' && kind === 'lateHost' ? 'lateGuest' : kind);
  const guestFirst = first(bookingVars, 'Renter.FirstName').trim();
  const hostFirst = first(bookingVars, 'Host.FirstName').trim();
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('Renter.FirstName', guestFirst || (audience === 'guest' ? 'there' : 'Your guest'))
    .setVariable('Host.FirstName', hostFirst || 'there')
    .setVariable('Vehicle.Model', first(bookingVars, 'Vehicle.Model'))
    .setVariable('Vehicle.CoverImage', first(bookingVars, 'Vehicle.CoverImage'))
    .setVariable('Booking.EndDate', first(bookingVars, 'Booking.EndDate'))
    .setVariable('Notice.Message', message)
    .setVariable('Notice.Detail', returnNoticeDetail(kind, audience))
    .setVariable('Notice.Url', `${webOrigin.replace(/\/$/, '')}/profile/trips/${encodeURIComponent(bookingId)}`)
    .build();
}

/** First sentence of a policy paragraph. */
function firstSentence(text: string): string {
  const match = /^.*?[.!?](?=\s|$)/.exec(text.trim());
  return (match ? match[0] : text).trim();
}

export type TermsUpdateEmailOptions = {
  firstName?: string | null;
  /** Public website origin, no trailing slash. Defaults to the production website. */
  webOrigin?: string;
};

const DEFAULT_WEB_ORIGIN = 'https://www.rentyourride.ca';

/**
 * Variables for the TermsUpdateNotice template. Call it once per user from scripts/terms-update-notice.cjs:
 *
 *   const { termsUpdateEmailVars } = require('../dist/notifications/notice-email-vars');
 *   const { TemplateName } = require('../dist/notifications/template-names');
 *   await pinpoint.sendTemplateEmail(user.email, TemplateName.TermsUpdateNotice,
 *     termsUpdateEmailVars({ firstName: user.firstName, webOrigin }));
 */
export function termsUpdateEmailVars(opts: TermsUpdateEmailOptions = {}): PinpointSubstitutions {
  const origin = (opts.webOrigin || DEFAULT_WEB_ORIGIN).replace(/\/$/, '');
  const { effectiveLabel, lastUpdated } = RENTAL_POLICY.terms;
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', (opts.firstName ?? '').trim() || 'there')
    .setVariable(
      'Terms.Intro',
      `We've updated our Terms of Service. The changes take effect on ${effectiveLabel}. ` +
        'Bookings made on or after that day follow the new rules, and earlier bookings keep the current ones.',
    )
    .setVariable('Terms.Change1', POLICY_COPY.lateReturnHostCharges)
    .setVariable('Terms.Change2', POLICY_COPY.lateExtensionAgreement)
    .setVariable('Terms.Change3', firstSentence(POLICY_COPY.autoExtendRule))
    .setVariable('Terms.Change4', POLICY_COPY.paymentMethodsRule)
    .setVariable('Terms.EffectiveLabel', effectiveLabel)
    .setVariable('Terms.LastUpdated', lastUpdated)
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
