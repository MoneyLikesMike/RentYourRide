import { Controller, Get, Header, Headers, Logger, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RawBodyRequest } from '@nestjs/common/interfaces';
import { Request } from 'express';
import Stripe from 'stripe';
import { PayoutsService } from './payouts.service';

@Controller()
export class StripeWebhookController {
  private readonly log = new Logger(StripeWebhookController.name);
  private stripe: Stripe | null;

  constructor(
    private readonly config: ConfigService,
    private readonly payouts: PayoutsService,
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
    const event = this.stripe.webhooks.constructEvent(raw, signature, secret);
    this.log.log(`Stripe event ${event.type}`);
    if (event.type === 'account.updated') {
      const account = event.data.object as Stripe.Account;
      await this.payouts.handleAccountUpdated(
        account.id,
        account.requirements?.currently_due ?? [],
        account.requirements?.past_due ?? [],
      );
    }
    return { ok: true };
  }
}
