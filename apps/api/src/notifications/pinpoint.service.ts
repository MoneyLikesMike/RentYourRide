import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import {
  PinpointSMSVoiceV2Client,
  SendTextMessageCommand,
} from '@aws-sdk/client-pinpoint-sms-voice-v2';
import { PinpointSubstitutions } from './template-variables.builder';
import { renderEmail } from './email-render';
import { bareAddress, formatFromAddress, sesPlainTextInput, sesTransactionalInput } from './email-send';
import { classifySmsFailure, SmsFailureKind } from './host-cancel-notify';
import { commonEmailVars } from './email-links';
import { publicWebOrigin } from '../common/public-web-origin';

export type SmsSendResult = {
  sent: boolean;
  failure?: SmsFailureKind;
  errorMessage?: string;
};

/**
 * Email goes out through SES only (rendered here from the templates in email-templates/, click tracking off,
 * open tracking on). SMS goes through End User Messaging. The name is historical: Pinpoint is no longer used.
 */
@Injectable()
export class PinpointService {
  private readonly log = new Logger(PinpointService.name);
  private readonly smsClient: PinpointSMSVoiceV2Client | null;
  private readonly senderAddress: string;
  /** `Rent Your Ride <donotreply@…>`: the From header on every email. */
  private readonly fromHeader: string;
  private readonly ses: SESv2Client | null;
  private readonly region: string;
  readonly adminEmail: string;
  /** Recent email delivery failure timestamps (for ops health). */
  private readonly emailFailureAt: number[] = [];

  constructor(private readonly config: ConfigService) {
    this.region = this.config.get<string>('AWS_REGION') ?? 'us-east-2';
    const publicBase = (this.config.get<string>('PUBLIC_BASE_URL') ?? '').toLowerCase();
    const isProdApi = publicBase.includes('backend.rentyourride.ca');
    this.senderAddress =
      this.config.get<string>('EMAIL_FROM_ADDRESS')?.trim() ||
      // Older name for the same setting, still in the deployed secrets.
      this.config.get<string>('AWS_PINPOINT_SENDER_ADDRESS')?.trim() ||
      (isProdApi ? 'donotreply@rentyourride.ca' : 'donotreply+dev@rentyourride.ca');
    this.fromHeader = formatFromAddress(
      this.senderAddress,
      this.config.get<string>('EMAIL_FROM_NAME')?.trim() || undefined,
    );
    // Legacy backends used the literal "none" to disable admin mail; treat it as unset.
    const configuredAdmin = this.config.get<string>('ADMIN_EMAIL')?.trim();
    this.adminEmail =
      configuredAdmin && configuredAdmin.toLowerCase() !== 'none'
        ? configuredAdmin
        : 'donotreply@rentyourride.ca';

    if (this.region) {
      this.smsClient = new PinpointSMSVoiceV2Client({ region: this.region });
      this.ses = new SESv2Client({ region: this.region });
    } else {
      this.smsClient = null;
      this.ses = null;
    }
  }

  isEmailConfigured(): boolean {
    return !!this.ses;
  }

  recentEmailFailureCount(windowMs: number): number {
    const cutoff = Date.now() - windowMs;
    while (this.emailFailureAt.length && this.emailFailureAt[0]! < cutoff) {
      this.emailFailureAt.shift();
    }
    return this.emailFailureAt.length;
  }

  private recordEmailFailure(): void {
    this.emailFailureAt.push(Date.now());
    if (this.emailFailureAt.length > 100) {
      this.emailFailureAt.splice(0, this.emailFailureAt.length - 100);
    }
  }

