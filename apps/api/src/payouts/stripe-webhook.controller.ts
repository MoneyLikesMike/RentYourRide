import { Controller, Get, Header, Headers, Logger, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RawBodyRequest } from '@nestjs/common/interfaces';
import { InjectRepository } from '@nestjs/typeorm';
import { Request } from 'express';
import Stripe from 'stripe';
import { Repository } from 'typeorm';
import { StripeEventEntity } from '../entities/stripe-event.entity';
import { PayoutsService } from './payouts.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';

const STORED_STRIPE_EVENTS = new Set([
  'account.updated',
  'payout.created',
  'payout.updated',
  'payout.paid',
  'payout.failed',
  'payout.canceled',
  'transfer.created',
  'transfer.updated',
  'transfer.reversed',
]);

@Controller()
export class StripeWebhookController {
  private readonly log = new Logger(StripeWebhookController.name);
  private stripe: Stripe | null;

  constructor(
    private readonly config: ConfigService,
    private readonly payouts: PayoutsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    @InjectRepository(StripeEventEntity)
    private readonly stripeEvents: Repository<StripeEventEntity>,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = key ? new Stripe(key) : null;
  }

  @Get('payouts/return')
  @Header('Content-Type', 'text/html; charset=utf-8')
  returnToApp() {
    const href = 'com.rentyourride.ios://payouts';
    return `<!doctype html><meta http-equiv="refresh" content="0;url=${href}"><p><a href="${href}">Return to Rent Your Ride</a></p>`;
  }

  @Post('webhooks/stripe')
  async webhook(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    const secret = this.config.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!this.stripe || !secret || !signature) return { ok: false };
    const raw = req.rawBody ?? Buffer.from('');
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(raw, signature, secret);
    } catch (err) {
      this.log.warn(`Stripe webhook signature rejected: ${(err as Error).message}`);
      return { ok: false };
    }
    this.log.log(`Stripe event ${event.type}`);
    await this.rememberStripeEvent(event);
    if (event.type === 'account.updated') {
      const account = event.data.object as Stripe.Account;
      await this.payouts.handleAccountUpdated(
        account.id,
        account.requirements?.currently_due ?? [],
        account.requirements?.past_due ?? [],
      );
    }
    if (
      event.type === 'payout.created' ||
      event.type === 'payout.updated' ||
      event.type === 'payout.paid' ||
      event.type === 'payout.failed' ||
      event.type === 'payout.canceled'
    ) {
      const payout = event.data.object as Stripe.Payout;
      // Connected-account webhooks include `account` on the event.
      const connectId =
        typeof (event as { account?: string }).account === 'string'
          ? (event as { account: string }).account
          : null;
      if (!connectId) {
        this.log.warn(`Stripe ${event.type} without Connect account id`);
        return { ok: true };
      }
      const host = await this.users.findByStripeConnectAccountId(connectId);
      if (!host) {
        this.log.warn(`No host for Connect account ${connectId} on ${event.type}`);
        return { ok: true };
      }
      const amountLabel =
        typeof payout.amount === 'number' ? `$${(payout.amount / 100).toFixed(2)}` : undefined;
      const status = String(payout.status || '');
      if (event.type === 'payout.failed' || status === 'failed') {
        this.notifications.payoutFailed(host.id, amountLabel);
      } else if (event.type === 'payout.canceled' || status === 'canceled') {
        // Same guest-facing banner as a bank return — money did not arrive.
        this.notifications.payoutFailed(host.id, amountLabel);
      } else if (event.type === 'payout.paid' || status === 'paid') {
        this.notifications.payoutArrived(host.id, amountLabel, payout.id);
      } else if (event.type === 'payout.created' || event.type === 'payout.updated') {
        const arrivalSec = typeof payout.arrival_date === 'number' ? payout.arrival_date : null;
        this.notifications.payoutSent(host.id, amountLabel, {
          payoutId: payout.id,
          arrivalDateMs: arrivalSec != null ? arrivalSec * 1000 : null,
        });
      }
    }
    return { ok: true };
  }

  private async rememberStripeEvent(event: Stripe.Event) {
    if (!STORED_STRIPE_EVENTS.has(event.type)) return;
    try {
      const payout = event.type.startsWith('payout.') ? (event.data.object as Stripe.Payout) : null;
      const transfer = event.type.startsWith('transfer.')
        ? (event.data.object as Stripe.Transfer)
        : null;
      const account = event.type === 'account.updated' ? (event.data.object as Stripe.Account) : null;
      const connectAccount =
        typeof (event as { account?: string }).account === 'string'
          ? (event as { account: string }).account
          : null;
      const accountId =
        account?.id ||
        connectAccount ||
        (transfer && typeof transfer.destination === 'string' ? transfer.destination : null);
      const amountCents =
        payout && typeof payout.amount === 'number'
          ? payout.amount
          : transfer && typeof transfer.amount === 'number'
            ? transfer.amount
            : null;
      const status = payout
        ? payout.status || null
        : transfer
          ? transfer.reversed
            ? 'reversed'
            : 'paid'
          : account?.requirements?.disabled_reason ||
            (account?.payouts_enabled ? 'enabled' : 'restricted');
      const payload = account
        ? {
            accountType: account.type ?? null,
            payoutsEnabled: account.payouts_enabled === true,
            currentlyDue: account.requirements?.currently_due ?? [],
            pastDue: account.requirements?.past_due ?? [],
            disabledReason: account.requirements?.disabled_reason ?? null,
          }
        : payout
          ? {
              payoutId: payout.id,
              status: payout.status ?? null,
              amountCents,
              currency: payout.currency ?? null,
              failureMessage: scrubStripeText(payout.failure_message),
              arrivalDate: payout.arrival_date ?? null,
            }
          : transfer
            ? {
                transferId: transfer.id,
                amountCents,
                currency: transfer.currency ?? null,
                destination:
                  typeof transfer.destination === 'string' ? transfer.destination : null,
                reversed: transfer.reversed === true,
                bookingId: transfer.metadata?.bookingId?.trim() || null,
                extensionId: transfer.metadata?.extensionId?.trim() || null,
                kind: transfer.metadata?.kind?.trim() || null,
                part: transfer.metadata?.part?.trim() || null,
                description: transfer.description || null,
              }
            : null;
      await this.stripeEvents.query(
        `INSERT INTO stripe_events
           (id, stripe_event_id, type, account_id, amount_cents, status, payload, created_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::jsonb, to_timestamp($7))
         ON CONFLICT (stripe_event_id) DO UPDATE SET
           type = EXCLUDED.type,
           account_id = EXCLUDED.account_id,
           amount_cents = EXCLUDED.amount_cents,
           status = EXCLUDED.status,
           payload = EXCLUDED.payload`,
        [
          event.id,
          event.type,
          accountId,
          amountCents,
          status,
          payload ? JSON.stringify(payload) : null,
          event.created || Math.floor(Date.now() / 1000),
        ],
      );
    } catch (err) {
      this.log.warn(`stripe_events write failed: ${err instanceof Error ? err.message : err}`);
    }
  }
}

function scrubStripeText(raw?: string | null): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/\b(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{4,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}
