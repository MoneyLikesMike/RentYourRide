import { Controller, Get, Header, Headers, Logger, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RawBodyRequest } from '@nestjs/common/interfaces';
import { Request } from 'express';
import Stripe from 'stripe';
import { PayoutsService } from './payouts.service';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';

@Controller()
export class StripeWebhookController {
  private readonly log = new Logger(StripeWebhookController.name);
  private stripe: Stripe | null;

  constructor(
    private readonly config: ConfigService,
    private readonly payouts: PayoutsService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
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
}