  /**
   * Renders a built template here and sends it through SES with click tracking off (links stay our own, so
   * universal links open the app) and open tracking on. A template that cannot render (a variable missing,
   * or an unknown name) is logged and not sent. There is no second email provider to fall back to.
   */
  async sendTemplateEmail(
    to: string,
    templateName: string,
    substitutions: PinpointSubstitutions,
  ): Promise<boolean> {
    if (!to?.trim()) return false;
    if (!this.ses) {
      this.log.warn(`[email-dev] To ${to} template=${templateName}`);
      return false;
    }
    let email;
    try {
      email = renderEmail(templateName, {
        // Shared layout links (header, footer, policy lines) first; the caller's own variables win.
        ...commonEmailVars(publicWebOrigin({ get: (key) => this.config.get<string>(key) })),
        ...substitutions,
      });
    } catch (err) {
      this.recordEmailFailure();
      this.log.error(
        `Email not sent to=${to} template=${templateName}: ${err instanceof Error ? err.message : err}`,
      );
      return false;
    }
    try {
      const out = await this.ses.send(
        new SendEmailCommand(sesTransactionalInput({ from: this.fromHeader, to, email })),
      );
      this.log.log(`SES email sent to=${to} template=${templateName} id=${out.MessageId ?? ''}`);
      return true;
    } catch (err) {
      this.recordEmailFailure();
      this.log.error(
        `SES email failed to=${to} template=${templateName} from=${bareAddress(this.fromHeader)}`,
        err instanceof Error ? err.message : err,
      );
      return false;
    }
  }

  async sendSimpleEmail(
    to: string,
    subject: string,
    body: string,
    replyToAddress?: string,
  ): Promise<boolean> {
    if (!to?.trim()) return false;
    if (!this.ses) {
      this.log.warn(
        `[email-dev] To ${to} subject=${subject} replyTo=${replyToAddress || ''}\n${body}`,
      );
      return false;
    }
    try {
      await this.ses.send(
        new SendEmailCommand(
          sesPlainTextInput({ from: this.fromHeader, to, subject, body, replyTo: replyToAddress }),
        ),
      );
      this.log.log(`SES email sent to=${to} subject=${subject}`);
      return true;
    } catch (err) {
      this.recordEmailFailure();
      this.log.error(
        `SES email failed to=${to} subject=${subject}`,
        err instanceof Error ? err.message : err,
      );
      return false;
    }
  }

  async sendSimpleAdminEmail(subject: string, body: string): Promise<boolean> {
    if (!this.adminEmail) {
      this.log.warn(`[admin-email-dev] ${subject}\n${body}`);
      return false;
    }
    const ok = await this.sendSimpleEmail(this.adminEmail, subject, body);
    if (ok) this.log.log(`Admin email sent to=${this.adminEmail} subject=${subject}`);
    return ok;
  }

  /**
   * Transactional notification SMS via End User Messaging (same pipe as OTP).
   * Classic SNS is spend-capped and silently drops traffic after the cap.
   * Returns SmsSendResult so host-cancel retry / outbox can classify failures.
   */
  async sendSms(phoneNumber: string, message: string): Promise<SmsSendResult> {
    const e164 = toE164Phone(phoneNumber);
    if (!e164) {
      if (phoneNumber?.trim()) {
        this.log.warn(`SMS skipped — invalid phone "${phoneNumber}"`);
      }
      return {
        sent: false,
        failure: 'provider_error',
        errorMessage: 'invalid or missing phone',
      };
    }
    const origination = this.config.get<string>('PHONENUMBER')?.trim();
    if (!this.smsClient || !origination) {
      this.log.warn(`[sms-dev] To ${e164}: ${message}`);
      return {
        sent: false,
        failure: 'not_configured',
        errorMessage: 'sms-dev EUM client or origination missing',
      };
    }

    const protectId = this.config.get<string>('SMS_PROTECT_CONFIGURATION_ID')?.trim();
    try {
      await this.smsClient.send(
        new SendTextMessageCommand({
          DestinationPhoneNumber: e164,
          OriginationIdentity: origination,
          MessageBody: message,
          MessageType: 'TRANSACTIONAL',
          ...(protectId ? { ProtectConfigurationId: protectId } : {}),
        }),
      );
      this.log.log(`EUM SMS sent to=${e164}`);
      return { sent: true };
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      this.log.error(`EUM SMS failed for ${e164}`, errorMessage);
      return {
        sent: false,
        failure: classifySmsFailure(errorMessage),
        errorMessage,
      };
    }
  }
}

/** Normalize stored phones (often missing "+") to E.164 for End User Messaging. */
function toE164Phone(phoneNumber: string | null | undefined): string | null {
  const trimmed = String(phoneNumber ?? '').trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  if (trimmed.startsWith('+')) return `+${digits}`;
  // Legacy rows sometimes store NANP as 10 digits or 11 with leading 1.
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return `+${digits}`;
}
