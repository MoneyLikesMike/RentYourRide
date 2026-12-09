import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Stripe from 'stripe';
import { In, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { StripeEventEntity } from '../entities/stripe-event.entity';
import { UserEntity } from '../entities/user.entity';
import { hostNetCentsForPricing } from '../bookings/host-earnings';
import { titleCaseBankName } from '../payouts/payout-dashboard';
import { requirementRows } from '../payouts/payout-requirements';
import { PayoutsService } from '../payouts/payouts.service';
import {
  AdminPayoutsPageOptionsDto,
  PaginatedDto,
  PageMetaDto,
} from '../common/pagination.dto';
import { hostPayoutPlainLabel } from './admin-booking-detail';
import { fullName, tripNumber } from './admin.mapper';
import { classifyAdminPayout, normalizeAdminPayoutStatus, type AdminPayoutBucket } from './admin-payout-status';
import { bookingHasPayoutSignalSql } from './admin-list-queries';

const CACHE_MS = 10 * 60 * 1000;

type ConnectSnapshot = {
  accountType: string | null;
  isCustom: boolean;
  payoutsEnabled: boolean;
  currentlyDue: string[];
  pastDue: string[];
  disabledReason: string | null;
  bankName: string | null;
  bankLast4: string | null;
  balanceWaitingCents: number;
  lastPayout: {
    id: string;
    amountCents: number;
    status: string | null;
    createdAt: string;
    arrivalAt: string | null;
    failureMessage: string | null;
  } | null;
};

const connectCache = new Map<string, { at: number; snap: ConnectSnapshot }>();

const DISABLED_REASON: Record<string, string> = {
  'requirements.past_due': 'Information is past due',
  'requirements.pending_verification': 'Stripe is still checking the information',
  listed: 'Payouts are paused while Stripe reviews the account',
  platform_paused: 'Payouts are paused',
  under_review: 'Stripe is reviewing this account',
  'rejected.fraud': 'Stripe closed this account',
  'rejected.listed': 'Stripe closed this account',
  'rejected.terms_of_service': 'Stripe closed this account',
  'rejected.other': 'Stripe closed this account',
  'rejected.incomplete_verification': 'Stripe closed this account',
  other: 'Payouts are paused',
};

const PAYOUT_RANK: Record<AdminPayoutBucket, number> = {
  failed: 0,
  flagged: 1,
  scheduled: 2,
  sent: 3,
  in_bank: 4,
};

type AdminPayoutRow = {
  id: string;
  kind: 'trip' | 'extension';
  bookingId: string;
  extensionId: string | null;
  status: AdminPayoutBucket;
  amountCents: number;
  hostId: string;
  hostName: string;
  tripNumber: string;
  scheduledAt: string | null;
  sentAt: string | null;
  transferId: string | null;
  reason: string | null;
};

function scrubPlain(raw?: string | null): string | null {
  if (!raw) return null;
  const text = raw
    .replace(/\b(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{4,}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

function plainDisabledReason(reason: string | null | undefined): string | null {
  if (!reason) return null;
  if (DISABLED_REASON[reason]) return DISABLED_REASON[reason];
  const words = reason.replace(/[._]+/g, ' ').trim();
  if (!words || /\d{4,}/.test(words)) return 'Payouts are paused';
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function cadCents(rows?: Array<{ currency?: string; amount?: number }> | null): number {
  if (!rows?.length) return 0;
  const hit = rows.find((row) => row.currency === 'cad') ?? rows[0];
  return Number(hit?.amount) || 0;
}

function epochIso(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'string') {
    if (/^\d+$/.test(value)) {
      const ms = Number(value);
      return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  return null;
}

async function mapPool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      out[index] = await fn(items[index]!);
    }
  });
  await Promise.all(workers);
  return out;
}

@Injectable()
export class AdminPayoutsService implements OnModuleInit {
  private readonly log = new Logger(AdminPayoutsService.name);
  private readonly stripe: Stripe | null;
  private backfillStarted = false;

  constructor(
    private readonly config: ConfigService,
    private readonly payouts: PayoutsService,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingExtensionEntity)
    private readonly extensions: Repository<BookingExtensionEntity>,
    @InjectRepository(StripeEventEntity)
    private readonly events: Repository<StripeEventEntity>,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = key ? new Stripe(key) : null;
  }

  onModuleInit() {
    // Fire-and-forget: fill stripe_events from the last 30 days once per boot if empty.
    void this.backfillRecentStripeEvents().catch((err) => {
      this.log.warn(`Stripe events backfill failed: ${err instanceof Error ? err.message : err}`);
    });
  }

  async listAccounts(filter?: string) {
    const wanted = (filter || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (wanted && !['needs_info', 'disabled', 'not_custom', 'past_due'].includes(wanted)) {
      throw new BadRequestException('Unknown payout account filter');
    }
    const hosts = await this.users
      .createQueryBuilder('user')
      .where(`NULLIF(user.stripe_connect_account_id, '') IS NOT NULL`)
      .orderBy('user.createdAt', 'ASC')
      .getMany();
    const notSentByHost = await this.notSentYetByHost(hosts.map((host) => host.id));
    const rows = await mapPool(hosts, 4, async (host) => {
      const accountId = host.stripeConnectAccountId!.trim();
      const snap = await this.snapshot(accountId);
      const currentlyDue = snap ? requirementRows(snap.currentlyDue, []).map((row) => row.label) : [];
      const pastDue = snap ? requirementRows([], snap.pastDue).map((row) => row.label) : [];
      const stripeBalanceCents = snap?.balanceWaitingCents ?? 0;
      return {
        userId: host.id,
        hostName: fullName(host),
        accountId,
        accountType: snap?.accountType ?? null,
        isCustom: snap ? snap.isCustom : null,
        payoutsEnabled: snap?.payoutsEnabled ?? false,
        currentlyDue,
        pastDue,
        disabledReason: snap?.disabledReason ?? null,
        bankName: snap?.bankName ?? null,
        bankLast4: snap?.bankLast4 ?? null,
        /** @deprecated use stripeBalanceCents — kept for older admin builds */
        balanceWaitingCents: stripeBalanceCents,
        stripeBalanceCents,
        notSentYetCents: notSentByHost.get(host.id) ?? 0,
        lastPayout: snap?.lastPayout ?? null,
        stripeUnavailable: !snap,
      };
    });
    const data = wanted
      ? rows.filter((row) => {
          if (wanted === 'needs_info') return row.currentlyDue.length > 0 || row.pastDue.length > 0;
          if (wanted === 'past_due') return row.pastDue.length > 0;
          if (wanted === 'not_custom') return row.isCustom === false;
          return !!row.disabledReason;
        })
      : rows;
    return { data };
  }

  async countPastDue(): Promise<number> {
    try {
      if (!this.stripe) return this.countPastDueFromEvents();
      const hosts = await this.users
        .createQueryBuilder('user')
        .select(['user.id', 'user.stripeConnectAccountId'])
        .where(`NULLIF(user.stripe_connect_account_id, '') IS NOT NULL`)
        .getMany();
      let count = 0;
      await mapPool(hosts, 4, async (host) => {
        const snap = await this.snapshot(host.stripeConnectAccountId!.trim());
        if (snap && snap.pastDue.length > 0) count += 1;
      });
      return count;
    } catch (err) {
      this.log.warn(`Past-due count failed: ${err instanceof Error ? err.message : err}`);
      return 0;
    }
  }

  async listPayouts(opts: AdminPayoutsPageOptionsDto) {
    const statusFilter = opts.status?.trim()
      ? normalizeAdminPayoutStatus(opts.status)
      : null;
    if (opts.status?.trim() && !statusFilter) {
      throw new BadRequestException('Unknown payout status');
    }

    const [tripRows, extensionRows] = await Promise.all([
      this.bookings
        .createQueryBuilder('booking')
        .leftJoinAndSelect('booking.host', 'host')
        .where(bookingHasPayoutSignalSql('booking'))
        .orderBy('booking.updatedAt', 'DESC')
        .take(400)
        .getMany(),
      this.extensions
        .createQueryBuilder('ext')
        .innerJoinAndSelect('ext.booking', 'booking')
        .leftJoinAndSelect('booking.host', 'host')
        .where('ext.hostPayoutStatus IS NOT NULL')
        .orderBy('ext.updatedAt', 'DESC')
        .take(400)
        .getMany(),
    ]);

    const rows: AdminPayoutRow[] = [
      ...tripRows.map((booking) => this.tripPayoutRow(booking)),
      ...extensionRows.map((ext) => this.extensionPayoutRow(ext)),
    ];
    const filtered = statusFilter ? rows.filter((row) => row.status === statusFilter) : rows;
    filtered.sort((a, b) => {
      const rank = PAYOUT_RANK[a.status] - PAYOUT_RANK[b.status];
      if (rank) return rank;
      const aTime = Date.parse(a.sentAt || a.scheduledAt || '') || 0;
      const bTime = Date.parse(b.sentAt || b.scheduledAt || '') || 0;
      return bTime - aTime;
    });
    const page = filtered.slice(opts.skip, opts.skip + opts.take);
    return new PaginatedDto(page, new PageMetaDto(opts, filtered.length));
  }

  async listEvents(take = 40) {
    const existing = await this.events.count();
    if (existing === 0) {
      await this.backfillRecentStripeEvents().catch((err) => {
        this.log.warn(`Stripe events backfill on read failed: ${err instanceof Error ? err.message : err}`);
      });
    }
    const limit = Math.min(Math.max(Number(take) || 40, 1), 100);
    const rows = await this.events.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
    const accountIds = [...new Set(rows.map((row) => row.accountId).filter(Boolean))] as string[];
    const hosts = accountIds.length
      ? await this.users.find({ where: { stripeConnectAccountId: In(accountIds) } })
      : [];
    const byAccount = new Map(hosts.map((host) => [host.stripeConnectAccountId, host]));
    return {
      data: rows.map((row) => {
        const host = row.accountId ? byAccount.get(row.accountId) : undefined;
        return {
          id: row.id,
          stripeEventId: row.stripeEventId,
          type: row.type,
          accountId: row.accountId,
          userId: host?.id ?? null,
          hostName: host ? fullName(host) : null,
          amountCents: row.amountCents,
          status: row.status,
          createdAt: row.createdAt,
        };
      }),
    };
  }

  async createPayoutLink(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const accountId = user.stripeConnectAccountId?.trim();
    if (!accountId) {
      throw new BadRequestException('This host has no payout account');
    }
    const snap = await this.snapshot(accountId);
    if (!snap) throw new BadRequestException('Stripe is not available for this account');
    if (!snap.isCustom) {
      throw new BadRequestException('Payout links are only for Custom accounts');
    }
    const url = this.returnUrl();
    const link = await this.payouts.createOnboardingLink(userId, url, url);
    return { url: link.url };
  }

  private returnUrl(): string {
    const base = (this.config.get<string>('PUBLIC_BASE_URL') || 'https://bedev.rentyourride.ca').replace(
      /\/$/,
      '',
    );
    return `${base}/v1/payouts/return`;
  }

  private async snapshot(accountId: string): Promise<ConnectSnapshot | null> {
    const cached = connectCache.get(accountId);
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.snap;
    if (!this.stripe) return null;
    try {
      const [account, balance, banks, payouts] = await Promise.all([
        this.stripe.accounts.retrieve(accountId),
        this.stripe.balance.retrieve({ stripeAccount: accountId }).catch(() => null),
        this.stripe.accounts
          .listExternalAccounts(accountId, { object: 'bank_account', limit: 1 })
          .catch(() => null),
        this.stripe.payouts.list({ limit: 1 }, { stripeAccount: accountId }).catch(() => null),
      ]);
      const bank = banks?.data?.[0] as Stripe.BankAccount | undefined;
      const latest = payouts?.data?.[0];
      const snap: ConnectSnapshot = {
        accountType: account.type ?? null,
        isCustom: account.type === 'custom',
        payoutsEnabled: account.payouts_enabled === true,
        currentlyDue: account.requirements?.currently_due ?? [],
        pastDue: account.requirements?.past_due ?? [],
        disabledReason: plainDisabledReason(account.requirements?.disabled_reason),
        bankName: bank?.bank_name ? titleCaseBankName(bank.bank_name) : null,
        bankLast4: bank?.last4 ?? null,
        balanceWaitingCents: cadCents(balance?.pending) + cadCents(balance?.available),
        lastPayout: latest
          ? {
              id: latest.id,
              amountCents: latest.amount || 0,
              status: latest.status || null,
              createdAt: new Date(latest.created * 1000).toISOString(),
              arrivalAt: latest.arrival_date ? new Date(latest.arrival_date * 1000).toISOString() : null,
              failureMessage: scrubPlain(latest.failure_message),
            }
          : null,
      };
      connectCache.set(accountId, { at: Date.now(), snap });
      return snap;
    } catch (err) {
      this.log.warn(`Stripe account ${accountId} retrieve failed: ${err instanceof Error ? err.message : err}`);
      return null;
    }
  }

  private async countPastDueFromEvents(): Promise<number> {
    const raw = await this.events.query(
      `SELECT COUNT(*)::int AS n FROM (
         SELECT DISTINCT ON (account_id) payload
         FROM stripe_events
         WHERE type = 'account.updated' AND account_id IS NOT NULL
         ORDER BY account_id, created_at DESC
       ) latest
       WHERE jsonb_array_length(COALESCE(latest.payload->'pastDue', '[]'::jsonb)) > 0`,
    );
    return Number(raw?.[0]?.n) || 0;
  }

  /**
   * One-shot fill of stripe_events from Stripe (last 30 days). Idempotent via
   * unique stripe_event_id. Webhook keeps the table current afterward.
   */
  async backfillRecentStripeEvents(): Promise<{ inserted: number }> {
    if (!this.stripe) return { inserted: 0 };
    if (this.backfillStarted) return { inserted: 0 };
    this.backfillStarted = true;
    const existing = await this.events.count();
    if (existing > 0) return { inserted: 0 };

    const since = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000);
    const types = [
      'account.updated',
      'payout.created',
      'payout.updated',
      'payout.paid',
      'payout.failed',
      'payout.canceled',
    ];
    let inserted = 0;
    let startingAfter: string | undefined;
    for (;;) {
      const page = await this.stripe.events.list({
        types,
        created: { gte: since },
        limit: 100,
        starting_after: startingAfter,
      });
      for (const event of page.data) {
        const ok = await this.upsertStripeEventFromApi(event);
        if (ok) inserted += 1;
      }
      if (!page.has_more || !page.data.length) break;
      startingAfter = page.data[page.data.length - 1]!.id;
    }
    this.log.log(`Stripe events backfill inserted ${inserted} rows`);
    return { inserted };
  }

  private async upsertStripeEventFromApi(event: Stripe.Event): Promise<boolean> {
    const payout = event.type.startsWith('payout.') ? (event.data.object as Stripe.Payout) : null;
    const account = event.type === 'account.updated' ? (event.data.object as Stripe.Account) : null;
    const connectAccount =
      typeof (event as { account?: string }).account === 'string'
        ? (event as { account: string }).account
        : null;
    const accountId = account?.id || connectAccount || null;
    const amountCents = payout && typeof payout.amount === 'number' ? payout.amount : null;
    const status = payout
      ? payout.status || null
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
            failureCode: payout.failure_code ?? null,
            failureMessage: scrubPlain(payout.failure_message),
          }
        : null;
    try {
      await this.events.query(
        `INSERT INTO stripe_events
           (id, stripe_event_id, type, account_id, amount_cents, status, payload, created_at)
         VALUES
           (gen_random_uuid(), $1, $2, $3, $4, $5, $6::jsonb, to_timestamp($7))
         ON CONFLICT (stripe_event_id) DO NOTHING`,
        [
          event.id,
          event.type,
          accountId,
          amountCents,
          status,
          payload ? JSON.stringify(payload) : null,
          event.created,
        ],
      );
      return true;
    } catch (err) {
      this.log.warn(`stripe_events upsert ${event.id}: ${err instanceof Error ? err.message : err}`);
      return false;
    }
  }

  /** RYR trip/extension payouts still scheduled (not transferred) per host. */
  private async notSentYetByHost(hostIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!hostIds.length) return map;
    const [tripRows, extensionRows] = await Promise.all([
      this.bookings
        .createQueryBuilder('booking')
        .where('booking.host_user_id IN (:...hostIds)', { hostIds })
        .andWhere(bookingHasPayoutSignalSql('booking'))
        .getMany(),
      this.extensions
        .createQueryBuilder('ext')
        .innerJoinAndSelect('ext.booking', 'booking')
        .where('booking.host_user_id IN (:...hostIds)', { hostIds })
        .andWhere('ext.hostPayoutStatus IS NOT NULL')
        .getMany(),
    ]);
    for (const booking of tripRows) {
      const row = this.tripPayoutRow(booking);
      if (row.status !== 'scheduled') continue;
      map.set(row.hostId, (map.get(row.hostId) ?? 0) + Math.max(0, row.amountCents));
    }
    for (const ext of extensionRows) {
      const row = this.extensionPayoutRow(ext);
      if (row.status !== 'scheduled') continue;
      map.set(row.hostId, (map.get(row.hostId) ?? 0) + Math.max(0, row.amountCents));
    }
    return map;
  }

  private tripPayoutRow(booking: BookingEntity): AdminPayoutRow {
    const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
    const parts = Array.isArray(life.hostPayoutParts)
      ? (life.hostPayoutParts as Array<Record<string, unknown>>)
      : [];
    const partTransfer = [...parts].reverse().find((part) => typeof part.transferId === 'string' && part.transferId);
    const transferId =
      (typeof life.hostTransferId === 'string' && life.hostTransferId) ||
      (typeof partTransfer?.transferId === 'string' ? partTransfer.transferId : '') ||
      null;
    const status = classifyAdminPayout({
      status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
      transferId,
      supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
      nextRetryAt: life.hostNextPayoutRetryAt,
    });
    const partSent = parts
      .map((part) => epochIso(part.sentAt))
      .filter((value): value is string => !!value)
      .sort()
      .pop();
    const direct = Number(life.hostTransferAmountCents);
    const partSum = parts.reduce((sum, part) => sum + (Number(part.amountCents) || 0), 0);
    const amountCents =
      Number.isFinite(direct) && direct > 0
        ? Math.round(direct)
        : partSum > 0
          ? partSum
          : hostNetCentsForPricing(booking.pricing as Record<string, unknown>);
    const scheduledAt =
      epochIso(life.hostPayoutScheduledAt) ||
      epochIso(life.hostPayoutPendingSince) ||
      epochIso(parts[0]?.blockStart) ||
      null;
    const sentAt =
      epochIso(life.hostTransferredAt) || epochIso(life.hostPayoutSentAt) || partSent || null;
    return {
      id: booking.id,
      kind: 'trip',
      bookingId: booking.id,
      extensionId: null,
      status,
      amountCents,
      hostId: booking.hostUserId,
      hostName: fullName(booking.host),
      tripNumber: tripNumber(booking.id),
      scheduledAt,
      sentAt,
      transferId: transferId || null,
      reason:
        status === 'failed' || status === 'flagged'
          ? hostPayoutPlainLabel({
              status:
                typeof life.hostPayoutStatus === 'string' && life.hostPayoutStatus
                  ? life.hostPayoutStatus
                  : status === 'flagged'
                    ? 'support'
                    : 'failed',
              nextRetryAt: life.hostNextPayoutRetryAt,
              supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
              scheduledAt: life.hostPayoutScheduledAt ?? life.hostPayoutPendingSince,
            })
          : null,
    };
  }

  private extensionPayoutRow(ext: BookingExtensionEntity): AdminPayoutRow {
    const booking = ext.booking;
    const status = classifyAdminPayout({
      status: ext.hostPayoutStatus,
      transferId: ext.hostTransferId,
    });
    const sent =
      status === 'sent' || status === 'in_bank' ? ext.updatedAt?.toISOString?.() ?? null : null;
    return {
      id: ext.id,
      kind: 'extension',
      bookingId: ext.bookingId,
      extensionId: ext.id,
      status,
      amountCents: ext.hostPayoutCents ?? 0,
      hostId: booking?.hostUserId ?? '',
      hostName: fullName(booking?.host),
      tripNumber: tripNumber(booking?.id || ext.bookingId),
      scheduledAt: ext.hostPayoutScheduledAt?.toISOString?.() ?? null,
      sentAt: sent,
      transferId: ext.hostTransferId,
      reason: null,
    };
  }
}
