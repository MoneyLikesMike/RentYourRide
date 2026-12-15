import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Stripe from 'stripe';
import { DataSource, In, Repository } from 'typeorm';
import { emailTypoUserMessage } from '../common/email-domain-typos';
import { BookingEntity } from '../entities/booking.entity';
import { ListingEntity } from '../entities/listing.entity';
import { countedHostCents, hostEarningsForPricing, hostNetCentsForPricing } from '../bookings/host-earnings';
import { TRIP_IN_PROGRESS_STATUSES, breakdownHoldOpen, hostPayoutPartLabel, type StoredHostPayoutPart } from '../bookings/host-payout-schedule';
import { listingTimeZone, ymdInZone } from '../bookings/booking-time';
import {
  bookingIdFromDescription,
  bookingIdFromTransfer,
  canCreateManualPayout,
  earningsByMonth,
  guestFirstName,
  mapWithCap,
  payoutScheduleUpdate,
  statementMonths,
  statementYear,
  titleCaseBankName,
  transferIdFromPayment,
  transferLooksLikeAfterTrip,
  type PayoutCredit,
  type PayoutInterval,
} from './payout-dashboard';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { customAccountCreateParams, externalAccount, payoutBusinessUrl, representativeParams, PRODUCT_DESCRIPTION, RENTAL_MCC } from './custom-account';
import { statementPdf } from './statement-pdf';
import { PayoutSetupDto } from './payout-setup.dto';
import { requirementRows } from './payout-requirements';

const WAITING_TRIP_TTL_MS = 3 * 60 * 1000;

