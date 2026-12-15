import type { SendEmailCommandInput } from '@aws-sdk/client-sesv2';
import type { RenderedEmail } from './email-render';
import { isBedevApi, isLiveProduction } from '../common/runtime-env';

export const EMAIL_FROM_NAME = 'Rent Your Ride';

/** SES configuration set that publishes bounce/complaint events to SNS → API. */
export const SES_CONFIGURATION_SET =
  (process.env.SES_CONFIGURATION_SET ?? 'ryr-transactional').trim() || 'ryr-transactional';

/** Links stay ours (no awstrack.me rewrite); opens are still tracked. Per message overrides. */
const TRACKING: SendEmailCommandInput['ConfigurationOverrides'] = {
  Tracking: { ClickTrackingEnabled: 'DISABLED', OpenTrackingEnabled: 'ENABLED' },
};

const QA_RECIPIENT = /^(qa-[^@\s]+)@rentyourride\.ca$/i;

/**
 * Bedev only: mail to a QA account (`qa-*@rentyourride.ca`) goes to EMAIL_REDIRECT_QA_TO instead, with
 * "[to qa-guest]" at the front of the subject so the test inbox shows who it was for. Off unless the
 * variable is set, and never on the live API (the prod deploy script also refuses the variable).
 */
export function redirectQaRecipient(
  to: string,
  subject: string,
  env: Record<string, string | undefined> = process.env,
): { to: string; subject: string } {
  const target = (env.EMAIL_REDIRECT_QA_TO ?? '').trim();
  if (!target || isLiveProduction(env) || !isBedevApi(env)) return { to, subject };
  const match = QA_RECIPIENT.exec(to.trim());
  if (!match) return { to, subject };
  return { to: target, subject: `[to ${match[1].toLowerCase()}] ${subject}` };
}

/**
 * The From header: `Rent Your Ride <donotreply@rentyourride.ca>`, so inboxes show the brand and not the address.
 * An address that already has a display name (`Name <a@b>`) is left as it is.
 */
export function formatFromAddress(address: string, displayName: string = EMAIL_FROM_NAME): string {
  const text = address.trim();
  if (!text || text.includes('<')) return text;
  const name = displayName.trim().replace(/["\\\r\n]/g, '');
  return name ? `${name} <${text}>` : text;
}

/** Bare `a@b` of a From header, for logs and identity checks. */
export function bareAddress(from: string): string {
  const m = /<([^>]+)>/.exec(from);
  return (m ? m[1] : from).trim();
}

/**
 * A transactional email sent straight through SES. Click tracking is switched off for the message, so SES does
 * not wrap the links in awstrack.me redirects (those break universal links into the app). It is switched off
 * per request through ConfigurationOverrides; open tracking stays on (the account default).
 */
export function sesTransactionalInput(args: {
  from: string;
  to: string;
  email: RenderedEmail;
  replyTo?: string;
}): SendEmailCommandInput {
  const routed = redirectQaRecipient(args.to, args.email.subject);
  return {
    FromEmailAddress: args.from,
    Destination: { ToAddresses: [routed.to] },
    ...(args.replyTo?.trim() ? { ReplyToAddresses: [args.replyTo.trim()] } : {}),
    ConfigurationSetName: SES_CONFIGURATION_SET,
    Content: {
      Simple: {
        Subject: { Data: routed.subject, Charset: 'UTF-8' },
        Body: {
          Html: { Data: args.email.html, Charset: 'UTF-8' },
          Text: { Data: args.email.text, Charset: 'UTF-8' },
        },
      },
    },
    ConfigurationOverrides: TRACKING,
  };
}

/** A plain-text email (support replies, admin alerts) sent through SES. Same tracking rules as the templates. */
export function sesPlainTextInput(args: {
  from: string;
  to: string;
  subject: string;
  body: string;
  replyTo?: string;
}): SendEmailCommandInput {
  const routed = redirectQaRecipient(args.to, args.subject);
  return {
    FromEmailAddress: args.from,
    Destination: { ToAddresses: [routed.to] },
    ...(args.replyTo?.trim() ? { ReplyToAddresses: [args.replyTo.trim()] } : {}),
    ConfigurationSetName: SES_CONFIGURATION_SET,
    Content: {
      Simple: {
        Subject: { Data: routed.subject, Charset: 'UTF-8' },
        Body: { Text: { Data: args.body, Charset: 'UTF-8' } },
      },
    },
    ConfigurationOverrides: TRACKING,
  };
}
