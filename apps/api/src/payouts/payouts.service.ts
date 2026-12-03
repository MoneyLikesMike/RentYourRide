import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Stripe from 'stripe';
import { Repository } from 'typeorm';
import { emailTypoUserMessage } from '../common/email-domain-typos';
import { ListingEntity } from '../entities/listing.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { customAccountCreateParams, externalAccount, payoutBusinessUrl, representativeParams, PRODUCT_DESCRIPTION, RENTAL_MCC } from './custom-account';
import { PayoutSetupDto } from './payout-setup.dto';
import { requirementRows } from './payout-requirements';

@Injectable()
export class PayoutsService {
  private stripe: Stripe | null;

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    private readonly notifications: NotificationsService,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = key ? new Stripe(key) : null;
  }

  async createOnboardingLink(userId: string, refreshUrl: string, returnUrl: string) {
    if (!this.stripe) {
      return {
        url: 'https://dashboard.stripe.com/test/connect/accounts/overview',
      };
    }
    const user = await this.users.requireById(userId);
    let accountId = user.stripeConnectAccountId;
    if (!accountId) {
      const acct = await this.stripe.accounts.create({
        type: 'express',
        email: user.email,
        capabilities: {
          transfers: { requested: true },
        },
      });
      accountId = acct.id;
      await this.users.setStripeConnectAccountId(userId, accountId);
    }
    const link = await this.stripe.accountLinks.create({
      account: accountId,
      refresh_url: refreshUrl || 'http://localhost:8081',
      return_url: returnUrl || 'http://localhost:8081',
      type: 'account_onboarding',
    });
    return { url: link.url };
  }

  /**
   * Save the details from our own Get Paid form onto the host's Stripe account.
   * Stripe still owns terms acceptance and any identity documents it decides to
   * ask for, so the caller is handed a link only when something is still due.
   */
  async submitPayoutDetails(userId: string, dto: PayoutSetupDto, ip = '') {
    const typoMsg = emailTypoUserMessage(dto.email);
    if (typoMsg) throw new BadRequestException(typoMsg);

    const user = await this.users.requireById(userId);
    if (!this.stripe) {
      return {
        url: null,
        detailsSubmitted: true,
        payoutsEnabled: false,
        requiresOnboarding: false,
      };
    }

    let accountId = user.stripeConnectAccountId;
    if (accountId) {
      const existing = await this.stripe.accounts.retrieve(accountId);
      if (existing.type === 'express') {
        const link = await this.stripe.accountLinks.create({
          account: accountId,
          refresh_url: dto.refreshUrl || 'https://bedev.rentyourride.ca',
          return_url: dto.returnUrl || 'https://bedev.rentyourride.ca',
          type: existing.details_submitted ? 'account_update' : 'account_onboarding',
        });
        return {
          url: link.url,
          express: true,
          detailsSubmitted: existing.details_submitted === true,
          payoutsEnabled: existing.payouts_enabled === true,
          requiresOnboarding: true,
        };
      }
    }

    const urlInput = { publishedListingId: await this.firstLiveListingId(userId) };
    if (!accountId) {
      const created = await this.stripe.accounts.create(customAccountCreateParams(dto, ip, new Date(), urlInput) as never);
      accountId = created.id;
      await this.users.setStripeConnectAccountId(userId, accountId);
      await this.users.setStripeTos(userId, new Date(), ip);
      const representative = representativeParams(dto);
      if (representative) await this.stripe.accounts.createPerson(accountId, representative as never);
    } else {
      const businessType = dto.businessType === 'company' ? 'company' : 'individual';
      await this.stripe.accounts.update(accountId, {
        email: dto.email,
        business_type: businessType,
        business_profile: { mcc: RENTAL_MCC, product_description: PRODUCT_DESCRIPTION, url: payoutBusinessUrl(urlInput) },
        ...(businessType === 'individual'
          ? { individual: (customAccountCreateParams({ ...dto, tosAccepted: true }, ip, new Date(), urlInput) as { individual?: unknown }).individual }
          : {}),
      } as never);
      try {
        await this.stripe.accounts.createExternalAccount(accountId, {
          external_account: externalAccount(dto),
          default_for_currency: true,
        });
      } catch (err) {
        const stripeError = err as Stripe.errors.StripeError;
        if (stripeError?.code !== 'bank_account_exists') {
          const param = stripeError?.param ?? '';
          if (/account_number|routing_number|external_account/.test(param)) {
            throw new BadRequestException(stripeError?.message || 'Please check your bank details.');
          }
        }
      }
    }

    const acct = await this.stripe.accounts.retrieve(accountId);
    return {
      url: null,
      express: false,
      detailsSubmitted: acct.details_submitted === true,
      payoutsEnabled: acct.payouts_enabled === true,
      requiresOnboarding: false,
      currentlyDue: acct.requirements?.currently_due ?? [],
      eventuallyDue: acct.requirements?.eventually_due ?? [],
    };
  }

  async requirements(userId: string) {
    const user = await this.users.requireById(userId);
    const empty = {
      express: false,
      payoutsEnabled: false,
      currentlyDue: [] as string[],
      pastDue: [] as string[],
      eventuallyDue: [] as string[],
      deadline: null as number | null,
      disabledReason: null as string | null,
      payoutsPaused: false,
      rows: [],
      updateUrl: null as string | null,
      bankLast4: null as string | null,
    };
    if (!user.stripeConnectAccountId || !this.stripe) return empty;
    const acct = await this.stripe.accounts.retrieve(user.stripeConnectAccountId);
    const currentlyDue = acct.requirements?.currently_due ?? [];
    const pastDue = acct.requirements?.past_due ?? [];
    const express = acct.type === 'express';
    const rows = requirementRows(currentlyDue, pastDue);
    let updateUrl: string | null = null;
    const returnToApp = 'https://bedev.rentyourride.ca/v1/payouts/return';
    if (rows.some((row) => row.kind === 'stripe')) {
      const link = await this.stripe.accountLinks.create({
        account: acct.id,
        refresh_url: returnToApp,
        return_url: returnToApp,
        type: acct.details_submitted ? 'account_update' : 'account_onboarding',
      });
      updateUrl = link.url;
    }
    const banks = await this.stripe.accounts.listExternalAccounts(acct.id, { object: 'bank_account', limit: 1 }).catch(() => null);
    const last4 = (banks?.data?.[0] as Stripe.BankAccount | undefined)?.last4 ?? null;
    return {
      express,
      payoutsEnabled: acct.payouts_enabled === true,
      currentlyDue,
      pastDue,
      eventuallyDue: acct.requirements?.eventually_due ?? [],
      deadline: acct.requirements?.current_deadline ?? null,
      disabledReason: acct.requirements?.disabled_reason ?? null,
      payoutsPaused: pastDue.length > 0,
      rows,
      updateUrl,
      bankLast4: last4,
    };
  }

  async submitDocument(userId: string, file: { buffer: Buffer; mimetype?: string; originalname?: string }, side: string) {
    const user = await this.users.requireById(userId);
    if (!this.stripe || !user.stripeConnectAccountId) throw new BadRequestException('Set up payouts first.');
    if (side !== 'front' && side !== 'back' && side !== 'address') {
      throw new BadRequestException('Choose the front, the back, or a proof of address.');
    }
    const uploaded = await this.stripe.files.create({
      purpose: 'identity_document',
      file: {
        data: file.buffer,
        name: file.originalname || 'id.jpg',
        type: file.mimetype || 'image/jpeg',
      },
    });
    const document = side === 'address'
      ? { additional_document: { front: uploaded.id } }
      : { document: { [side]: uploaded.id } };
    await this.stripe.accounts.update(user.stripeConnectAccountId, {
      individual: { verification: document },
    } as never);
    return { ok: true };
  }

  async submitSin(userId: string, sin: string) {
    const digits = (sin || '').replace(/\D/g, '');
    if (digits.length < 9) throw new BadRequestException('Enter the full number.');
    const user = await this.users.requireById(userId);
    if (!this.stripe || !user.stripeConnectAccountId) throw new BadRequestException('Set up payouts first.');
    await this.stripe.accounts.update(user.stripeConnectAccountId, { individual: { id_number: digits } });
    return { ok: true };
  }

  async handleAccountUpdated(accountId: string, currentlyDue: string[], pastDue: string[]) {
    if (!currentlyDue.length && !pastDue.length) return;
    const user = await this.users.findByStripeConnectAccountId(accountId);
    if (!user) return;
    this.notifications.payoutRequirementDue(user);
  }

  /** Point the profile URL at the first live listing, or the homepage when none is live. */
  async refreshBusinessUrl(userId: string) {
    if (!this.stripe) return;
    const user = await this.users.requireById(userId);
    if (!user.stripeConnectAccountId) return;
    const acct = await this.stripe.accounts.retrieve(user.stripeConnectAccountId);
    if (acct.type === 'express') return;
    const url = payoutBusinessUrl({ publishedListingId: await this.firstLiveListingId(userId) });
    await this.stripe.accounts.update(user.stripeConnectAccountId, {
      business_profile: { mcc: RENTAL_MCC, product_description: PRODUCT_DESCRIPTION, url },
    });
  }

  private async firstLiveListingId(userId: string) {
    const row = await this.listings.findOne({
      where: { hostUserId: userId, published: true },
      order: { createdAt: 'ASC' },
    });
    return row?.id;
  }

  async accountStatus(userId: string) {
    const user = await this.users.requireById(userId);
    if (!user.stripeConnectAccountId || !this.stripe) {
      return {
        onboarded: !!user.stripeConnectAccountId && !this.stripe,
        detailsSubmitted: !!user.stripeConnectAccountId && !this.stripe,
      };
    }
    const acct = await this.stripe.accounts.retrieve(user.stripeConnectAccountId);
    const payoutLabel = await this.payoutDestinationLabel(user.stripeConnectAccountId);
    return {
      onboarded: acct.details_submitted === true,
      detailsSubmitted: acct.details_submitted === true,
      payoutsEnabled: acct.payouts_enabled === true,
      payoutLabel,
    };
  }

  private async payoutDestinationLabel(accountId: string): Promise<string | null> {
    if (!this.stripe) return null;
    try {
      const banks = await this.stripe.accounts.listExternalAccounts(accountId, { object: 'bank_account', limit: 1 });
      const bank = banks.data[0] as Stripe.BankAccount | undefined;
      if (bank?.last4) return `bank ending ${bank.last4}`;
      const cards = await this.stripe.accounts.listExternalAccounts(accountId, { object: 'card', limit: 1 });
      const card = cards.data[0] as Stripe.Card | undefined;
      if (card?.last4) {
        const brand = card.brand ? `${card.brand.charAt(0).toUpperCase()}${card.brand.slice(1)}` : 'Card';
        return `${brand} ending ${card.last4}`;
      }
    } catch {
      return null;
    }
    return null;
  }

  async summary(userId: string) {
    await this.users.requireById(userId);
    if (!this.stripe) {
      return { pendingAmount: 0, currency: 'cad', payouts: [] };
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeConnectAccountId) {
      return { pendingAmount: 0, currency: 'cad', payouts: [] };
    }
    const accountId = user.stripeConnectAccountId;
    const [balance, payoutList, banks] = await Promise.all([
      this.stripe.balance.retrieve({ stripeAccount: accountId }),
      this.stripe.payouts.list({ limit: 20 }, { stripeAccount: accountId }).catch(() => null),
      this.stripe.accounts
        .listExternalAccounts(accountId, { object: 'bank_account', limit: 1 })
        .catch(() => null),
    ]);
    const pending =
      balance.pending?.find((b) => b.currency === 'cad')?.amount
      ?? balance.pending?.[0]?.amount
      ?? 0;
    const bankLast4 = (banks?.data?.[0] as Stripe.BankAccount | undefined)?.last4 ?? null;
    const payouts = (payoutList?.data ?? []).map((payout) => ({
      id: payout.id,
      date: new Date(payout.created * 1000).toISOString(),
      amount: (payout.amount || 0) / 100,
      currency: (payout.currency || 'cad').toLowerCase(),
      bankLast4: bankLast4,
      status: payout.status || 'pending',
    }));
    return {
      pendingAmount: pending / 100,
      currency: (balance.pending?.find((b) => b.currency === 'cad')?.currency
        || balance.pending?.[0]?.currency
        || 'cad').toLowerCase(),
      payouts,
    };
  }
}
