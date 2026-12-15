import { Controller, HttpCode, Logger, Post, Req } from '@nestjs/common';
import { RawBodyRequest } from '@nestjs/common/interfaces';
import { Request } from 'express';
import { NotificationsService } from './notifications.service';
import { extractUndeliverableFromSnsMessage } from './ses-bounce';

/**
 * SNS → HTTPS endpoint for SES bounce/complaint events (configuration set).
 * Confirms subscriptions automatically; marks matching users email_undeliverable.
 * SNS requires HTTP 200 (not 201) or it keeps the subscription pending.
 */
@Controller()
export class SesWebhookController {
  private readonly log = new Logger(SesWebhookController.name);

  constructor(private readonly notifications: NotificationsService) {}

  @Post('webhooks/ses')
  @HttpCode(200)
  async webhook(@Req() req: RawBodyRequest<Request>) {
    const raw =
      (req.rawBody && req.rawBody.length ? req.rawBody.toString('utf8') : '') ||
      (typeof req.body === 'string' ? req.body : '') ||
      (req.body && typeof req.body === 'object' ? JSON.stringify(req.body) : '');
    let body: unknown;
    try {
      body = JSON.parse(raw || '{}');
    } catch {
      this.log.warn('SES webhook body was not JSON');
      return { ok: false };
    }

    const parsed = extractUndeliverableFromSnsMessage(body);
    if (parsed.kind === 'SubscriptionConfirmation' && parsed.subscribeUrl) {
      if (!/^https:\/\/sns\.[a-z0-9-]+\.amazonaws\.com\//i.test(parsed.subscribeUrl)) {
        this.log.warn('SES SNS confirm URL rejected');
        return { ok: false };
      }
      try {
        const res = await fetch(parsed.subscribeUrl);
        this.log.log(`SES SNS subscription confirm status=${res.status}`);
      } catch (err) {
        this.log.warn(`SES SNS confirm failed: ${err instanceof Error ? err.message : err}`);
        return { ok: false };
      }
      return { ok: true, confirmed: true };
    }

    if (parsed.kind !== 'Notification') return { ok: true, ignored: true };

    let marked = 0;
    for (const hit of parsed.hits) {
      const n = await this.notifications.markEmailUndeliverable(hit.email, hit.reason);
      marked += n;
    }
    if (parsed.hits.length) {
      this.log.log(`SES undeliverable hits=${parsed.hits.length} marked=${marked}`);
    }
    return { ok: true, hits: parsed.hits.length, marked };
  }
}
