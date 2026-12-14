import { DEFAULT_PUBLIC_WEB_ORIGIN } from '../common/public-web-origin';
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

/** Every link the templates build comes from the website origin the caller passes in (`publicWebOrigin()`). */
function originOf(webOrigin: string | undefined | null): string {
  return (String(webOrigin ?? '').trim() || DEFAULT_PUBLIC_WEB_ORIGIN).replace(/\/$/, '');
}

type EnvLike = Record<string, string | undefined>;

/** Set `EMAIL_BANNERS=1` once the banner images are live at {web origin}/email/banners/. Anything else keeps text headlines. */
export function emailBannersEnabled(value: string | undefined | null): boolean {
  return String(value ?? '').trim() === '1';
}

/** Banner image names, served from apps/web/public/email/banners/<slug>.png. */
export const EMAIL_BANNER_SLUGS = {
  reminder2h: 'ends-in-2-hours',
  reminder30m: 'ends-in-30-minutes',
  lateGuest: 'return-time-passed',
  followUpGuest: 'over-two-hours-late',
  lateHost: 'guest-not-returned-host',
  termsUpdate: 'terms-update',
} as const;
export type EmailBannerSlug = (typeof EMAIL_BANNER_SLUGS)[keyof typeof EMAIL_BANNER_SLUGS];

/**
 * `Banner.Url` for the template's banner slot. Empty (so the text headline shows) unless `EMAIL_BANNERS=1`.
 * `env` is a parameter so tests never touch process.env.
 */
export function bannerUrl(slug: EmailBannerSlug, webOrigin: string, env: EnvLike = process.env): string {
  return emailBannersEnabled(env.EMAIL_BANNERS) ? `${originOf(webOrigin)}/email/banners/${slug}.png` : '';
}

function returnBannerSlug(kind: ReturnNoticeKind, audience: ReturnEmailAudience): EmailBannerSlug {
  if (audience === 'host') return EMAIL_BANNER_SLUGS.lateHost;
  switch (kind) {
    case 'reminder2h':
      return EMAIL_BANNER_SLUGS.reminder2h;
    case 'reminder30m':
      return EMAIL_BANNER_SLUGS.reminder30m;
    case 'lateGuest':
    case 'lateHost':
      return EMAIL_BANNER_SLUGS.lateGuest;
    case 'followUpGuest':
      return EMAIL_BANNER_SLUGS.followUpGuest;
  }
}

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
  /** Public website origin, no trailing slash (the service passes `publicWebOrigin()`). */
  webOrigin: string;
  /** Environment for the banner switch. Defaults to process.env; tests pass their own. */
  env?: EnvLike;
};

/**
 * Variables for YourTripEndsIn2HoursGuest, YourTripEndsIn30MinutesGuest, YourReturnTimeHasPassedGuest,
 * YoureOverTwoHoursLateGuest and YourGuestHasntReturnedYourRideHost.
 */
export function returnNoticeEmailVars(input: ReturnNoticeEmailInput): PinpointSubstitutions {
  const { kind, audience, bookingVars, bookingId } = input;
  const origin = originOf(input.webOrigin);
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
    .setVariable('Notice.Url', `${origin}/profile/trips/${encodeURIComponent(bookingId)}`)
    .setVariable('Url.Home', `${origin}/`)
    .setVariable('Banner.Url', bannerUrl(returnBannerSlug(kind, audience), origin, input.env))
    .build();
}

export type TermsUpdateEmailOptions = {
  firstName?: string | null;
  /** Public website origin, no trailing slash (scripts pass `publicWebOrigin(process.env)`). Defaults to the production website. */
  webOrigin?: string;
  /** Environment for the banner switch. Defaults to process.env; tests pass their own. */
  env?: EnvLike;
};

/** "return reminders and a late notice" -> "Return reminders and a late notice". */
function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Variables for the TermsUpdateNotice template. Call it once per user from scripts/terms-update-notice.cjs:
 *
 *   const { publicWebOrigin } = require('../dist/common/public-web-origin');
 *   const { termsUpdateEmailVars } = require('../dist/notifications/notice-email-vars');
 *   const { TemplateName } = require('../dist/notifications/template-names');
 *   await pinpoint.sendTemplateEmail(user.email, TemplateName.TermsUpdateNotice,
 *     termsUpdateEmailVars({ firstName: user.firstName, webOrigin: publicWebOrigin(process.env) }));
 *
 * The wording is POLICY_COPY.termsUpdateIntro / termsUpdateItems / termsUpdateEffective, the same source as the
 * in-app notice, so the two cannot drift.
 */
export function termsUpdateEmailVars(opts: TermsUpdateEmailOptions = {}): PinpointSubstitutions {
  const origin = originOf(opts.webOrigin);
  const { effectiveLabel, lastUpdated } = RENTAL_POLICY.terms;
  const builder = new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', (opts.firstName ?? '').trim() || 'there')
    .setVariable('Terms.Intro', POLICY_COPY.termsUpdateIntro)
    .setVariable('Terms.Effective', POLICY_COPY.termsUpdateEffective);
  POLICY_COPY.termsUpdateItems.forEach((item, i) => builder.setVariable(`Terms.Change${i + 1}`, capitalizeFirst(item)));
  return builder
    .setVariable('Terms.EffectiveLabel', effectiveLabel)
    .setVariable('Terms.LastUpdated', lastUpdated)
    .setVariable('Terms.Url', `${origin}/terms-conditions`)
    .setVariable('Url.Home', `${origin}/`)
    .setVariable('Banner.Url', bannerUrl(EMAIL_BANNER_SLUGS.termsUpdate, origin, opts.env))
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
