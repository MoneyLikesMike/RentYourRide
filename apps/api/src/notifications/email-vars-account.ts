import { formatZonedClock, formatZonedWeekdayDate, timeZoneShortName } from '../bookings/booking-time';
import { welcomeEmailCtaUrls } from '../common/public-web-origin';
import { formatDateTime } from './booking-context';
import { siteLinks } from './email-links';
import { TemplateName } from './template-names';
import { TemplateVariablesBuilder, type PinpointSubstitutions } from './template-variables.builder';

/** Account emails use Winnipeg time, the same clock as the legacy payment-method email. */
export const ACCOUNT_TZ = 'America/Winnipeg';

/**
 * The 6-digit email code lives for PHONE_OTP_TTL_MS in auth.service.ts (10 minutes).
 * The spec's "15 minutes" is not what the code does. The link itself is EMAIL_VERIFY_TTL_MS (72 hours).
 */
export const EMAIL_CODE_EXPIRES_MINUTES = 10;
export const EMAIL_LINK_EXPIRES_HOURS = 72;

function origin(webOrigin: string): string {
  return String(webOrigin ?? '').trim().replace(/\/$/, '');
}

/** "Mon, Dec 14 · 11:52 AM CT". Empty when there is no timestamp. */
export function accountWhenLabel(ms: number, tz = ACCOUNT_TZ): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const zone = timeZoneShortName(tz, ms);
  const when = `${formatZonedWeekdayDate(ms, tz)} · ${formatZonedClock(ms, tz)}`;
  return zone ? `${when} ${zone}` : when;
}

/** "482913" → "482 913" for the preheader. Other lengths stay as typed. */
export function spacedVerificationCode(code: string): string {
  const digits = String(code ?? '').replace(/\D/g, '');
  if (digits.length === 6) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return String(code ?? '').trim();
}

/**
 * "Visa •••• 4242". `brand` may already include the last 4 (newPaymentMethod does that).
 * Never includes more than the last 4 digits.
 */
export function cardLabel(brand?: string | null, last4?: string | null): string {
  const raw = String(brand ?? '').trim();
  const tail = String(last4 ?? '').replace(/\D/g, '').slice(-4);
  if (!tail) return raw;
  if (raw.includes(tail)) return raw;
  const pretty = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Card';
  return `${pretty} •••• ${tail}`;
}

export function verifyEmailVars(input: {
  firstName: string;
  email: string;
  link: string;
  code?: string;
}): PinpointSubstitutions {
  const code = String(input.code ?? '').trim();
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', input.firstName)
    .setVariable('User.Email', input.email)
    .setVariable('Auth.EmailVerificationLink', input.link)
    .setVariable('Auth.EmailVerificationCode', code)
    .setVariable('Auth.EmailVerificationCodeDisplay', spacedVerificationCode(code))
    .build();
}

/** Old Welcome variables (Url.SearchYourCity, Url.ListYourRide) plus the redesigned button targets. */
export function welcomeEmailVars(firstName: string, webOrigin: string): PinpointSubstitutions {
  const ctas = welcomeEmailCtaUrls({ PUBLIC_WEB_ORIGIN: origin(webOrigin) });
  const o = origin(webOrigin);
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', firstName)
    .setVariable('Url.SearchYourCity', ctas.searchYourCity)
    .setVariable('Url.ListYourRide', ctas.listYourRide)
    .setVariable('Url.FindARide', siteLinks.findARide(o))
    .setVariable('Url.ListARide', siteLinks.listARide(o))
    .build();
}

export function passwordRecoveryVars(firstName: string, link: string): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', firstName)
    .setVariable('Auth.PasswordRecoveryLink', link)
    .build();
}

export type SecurityChangeKind = 'password' | 'email' | 'phone';

export type SecurityChangeEmail =
  | { kind: 'template'; template: TemplateName; vars: PinpointSubstitutions }
  | { kind: 'plain'; subject: string; text: string };