@Injectable()
export class PayoutsService {
  private stripe: Stripe | null;
  private readonly waitingTripCache = new Map<string, { at: number; count: number }>();

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    private readonly notifications: NotificationsService,
    private readonly dataSource: DataSource,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = key ? new Stripe(key) : null;
  }

  /**
   * Stripe account link for an **existing** Connect account only (Express update /
   * finish). Never creates an account — new hosts must use POST /connect/setup
   * (Custom + tos_acceptance).
   */
  async createOnboardingLink(userId: string, refreshUrl: string, returnUrl: string) {
    const user = await this.users.requireById(userId);
    const accountId = user.stripeConnectAccountId;
    if (!accountId) {
      throw new ConflictException({
        code: 'USE_PAYOUT_SETUP_FORM',
        message:
          'Finish payout setup with the Get Paid form. New host accounts are Custom.',
      });
    }
    if (!this.stripe) {
      return {
        url: 'https://dashboard.stripe.com/test/connect/accounts/overview',
      };
    }
    const acct = await this.stripe.accounts.retrieve(accountId);
    const link = await this.stripe.accountLinks.create({
      account: accountId,
      refresh_url: refreshUrl || 'http://localhost:8081',
      return_url: returnUrl || 'http://localhost:8081',
      type: acct.details_submitted ? 'account_update' : 'account_onboarding',
    });
    return { url: link.url, express: acct.type === 'express' };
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

    // Serialize create/setup per user so a double-click cannot open two Custom accounts.
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1::text))', [
        `payout:setup:${userId}`,
      ]);

      const locked = await this.users.requireById(userId);
      let accountId = locked.stripeConnectAccountId;

      if (accountId) {
        const existing = await this.stripe!.accounts.retrieve(accountId);
        if (existing.type === 'express') {
          const link = await this.stripe!.accountLinks.create({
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
        const created = await this.stripe!.accounts.create(
          customAccountCreateParams(dto, ip, new Date(), urlInput) as never,
          { idempotencyKey: `connect-setup:${userId}` },
        );
        accountId = created.id;
        await this.users.setStripeConnectAccountId(userId, accountId);
        await this.users.setStripeTos(userId, new Date(), ip);
        const representative = representativeParams(dto);
        if (representative) await this.stripe!.accounts.createPerson(accountId, representative as never);
      } else {
        const businessType = dto.businessType === 'company' ? 'company' : 'individual';
        await this.stripe!.accounts.update(accountId, {
          email: dto.email,
          business_type: businessType,
          business_profile: { mcc: RENTAL_MCC, product_description: PRODUCT_DESCRIPTION, url: payoutBusinessUrl(urlInput) },
          ...(businessType === 'individual'
            ? { individual: (customAccountCreateParams({ ...dto, tosAccepted: true }, ip, new Date(), urlInput) as { individual?: unknown }).individual }
            : {}),
        } as never);
        try {
          await this.stripe!.accounts.createExternalAccount(accountId, {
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

      const acct = await this.stripe!.accounts.retrieve(accountId);
      return {
        url: null,
        express: false,
        detailsSubmitted: acct.details_submitted === true,
        payoutsEnabled: acct.payouts_enabled === true,
        requiresOnboarding: false,
        currentlyDue: acct.requirements?.currently_due ?? [],
        eventuallyDue: acct.requirements?.eventually_due ?? [],
      };
    });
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
        express: false,
        hasAccount: !!user.stripeConnectAccountId,
      };
    }
    const acct = await this.stripe.accounts.retrieve(user.stripeConnectAccountId);
    const payoutLabel = await this.payoutDestinationLabel(user.stripeConnectAccountId);
    return {
      onboarded: acct.details_submitted === true,
      detailsSubmitted: acct.details_submitted === true,
      payoutsEnabled: acct.payouts_enabled === true,
      payoutLabel,
      express: acct.type === 'express',
      hasAccount: true,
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
    const user = await this.users.requireById(userId);
    const earningRows = await this.hostEarningRows(userId);
    const months = this.chartMonths(earningRows);
    const statements = this.statementPayload(earningRows);
    const details = {
      kind: 'individual' as 'individual' | 'company',
      name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || 'Host',
    };
    const empty = {
      pendingAmount: 0,
      availableAmount: 0,
      currency: 'cad',
      payoutsEnabled: false,
      schedule: 'daily' as PayoutInterval,
      bank: null as { name: string; last4: string } | null,
      failed: null as { id: string; amount: number; message: string; last4: string | null; sendsOnSchedule: boolean } | null,
      pendingTrips: 0,
      paidThisYear: 0,
      paidTripsThisYear: 0,
      months,
      payouts: [] as Record<string, unknown>[],
      setupRows: [] as { key: string; label: string; detail: string; done: boolean }[],
      deadline: null as number | null,
      gstLast3: user.gstLast3,
      details,
      statements,
      hasAccount: false,
      requirementsDue: false,
      earnedNet: months.reduce((sum, month) => sum + month.amount, 0),
      waitingAmount: 0,
    };
    if (!this.stripe || !user.stripeConnectAccountId) return empty;
    const accountId = user.stripeConnectAccountId;
    const [balance, payoutList, banks, account, pendingTrips] = await Promise.all([
      this.stripe.balance.retrieve({ stripeAccount: accountId }),
      this.stripe.payouts.list({ limit: 20 }, { stripeAccount: accountId }).catch(() => null),
      this.stripe.accounts.listExternalAccounts(accountId, { object: 'bank_account', limit: 1 }).catch(() => null),
      this.stripe.accounts.retrieve(accountId).catch(() => null),
      this.waitingTripCount(accountId),
    ]);
    const cad = (rows?: Stripe.Balance.Available[]) =>
      rows?.find((b) => b.currency === 'cad')?.amount ?? rows?.[0]?.amount ?? 0;
    const bank = banks?.data?.[0] as Stripe.BankAccount | undefined;
    const interval = account?.settings?.payouts?.schedule?.interval;
    const schedule = interval === 'weekly' ? 'weekly' : 'daily';
    const sendsOnSchedule = !canCreateManualPayout(interval);
    const year = new Date().getFullYear();
    const payouts = (payoutList?.data ?? []).map((payout) => ({
      id: payout.id,
      date: new Date(payout.created * 1000).toISOString(),
      arrivalDate: payout.arrival_date ? new Date(payout.arrival_date * 1000).toISOString() : null,
      amount: (payout.amount || 0) / 100,
      currency: (payout.currency || 'cad').toLowerCase(),
      bankLast4: bank?.last4 ?? null,
      status: payout.status || 'pending',
      failureMessage: payout.failure_message || null,
    }));
    const latest = payouts[0] ?? null;
    const failed = latest?.status === 'failed' ? latest : null;
    const weekParts = await this.sentWeekParts(userId);
    // Enrich recent Stripe payouts with guest names for the dashboard list.
    // Skip week-* rows here — those are internal transfers, not bank payouts.
    const recentStripe = payouts.slice(0, 8);
    const enriched = await mapWithCap(recentStripe, 3, async (payout) => {
      try {
        const built = await this.tripsInPayout(accountId, payout.id);
        const guests = [
          ...new Set(
            built.trips
              .map((trip) => String(trip.guest || '').trim())
              .filter(Boolean),
          ),
        ];
        const tripCount = built.trips.length;
        const label = guests.length
          ? `${guests.join(', ')} · ${tripCount} trip${tripCount === 1 ? '' : 's'}`
          : payout.bankLast4
            ? `Ending ${payout.bankLast4}`
            : 'Payout';
        return { ...payout, guests, tripCount, label };
      } catch {
        return {
          ...payout,
          guests: [] as string[],
          tripCount: 0,
          label: payout.bankLast4 ? `Ending ${payout.bankLast4}` : 'Payout',
        };
      }
    });
    const enrichedById = new Map(enriched.map((row) => [row.id, row]));
    const stripeListed = payouts.map((payout) => enrichedById.get(payout.id) ?? {
      ...payout,
      guests: [] as string[],
      tripCount: 0,
      label: payout.bankLast4 ? `Ending ${payout.bankLast4}` : 'Payout',
    });
    // Week parts stay available for trip screens but are not bank payouts.
    const listed = [...stripeListed, ...weekParts].sort((a, b) => Date.parse(String(b.date)) - Date.parse(String(a.date)));
    const paidThisYear = payouts
      .filter((payout) => payout.status === 'paid' && new Date(String(payout.date)).getFullYear() === year)
      .reduce((sum, payout) => sum + Number(payout.amount || 0), 0);
    const due = [
      ...(account?.requirements?.currently_due ?? []),
      ...(account?.requirements?.past_due ?? []),
    ];
    const idNeeded = due.some((field) => /verification\.document|proof_of_liveness/.test(field));
    const detailsDone = account?.details_submitted === true || !!user.firstName;
    const businessType = account?.business_type === 'company' ? 'company' : 'individual';
    const companyName = account?.company?.name?.trim();
    return {
      ...empty,
      details: {
        kind: businessType,
        name: businessType === 'company' && companyName ? companyName : details.name,
      },
      pendingAmount: cad(balance.pending) / 100,
      availableAmount: cad(balance.available) / 100,
      currency: 'cad',
      hasAccount: true,
      payoutsEnabled: account?.payouts_enabled === true,
      schedule,
      bank: bank?.last4 ? { name: titleCaseBankName(bank.bank_name), last4: bank.last4 } : null,
      failed: failed
        ? {
            id: failed.id,
            amount: failed.amount,
            message: failed.failureMessage || 'Your bank sent this payout back.',
            last4: bank?.last4 ?? null,
            sendsOnSchedule,
          }
        : null,
      pendingTrips,
      paidThisYear,
      earnedNet: Math.round(months.reduce((sum, month) => sum + month.amount, 0) * 100) / 100,
      waitingAmount: Math.max(0, Math.round((months.reduce((sum, month) => sum + month.amount, 0) - paidThisYear) * 100) / 100),
      requirementsDue: due.length > 0,
      paidTripsThisYear: months.reduce((sum, month) => sum + month.trips, 0),
      payouts: listed,
      setupRows: [
        { key: 'details', label: 'Your details', detail: 'Name, birthday, address', done: detailsDone },
        { key: 'bank', label: 'Bank account', detail: bank?.last4 ? `${titleCaseBankName(bank.bank_name)} · ending ${bank.last4}` : 'Where earnings are sent', done: !!bank?.last4 },
        { key: 'id', label: 'Photo of your ID', detail: 'Stripe needs it before sending money · 2 min', done: !idNeeded && account?.payouts_enabled === true },
      ],
      deadline: account?.requirements?.current_deadline ?? null,
    };
  }

  async setSchedule(userId: string, interval: PayoutInterval) {
    const user = await this.users.requireById(userId);
    if (!this.stripe || !user.stripeConnectAccountId) {
      throw new BadRequestException('Set up payouts first.');
    }
    await this.stripe.accounts.update(user.stripeConnectAccountId, {
      settings: { payouts: { schedule: payoutScheduleUpdate(interval) } },
    });
    return { schedule: interval };
  }

  async replaceBank(
    userId: string,
    body: { transitNumber?: string; institutionNumber?: string; accountNumber?: string },
  ) {
    const user = await this.users.requireById(userId);
    if (!this.stripe || !user.stripeConnectAccountId) {
      throw new BadRequestException('Set up payouts first.');
    }
    const transit = (body.transitNumber || '').replace(/\D/g, '');
    const institution = (body.institutionNumber || '').replace(/\D/g, '');
    const account = (body.accountNumber || '').replace(/\D/g, '');
    if (transit.length !== 5 || institution.length !== 3 || account.length < 7) {
      throw new BadRequestException('Check the transit, institution, and account numbers.');
    }
    await this.stripe.accounts.createExternalAccount(user.stripeConnectAccountId, {
      external_account: {
        object: 'bank_account',
        country: 'CA',
        currency: 'cad',
        routing_number: `${transit}${institution}`,
        account_number: account,
        account_holder_name: `${user.firstName || ''} ${user.lastName || ''}`.trim() || undefined,
        account_holder_type: 'individual',
      },
      default_for_currency: true,
    });
    const replay = await this.replayReturnedPayout(user.stripeConnectAccountId);
    return { ok: true, last4: account.slice(-4), ...replay };
  }

  async saveGst(userId: string, gst: string) {
    const digits = (gst || '').replace(/\D/g, '');
    if (digits.length < 9) throw new BadRequestException('Enter the full GST/HST number.');
    return this.users.setGstLast3(userId, digits.slice(-3));
  }

  async payoutDetail(userId: string, payoutId: string) {
    if (payoutId.startsWith('week-')) return this.weekPartDetail(userId, payoutId);
    const user = await this.users.requireById(userId);
    if (!this.stripe || !user.stripeConnectAccountId) {
      throw new BadRequestException('Set up payouts first.');
    }
    const accountId = user.stripeConnectAccountId;
    const payout = await this.stripe.payouts.retrieve(payoutId, { stripeAccount: accountId });
    const banks = await this.stripe.accounts
      .listExternalAccounts(accountId, { object: 'bank_account', limit: 1 })
      .catch(() => null);
    const bank = banks?.data?.[0] as Stripe.BankAccount | undefined;
    const built = await this.tripsInPayout(accountId, payoutId);
    const amountCents = payout.amount || 0;
    const tripCents = built.trips.reduce((sum, trip) => sum + Math.round(trip.earned * 100), 0);
    let otherCents = built.otherCents;
    const gap = amountCents - tripCents - otherCents;
    if (gap !== 0) otherCents += gap;
    const tripEnds = built.trips
      .map((trip) => Number(trip.end))
      .filter((ms) => Number.isFinite(ms) && ms > 0);
    const endedAt = tripEnds.length ? Math.max(...tripEnds) : null;
    const sentAt = payout.created ? payout.created * 1000 : null;
    const arrivedAt =
      payout.status === 'paid' && payout.arrival_date
        ? payout.arrival_date * 1000
        : null;
    return {
      id: payout.id,
      amount: amountCents / 100,
      status: payout.status,
      failureMessage: payout.failure_message || null,
      created: new Date(payout.created * 1000).toISOString(),
      arrivalDate: payout.arrival_date ? new Date(payout.arrival_date * 1000).toISOString() : null,
      bankName: titleCaseBankName(bank?.bank_name),
      bankLast4: bank?.last4 || null,
      trips: built.trips,
      otherAdjustments: otherCents / 100,
      total: amountCents / 100,
      endedAt,
      sentAt,
      arrivedAt,
    };
  }

  private chartMonths(rows: Awaited<ReturnType<PayoutsService['hostEarningRows']>>) {
    return earningsByMonth(rows, new Date(), 'America/Winnipeg').map((month) => ({
      key: month.key,
      label: month.label,
      // Calendar month 1–12 so Your rides can match the chart’s current bucket.
      year: month.year,
      month: month.month + 1,
      amount: month.amountCents / 100,
      trips: month.trips,
      current: month.current,
    }));
  }

  private statementPayload(rows: Awaited<ReturnType<PayoutsService['hostEarningRows']>>) {
    const year = statementYear();
    return {
      year,
      yearlyLabel: `${year} earnings summary`,
      yearlyDetail: 'Ready by Jan 31',
      months: statementMonths(rows).map((month) => ({
        year: month.year,
        month: month.month,
        label: month.label,
        trips: month.trips,
        amount: month.amountCents / 100,
      })),
    };
  }

  private async sentWeekParts(userId: string) {
    const rows = await this.bookings.find({ where: { hostUserId: userId } });
    const out: {
      id: string;
      date: string;
      arrivalDate: null;
      amount: number;
      currency: string;
      bankLast4: null;
      status: string;
      failureMessage: null;
      label: string;
    }[] = [];
    for (const row of rows) {
      const parts = (row.lifecycle as { hostPayoutParts?: { transferId?: string | null; kind?: string; week?: number; weeks?: number; amountCents?: number; sentAt?: number | null }[] } | null)?.hostPayoutParts;
      if (!Array.isArray(parts)) continue;
      parts.forEach((part) => {
        if (!part.transferId || part.kind !== 'week') return;
        out.push({
          id: `week-${row.id}-${part.week}`,
          date: new Date(part.sentAt || Date.now()).toISOString(),
          arrivalDate: null,
          amount: (part.amountCents || 0) / 100,
          currency: 'cad',
          bankLast4: null,
          status: 'balance',
          failureMessage: null,
          label: `Week ${part.week} of ${part.weeks}`,
        });
      });
    }
    return out;
  }

  private async hostEarningRows(userId: string) {
    const rows = await this.bookings.find({
      where: { hostUserId: userId, status: In(['completed', 'no_show', 'cancelled', ...TRIP_IN_PROGRESS_STATUSES]) },
      relations: ['guest'],
      order: { createdAt: 'ASC' },
    });
    const out: {
      endMs: number;
      startMs: number;
      hostNetCents: number;
      timeZone: string;
      guest: string;
      ride: string;
    }[] = [];
    const seenTripCharges = new Set<string>();
    for (const row of rows) {
      const dates = (row.bookingDates || {}) as { start?: number; end?: number };
      const snap = (row.listingSnapshot || {}) as { timeZone?: string; year?: number; make?: string; model?: string };
      const timeZone = snap.timeZone || 'America/Winnipeg';
      const guest = (row.guest?.firstName || 'Guest').trim() || 'Guest';
      const ride = [snap.year, snap.make, snap.model].filter(Boolean).join(' ') || 'Ride';
      const status = String(row.status || '').toLowerCase();
      const life = (row.lifecycle ?? {}) as Record<string, unknown>;
      if (['completed', 'no_show', 'cancelled'].includes(status)) {
        let cents = countedHostCents({
          status: row.status,
          pricing: row.pricing as Record<string, unknown>,
          bookingDates: row.bookingDates as { start?: number; end?: number },
          lifecycle: life,
        });
        if (status === 'cancelled') {
          const late = (life.lateCancel ?? {}) as { stripeChargeId?: string | null; paymentIntentId?: string | null };
          if (!late.stripeChargeId && !late.paymentIntentId && !(life.hostTransferId as string | undefined)) cents = 0;
        }
        if (status === 'completed') {
          const parts = Array.isArray((life.hostPayoutParts as StoredHostPayoutPart[] | undefined)) ? life.hostPayoutParts as StoredHostPayoutPart[] : [];
          const finalSent = parts.some((part) => part.kind === 'final' && !!part.transferId);
          if (breakdownHoldOpen(life.breakdownHold as Parameters<typeof breakdownHoldOpen>[0], Date.now()) && !life.hostTransferId && !finalSent) {
            cents = 0;
          } else {
            const chargeId = String(life.stripeChargeId || '');
            const duplicateBase = chargeId && seenTripCharges.has(chargeId);
            const base = duplicateBase ? 0 : hostNetCentsForPricing(row.pricing as Record<string, unknown>);
            const afterTrip = cents > 0 ? Math.max(0, cents - hostNetCentsForPricing(row.pricing as Record<string, unknown>)) : 0;
            cents = base + afterTrip;
            if (chargeId) seenTripCharges.add(chargeId);
          }
        }
        const endMs = Number(dates.end);
        if (cents > 0 && Number.isFinite(endMs)) {
          out.push({
            endMs,
            startMs: Number(dates.start) || endMs,
            hostNetCents: cents,
            timeZone,
            guest,
            ride,
          });
        }
        continue;
      }
      const parts = (row.lifecycle as { hostPayoutParts?: StoredHostPayoutPart[] } | null)?.hostPayoutParts;
      if (!Array.isArray(parts)) continue;
      parts.forEach((part) => {
        const sentAt = Number(part.sentAt);
        if (part.kind !== 'week' || !part.transferId || !(part.amountCents > 0) || !Number.isFinite(sentAt)) return;
        out.push({
          endMs: sentAt,
          startMs: Number(part.blockStart) || sentAt,
          hostNetCents: Math.round(part.amountCents),
          timeZone,
          guest,
          ride,
        });
      });
    }
    return out;
  }

  async statementFile(userId: string, year: number, month: number) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      throw new BadRequestException('Choose a month.');
    }
    const rows = await this.hostEarningRows(userId);
    const inMonth = rows.filter((row) => {
      const ymd = ymdInZone(row.endMs, row.timeZone);
      return ymd.startsWith(`${year}-${String(month).padStart(2, '0')}`);
    });
    const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const title = `${names[month - 1]} ${year}`;
    const total = inMonth.reduce((sum, row) => sum + row.hostNetCents, 0) / 100;
    const lines = [
      'Rent Your Ride',
      `${title} statement`,
      `${inMonth.length} trip${inMonth.length === 1 ? '' : 's'} · $${total.toFixed(2)}`,
      '',
      ...inMonth.map((row) => {
        const when = ymdInZone(row.endMs, row.timeZone);
        return `${when} · ${row.guest} · ${row.ride} · $${(row.hostNetCents / 100).toFixed(2)}`;
      }),
    ];
    if (!inMonth.length) lines.push('No trips this month.');
    const pdf = statementPdf(lines);
    return {
      filename: `rent-your-ride-${year}-${String(month).padStart(2, '0')}.pdf`,
      text: lines.join('\n'),
      pdfBase64: pdf.toString('base64'),
    };
  }

  private async tripsInPayout(accountId: string, payoutId: string) {
    if (!this.stripe) return { trips: [], otherCents: 0 };
    const txns = await this.stripe.balanceTransactions
      .list({ payout: payoutId, limit: 100 }, { stripeAccount: accountId })
      .catch(() => null);
    const payments = (txns?.data ?? []).filter((txn) => txn.type !== 'payout');
    const credits = await mapWithCap(payments, 5, async (txn) => {
      const source = typeof txn.source === 'string' ? txn.source : txn.source?.id;
      if (!source) return { bookingId: null, cents: txn.net, kind: 'other' as const, transferId: null };
      return this.creditForBalanceSource(accountId, source, txn.net);
    });
    const ids = [...new Set(credits.map((credit) => credit.bookingId).filter((id): id is string => !!id))];
    const rows = ids.length
      ? await this.bookings.find({ where: { id: In(ids) }, relations: ['guest'] })
      : [];
    const byId = new Map(rows.map((row) => [row.id, row]));
    const buckets = new Map<string, {
      booking: BookingEntity;
      tripCents: number;
      afterCents: number;
      part: StoredHostPayoutPart | null;
    }>();
    let otherCents = 0;
    for (const credit of credits) {
      if (!credit.bookingId || credit.kind === 'other') {
        otherCents += credit.cents;
        continue;
      }
      const booking = byId.get(credit.bookingId);
      if (!booking) {
        otherCents += credit.cents;
        continue;
      }
      const part = credit.transferId ? payoutPartForTransfer(booking, credit.transferId) : null;
      const key = part ? `${booking.id}:${part.n}` : `${booking.id}:${credit.kind}`;
      const bucket = buckets.get(key) ?? { booking, tripCents: 0, afterCents: 0, part };
      if (credit.kind === 'after') bucket.afterCents += credit.cents;
      else bucket.tripCents += credit.cents;
      buckets.set(key, bucket);
    }
    const trips = [...buckets.values()].map((bucket) => this.tripBreakdown(bucket.booking, bucket));
    return { trips, otherCents };
  }

  /** Trips whose earnings are still pending in the balance. Cached for a few minutes. */
  private async waitingTripCount(accountId: string): Promise<number> {
    const cached = this.waitingTripCache.get(accountId);
    if (cached && Date.now() - cached.at < WAITING_TRIP_TTL_MS) return cached.count;
    const count = await this.countWaitingTrips(accountId);
    this.waitingTripCache.set(accountId, { at: Date.now(), count });
    return count;
  }

  private async countWaitingTrips(accountId: string): Promise<number> {
    if (!this.stripe) return 0;
    const txns = await this.stripe.balanceTransactions
      .list({ limit: 100 }, { stripeAccount: accountId })
      .catch(() => null);
    const pending = (txns?.data ?? [])
      .filter((txn) => txn.status === 'pending' && txn.amount > 0)
      .slice(0, 40);
    const credits = await mapWithCap(pending, 5, async (txn) => {
      const source = typeof txn.source === 'string' ? txn.source : txn.source?.id;
      if (!source) return { bookingId: null, cents: txn.net, kind: 'other' as const };
      return this.creditForBalanceSource(accountId, source, txn.net);
    });
    return new Set(credits.map((credit) => credit.bookingId).filter((id): id is string => !!id)).size;
  }

  private async creditForBalanceSource(
    accountId: string,
    sourceId: string,
    cents: number,
  ): Promise<PayoutCredit & { transferId: string | null }> {
    const transferId = sourceId.startsWith('tr_')
      ? sourceId
      : sourceId.startsWith('py_')
        ? await this.transferIdForDestinationPayment(accountId, sourceId)
        : null;
    if (!transferId || !this.stripe) return { bookingId: null, cents, kind: 'other', transferId: null };
    const transfer = await this.stripe.transfers.retrieve(transferId).catch(() => null);
    const after = transferLooksLikeAfterTrip(transfer?.description);
    const bookingId = bookingIdFromTransfer(transfer, null)
      || bookingIdFromDescription(transfer?.description)
      || await this.bookingIdForTransferRecord(transferId, after);
    if (!bookingId) return { bookingId: null, cents, kind: 'other', transferId };
    return { bookingId, cents, kind: after ? 'after' : 'trip', transferId };
  }

  private async transferIdForDestinationPayment(accountId: string, paymentId: string): Promise<string | null> {
    if (!this.stripe) return null;
    const charge = await this.stripe.charges
      .retrieve(paymentId, { stripeAccount: accountId })
      .catch(() => null);
    return transferIdFromPayment(charge?.source_transfer);
  }

  /** Host transfer, or the after-trip transfer when the description has no booking id. */
  private async bookingIdForTransferRecord(transferId: string, preferAfter: boolean): Promise<string | null> {
    const rows = await this.bookings
      .createQueryBuilder('booking')
      .where(`booking.lifecycle->>'hostTransferId' = :transferId`, { transferId })
      .orWhere(`booking.lifecycle->'afterTripCharges'->>'transferId' = :transferId`, { transferId })
      .getMany();
    const after = rows.find((row) => {
      const charges = (row.lifecycle as { afterTripCharges?: { transferId?: string } } | null)?.afterTripCharges;
      return charges?.transferId === transferId;
    });
    const host = rows.find((row) => {
      const life = row.lifecycle as { hostTransferId?: string } | null;
      return life?.hostTransferId === transferId;
    });
    if (preferAfter && after) return after.id;
    return host?.id ?? after?.id ?? null;
  }

  private tripBreakdown(
    booking: BookingEntity,
    part: { tripCents: number; afterCents: number; part: StoredHostPayoutPart | null },
  ) {
    const earnings = hostEarningsForPricing(booking.pricing);
    const snapshot = booking.listingSnapshot || {};
    const title = String(snapshot.title || snapshot.vehicleTitle || 'Ride');
    const start = part.part?.blockStart ?? Number(booking.bookingDates?.start);
    const end = part.part?.blockEnd ?? Number(booking.bookingDates?.end);
    const bookedDays = Math.max(1, Number((booking.pricing as { tripDays?: number } | null)?.tripDays) || 1);
    const stored = part.part && part.part.weeks > 1 ? part.part : null;
    const weekSlice = part.part?.kind === 'week' ? part.part : null;
    const spanDays = weekSlice
      ? Math.max(1, Math.round((Number(weekSlice.blockEnd) - Number(weekSlice.blockStart)) / (24 * 60 * 60 * 1000)) || Math.min(7, bookedDays))
      : bookedDays;
    const dailyCents = earnings.dailyRateTotalCents / bookedDays;
    const earnedCents = weekSlice ? weekSlice.amountCents : part.tripCents + part.afterCents;
    const feeCents = weekSlice
      ? Math.max(0, Math.round(dailyCents * spanDays) - weekSlice.amountCents)
      : earnings.serviceFeeCents;
    // Partial trip transfer (common for extensions) — still show rate × days + fee.
    const isExtension =
      !weekSlice &&
      !stored &&
      part.afterCents === 0 &&
      part.tripCents > 0 &&
      part.tripCents !== earnings.hostNetCents;
    const extensionDays = isExtension
      ? Math.max(1, Math.round(part.tripCents / Math.max(1, dailyCents - Math.round(dailyCents * 0.25))))
      : spanDays;
    const extensionFee = isExtension
      ? Math.max(0, Math.round(dailyCents * extensionDays) - part.tripCents)
      : feeCents;
    return {
      id: stored ? `${booking.id}:${stored.n}` : booking.id,
      title,
      guest: guestFirstName(booking.guest, snapshot),
      partLabel: stored
        ? hostPayoutPartLabel(stored, listingTimeZone(snapshot))
        : isExtension
          ? 'Trip extension'
          : null,
      start: weekSlice ? weekSlice.blockStart : start,
      end: weekSlice ? weekSlice.blockEnd : end,
      days: isExtension ? extensionDays : spanDays,
      daily: dailyCents / 100,
      fee: (isExtension ? extensionFee : feeCents) / 100,
      serviceFeeRate: earnings.serviceFeeRate,
      extras: weekSlice || isExtension ? 0 : earnings.extrasTotalCents / 100,
      delivery: weekSlice || isExtension ? 0 : earnings.deliveryFeeCents / 100,
      afterTrip: part.afterCents / 100,
      breakdown:
        weekSlice || isExtension
          ? true
          : !stored && part.tripCents > 0 && part.tripCents === earnings.hostNetCents,
      earned: earnedCents / 100,
    };
  }

  /** A weekly transfer is not a Stripe payout. Build the same detail the trip screen shows. */
  private async weekPartDetail(userId: string, payoutId: string) {
    const match = /^week-(.+)-(\d+)$/.exec(payoutId);
    if (!match) throw new BadRequestException('Unknown payout.');
    const booking = await this.bookings.findOne({
      where: { id: match[1], hostUserId: userId },
      relations: ['guest'],
    });
    const week = Number(match[2]);
    const parts = (booking?.lifecycle as { hostPayoutParts?: StoredHostPayoutPart[] } | null)?.hostPayoutParts;
    const part = Array.isArray(parts) ? parts.find((row) => row.kind === 'week' && row.week === week) : undefined;
    if (!booking || !part) throw new BadRequestException('Unknown payout.');
    const trip = this.tripBreakdown(booking, { tripCents: part.amountCents, afterCents: 0, part });
    return {
      id: payoutId,
      amount: (part.amountCents || 0) / 100,
      status: 'pending',
      failureMessage: null,
      created: part.sentAt ? new Date(part.sentAt).toISOString() : null,
      arrivalDate: null,
      bankName: '',
      bankLast4: null,
      trips: [trip],
      otherAdjustments: 0,
      total: (part.amountCents || 0) / 100,
      endedAt: part.blockEnd,
      sentAt: part.sentAt,
      arrivedAt: null,
    };
  }

  /**
   * After a replacement bank is saved, send a returned payout again.
   * Only when the newest payout failed. Automatic schedules reject a
   * hand-made payout, so those wait for the next scheduled one.
   */
  private async replayReturnedPayout(accountId: string): Promise<{ resent: boolean; scheduled: boolean }> {
    const skip = { resent: false, scheduled: false };
    if (!this.stripe) return skip;
    const recent = await this.stripe.payouts
      .list({ limit: 1 }, { stripeAccount: accountId })
      .catch(() => null);
    const latest = recent?.data?.[0];
    if (!latest || latest.status !== 'failed') return skip;
    const account = await this.stripe.accounts.retrieve(accountId);
    if (!canCreateManualPayout(account.settings?.payouts?.schedule?.interval)) {
      return { resent: false, scheduled: true };
    }
    const balance = await this.stripe.balance.retrieve({ stripeAccount: accountId });
    const available =
      balance.available.find((row) => row.currency === 'cad')?.amount
      ?? balance.available[0]?.amount
      ?? 0;
    if (available < 100) return skip;
    await this.stripe.payouts.create(
      { amount: available, currency: 'cad' },
      { stripeAccount: accountId, idempotencyKey: `replay-${latest.id}` },
    );
    return { resent: true, scheduled: false };
  }
}

function payoutPartForTransfer(booking: BookingEntity, transferId: string): StoredHostPayoutPart | null {
  const parts = (booking.lifecycle as { hostPayoutParts?: StoredHostPayoutPart[] } | null)?.hostPayoutParts;
  if (!Array.isArray(parts)) return null;
  return parts.find((part) => part.transferId === transferId) ?? null;
}
