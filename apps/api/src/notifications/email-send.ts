import type { SendEmailCommandInput } from '@aws-sdk/client-sesv2';
import type { RenderedEmail } from './email-render';

export const EMAIL_FROM_NAME = 'Rent Your Ride';

/** Links stay ours (no awstrack.me rewrite); opens are still tracked. Per message, so no configuration set is needed. */
const TRACKING: SendEmailCommandInput['ConfigurationOverrides'] = {
  Tracking: { ClickTrackingEnabled: 'DISABLED', OpenTrackingEnabled: 'ENABLED' },
};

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
  return {
    FromEmailAddress: args.from,
    Destination: { ToAddresses: [args.to] },
    ...(args.replyTo?.trim() ? { ReplyToAddresses: [args.replyTo.trim()] } : {}),
    Content: {
      Simple: {
        Subject: { Data: args.email.subject, Charset: 'UTF-8' },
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
  return {
    FromEmailAddress: args.from,
    Destination: { ToAddresses: [args.to] },
    ...(args.replyTo?.trim() ? { ReplyToAddresses: [args.replyTo.trim()] } : {}),
    Content: {
      Simple: {
        Subject: { Data: args.subject, Charset: 'UTF-8' },
        Body: { Text: { Data: args.body, Charset: 'UTF-8' } },
      },
    },
    ConfigurationOverrides: TRACKING,
  };
}
