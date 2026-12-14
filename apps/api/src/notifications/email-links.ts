import { DEFAULT_PUBLIC_WEB_ORIGIN } from '../common/public-web-origin';
import type { PinpointSubstitutions } from './template-variables.builder';

/**
 * Every link in a transactional email is built here from the website origin
 * (`publicWebOrigin()`: prod https://www.rentyourride.ca, bedev https://fedev.rentyourride.ca).
 * Never PUBLIC_BASE_URL, which is the API's own origin. The website opens the app when it is installed.
 */
function origin(webOrigin?: string | null): string {
  return (String(webOrigin ?? '').trim() || DEFAULT_PUBLIC_WEB_ORIGIN).replace(/\/$/, '');
}

/** Trip dialogs / pages the website understands as /profile/trips/:id/:action. */
export type TripLinkAction =
  | 'extend' // guest: ask to extend
  | 'extension' // answer or view an extension request
  | 'cancel'
  | 'review'
  | 'charges' // guest: after-trip charges
  | 'photos'
  | 'receipt'
  | 'decline' // host: decline a request
  | 'accepted'
  | 'report'
  | 'inspection'
  | 'check-in'
  | 'check-out'
  | 'agreement';

export function tripLink(webOrigin: string | null | undefined, bookingId: string, action?: TripLinkAction): string {
  const base = `${origin(webOrigin)}/profile/trips/${encodeURIComponent(bookingId)}`;
  return action ? `${base}/${action}` : base;
}

export function messagesLink(webOrigin?: string | null, conversationId?: string | null): string {
  return `${origin(webOrigin)}/messages${conversationId ? `/${encodeURIComponent(conversationId)}` : ''}`;
}

export const siteLinks = {
  home: (o?: string | null) => `${origin(o)}/`,
  help: (o?: string | null) => `${origin(o)}/help`,
  contact: (o?: string | null) => `${origin(o)}/contact`,
  notificationSettings: (o?: string | null) => `${origin(o)}/profile/notifications`,
  paymentMethods: (o?: string | null) => `${origin(o)}/profile/payments`,
  security: (o?: string | null) => `${origin(o)}/profile/security`,
  payouts: (o?: string | null) => `${origin(o)}/hosting/payouts`,
  payoutSetup: (o?: string | null) => `${origin(o)}/hosting/payouts/setup`,
  payoutBank: (o?: string | null) => `${origin(o)}/hosting/payouts/bank`,
  hosting: (o?: string | null) => `${origin(o)}/hosting`,
  /** Host calendar. `listingId` opens that ride (`/hosting/calendar?ride=`). */
  hostCalendar: (o?: string | null, listingId?: string | null) => {
    const base = `${origin(o)}/hosting/calendar`;
    const id = String(listingId ?? '').trim();
    return id ? `${base}?ride=${encodeURIComponent(id)}` : base;
  },
  /** “How guests book” step, where Instant Book is turned on. */
  instantBook: (o?: string | null, listingId?: string | null) => {
    const id = String(listingId ?? '').trim();
    return id ? `${origin(o)}/list-your-ride/${encodeURIComponent(id)}/6` : `${origin(o)}/list-your-ride`;
  },
  findARide: (o?: string | null) => `${origin(o)}/find-your-car`,
  listARide: (o?: string | null) => `${origin(o)}/list-your-ride`,
  terms: (o?: string | null) => `${origin(o)}/terms-conditions?section=terms-of-service`,
  cancellationPolicy: (o?: string | null) => `${origin(o)}/terms-conditions?section=cancelation`,
  guestGuidelines: (o?: string | null) => `${origin(o)}/terms-conditions?section=guest-guidelines`,
  hostGuidelines: (o?: string | null) => `${origin(o)}/terms-conditions?section=host-guidelines`,
  login: (o?: string | null) => `${origin(o)}/login`,
};

/** Names of the variables added to every template send (the footer and shared layout use them). */
export const COMMON_EMAIL_VAR_NAMES = [
  'Url.Home',
  'Url.Assets',
  'Url.Fonts',
  'Url.Help',
  'Url.Contact',
  'Url.NotificationSettings',
  'Url.CancellationPolicy',
  'Url.GuestGuidelines',
  'Url.HostGuidelines',
  'Url.Terms',
] as const;

/**
 * Variables every email gets, so templates never fail on a missing shared link. Callers' own variables win
 * (see PinpointService.sendTemplateEmail).
 */
export function commonEmailVars(webOrigin?: string | null): PinpointSubstitutions {
  const o = origin(webOrigin);
  return {
    'Url.Home': [siteLinks.home(o)],
    'Url.Assets': [`${o}/email`],
    'Url.Fonts': [`${o}/fonts`],
    'Url.Help': [siteLinks.help(o)],
    'Url.Contact': [siteLinks.contact(o)],
    'Url.NotificationSettings': [siteLinks.notificationSettings(o)],
    'Url.CancellationPolicy': [siteLinks.cancellationPolicy(o)],
    'Url.GuestGuidelines': [siteLinks.guestGuidelines(o)],
    'Url.HostGuidelines': [siteLinks.hostGuidelines(o)],
    'Url.Terms': [siteLinks.terms(o)],
  };
}

/**
 * BRANDED_EMAILS_V2=1 turns on the redesigned emails: the new templates, and the new emails that replace
 * plain-text ones. On for bedev, off in prod until the templates are uploaded to the prod Pinpoint project.
 * Existing templates keep working either way (their variables are only ever added to, never renamed).
 */
export function brandedEmailsV2Enabled(value: string | undefined | null): boolean {
  return String(value ?? '').trim() === '1';
}