/** Today's plain-text copy, kept exactly for when BRANDED_EMAILS_V2 is off. */
function securityPlain(kind: SecurityChangeKind, firstName: string): { subject: string; text: string } {
  const name = firstName || 'there';
  if (kind === 'password') {
    return {
      subject: 'Your password was changed',
      text: `Hi ${name},\n\nYour Rent Your Ride password was changed. If this wasn’t you, reset it from the log-in screen right away.\n`,
    };
  }
  if (kind === 'email') {
    return {
      subject: 'Your email was changed',
      text: `Hi ${name},\n\nThe email on your Rent Your Ride account was changed. If this wasn’t you, contact support@rentyourride.ca.\n`,
    };
  }
  return {
    subject: 'Your phone number was changed',
    text: `Hi ${name},\n\nThe phone number on your Rent Your Ride account was changed. If this wasn’t you, contact support@rentyourride.ca.\n`,
  };
}

const SECURITY_TEMPLATE: Record<SecurityChangeKind, TemplateName> = {
  password: TemplateName.PasswordChanged,
  email: TemplateName.EmailChanged,
  phone: TemplateName.PhoneChanged,
};

/**
 * Password, email and phone changes. No device line: the callers have no device or city.
 * `whenMs` is the send time, shown in Winnipeg time with its zone label.
 */
export function securityChangeEmail(input: {
  kind: SecurityChangeKind;
  v2: boolean;
  firstName: string;
  whenMs: number;
  webOrigin: string;
}): SecurityChangeEmail {
  if (!input.v2) {
    const plain = securityPlain(input.kind, input.firstName);
    return { kind: 'plain', subject: plain.subject, text: plain.text };
  }
  const o = origin(input.webOrigin);
  return {
    kind: 'template',
    template: SECURITY_TEMPLATE[input.kind],
    vars: new TemplateVariablesBuilder()
      .init()
      .setVariable('User.FirstName', input.firstName)
      .setVariable('Security.When', accountWhenLabel(input.whenMs))
      .setVariable('Url.ResetPassword', `${o}/forgot-password`)
      .setVariable('Url.Contact', siteLinks.contact(o))
      .build(),
  };
}

export function newPaymentMethodVars(input: {
  firstName: string;
  brand?: string;
  createdAtMs?: number;
  webOrigin: string;
}): PinpointSubstitutions {
  const ms = input.createdAtMs && Number.isFinite(input.createdAtMs) ? input.createdAtMs : Date.now();
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', input.firstName)
    .setVariable('Card.Brand', input.brand?.trim() || 'Card')
    .setVariable('Card.CreatedAt', formatDateTime(ms))
    .setVariable('Card.When', accountWhenLabel(ms))
    .setVariable('Url.PaymentMethods', siteLinks.paymentMethods(input.webOrigin))
    .build();
}

export function backupCardChargedVars(input: {
  firstName: string;
  brand?: string;
  last4?: string;
  webOrigin: string;
}): PinpointSubstitutions {
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', input.firstName)
    .setVariable('Card.Label', cardLabel(input.brand, input.last4))
    .setVariable('Url.PaymentMethods', siteLinks.paymentMethods(input.webOrigin))
    .build();
}

/** Keeps Url.BookARide and Url.ListARide for the legacy LicenceApproved template. */
export function licenseApprovedVars(firstName: string, webOrigin: string): PinpointSubstitutions {
  const o = origin(webOrigin);
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', firstName)
    .setVariable('Url.BookARide', `${o}/`)
    .setVariable('Url.ListARide', `${o}/list-your-ride`)
    .setVariable('Url.FindARide', siteLinks.findARide(o))
    .build();
}

export function licenseDeniedVars(firstName: string, webOrigin: string): PinpointSubstitutions {
  const o = origin(webOrigin);
  return new TemplateVariablesBuilder()
    .init()
    .setVariable('User.FirstName', firstName)
    .setVariable('Url.VerifyLicence', `${o}/verify-licence`)
    .setVariable('Url.Contact', siteLinks.contact(o))
    .build();
}
