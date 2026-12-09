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
import { fullName, tripNumber } from './admin.mapper';
import {
  adminPayoutStatusLabel,
  bookingAppearsOnPayoutsTab,
  classifyAdminPayout,
  normalizeAdminPayoutStatus,
  type AdminPayoutBucket,
} from './admin-payout-status';
import { bookingHasPayoutSignalSql } from './admin-list-queries';
import { plainRequirementLabel } from '../payouts/payout-requirements';
import { collapseStripeEvents, plainStripeEventLabel } from './admin-stripe-events';

const CACHE_MS = 10 * 60 * 1000;

type ConnectSnapshot = {
  accountType: string | null;
  isCustom: boolean;
  payoutsEnabled: boolean;
  currentlyDue: string[];
  pastDue: string[];
  disabledReason: string | null;
  payoutsPaused: boolean;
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
    failureCode: string | null;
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
  overdue: 2,
  held: 3,
  no_account: 4,
  scheduled: 5,
  sent: 6,
  in_bank: 7,
};

type MatchedTransfer = {
  id: string;
  createdAt: string;
  amountCents: number;
  bookingId: string | null;
  extensionId: string | null;
};

type AdminPayoutRow = {
  id: string;
  kind: 'trip' | 'extension';
  bookingId: string;
  extensionId: string | null;
  status: AdminPayoutBucket;
  statusLabel: string;
  amountCents: number;
  hostId: string;
  hostName: string;
  tripNumber: string;
  scheduledAt: string | null;
  sentAt: string | null;
  transferId: string | null;
  /** Our RYR status line (not Stripe). */
  reason: string | null;
  /** Stripe transfer/payout failure in plain words. */
  failureReason: string | null;
  failureAt: string | null;
  nextRetryAt: string | null;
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

    const rows = await this.buildPayoutRows();
    const filtered = statusFilter ? rows.filter((row) => row.status === statusFilter) : rows;
    const page = filtered.slice(opts.skip, opts.skip + opts.take);
    return new PaginatedDto(page, new PageMetaDto(opts, filtered.length));
  }

  /** Same classify + transfer matching as the Payouts tab (Overview counts). */
  async buildPayoutRows(): Promise<AdminPayoutRow[]> {
    const [tripRows, extensionRows, transfers] = await Promise.all([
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
      this.loadTransferMatches(),
    ]);

    const hostIds = [
      ...tripRows.map((b) => b.hostUserId),
      ...(extensionRows.map((e) => e.booking?.hostUserId).filter(Boolean) as string[]),
    ];
    const [pausedByHost, accountByHost] = await Promise.all([
      this.payoutsPausedByHost(hostIds),
      this.connectAccountByHost(hostIds),
    ]);

    const writeBacks: Promise<void>[] = [];
    const rows: AdminPayoutRow[] = [
      ...tripRows
        .filter((booking) => {
          const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
          const matched = transfers.byBookingId.get(booking.id) ?? null;
          const transferId =
            (typeof life.hostTransferId === 'string' && life.hostTransferId) ||
            matched?.id ||
            null;
          return bookingAppearsOnPayoutsTab({
            bookingStatus: booking.status,
            hostPayoutStatus:
              typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
            transferId,
            amountCents: hostNetCentsForPricing(booking.pricing as Record<string, unknown>),
            supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
            nextRetryAt: life.hostNextPayoutRetryAt,
          });
        })
        .map((booking) => {
          const matched = transfers.byBookingId.get(booking.id) ?? null;
          const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
          if (matched && !(typeof life.hostTransferId === 'string' && life.hostTransferId)) {
            writeBacks.push(this.writeBackBookingTransfer(booking, matched));
          }
          return this.tripPayoutRow(booking, {
            payoutsPaused: pausedByHost.get(booking.hostUserId) === true,
            noPayoutAccount: !accountByHost.get(booking.hostUserId),
            matched,
          });
        }),
      ...extensionRows
        .filter((ext) => {
          const matched = transfers.byExtensionId.get(ext.id) ?? null;
          const transferId = ext.hostTransferId || matched?.id || null;
          return bookingAppearsOnPayoutsTab({
            bookingStatus: ext.booking?.status,
            hostPayoutStatus: ext.hostPayoutStatus,
            transferId,
            amountCents: ext.hostPayoutCents ?? 0,
          });
        })
        .map((ext) => {
          const matched = transfers.byExtensionId.get(ext.id) ?? null;
          if (matched && !ext.hostTransferId) {
            writeBacks.push(this.writeBackExtensionTransfer(ext, matched));
          }
          const hostId = ext.booking?.hostUserId || '';
          return this.extensionPayoutRow(ext, {
            payoutsPaused: pausedByHost.get(hostId) === true,
            noPayoutAccount: !accountByHost.get(hostId),
            matched,
          });
        }),
    ];

    if (writeBacks.length) {
      void Promise.all(writeBacks).catch((err) => {
        this.log.warn(`Transfer write-back failed: ${err instanceof Error ? err.message : err}`);
      });
    }

    rows.sort((a, b) => {
      const rank = PAYOUT_RANK[a.status] - PAYOUT_RANK[b.status];
      if (rank) return rank;
      const aTime = Date.parse(a.sentAt || a.scheduledAt || '') || 0;
      const bTime = Date.parse(b.sentAt || b.scheduledAt || '') || 0;
      return bTime - aTime;
    });
    return rows;
  }

  async sumHostPayoutsSentInRange(start: Date, end: Date): Promise<number> {
    const startMs = start.getTime();
    const endMs = end.getTime();
    const rows = await this.buildPayoutRows();
    let cents = 0;
    for (const row of rows) {
      if (row.status !== 'sent' && row.status !== 'in_bank') continue;
      const when = Date.parse(row.sentAt || '') || 0;
      if (when >= startMs && when <= endMs) cents += Math.max(0, row.amountCents);
    }
    return cents;
  }

  async listEvents(take = 20) {
    const existing = await this.events.count();
    // Connect-scoped backfill may have been skipped on an older boot — refill until we have a feed.
    if (!this.backfillStarted || existing < 10) {
      await this.backfillRecentStripeEvents({
        force: this.backfillStarted && existing < 10,
      }).catch((err) => {
        this.log.warn(`Stripe events backfill on read failed: ${err instanceof Error ? err.message : err}`);
      });
    }
    const limit = Math.min(Math.max(Number(take) || 20, 1), 100);
    // Fetch extra so we can collapse redundant payout.updated rows.
    const rows = await this.events.find({
      order: { createdAt: 'DESC' },
      take: Math.min(limit * 3, 100),
    });
    const collapsed = collapseStripeEvents(rows).slice(0, limit);
    const accountIds = [
      ...new Set(collapsed.map((row) => row.accountId).filter(Boolean)),
    ] as string[];
    const hosts = accountIds.length
      ? await this.users.find({ where: { stripeConnectAccountId: In(accountIds) } })
      : [];
    const byAccount = new Map(hosts.map((host) => [host.stripeConnectAccountId, host]));
    return {
      data: collapsed.map((row) => {
        const host = row.accountId ? byAccount.get(row.accountId) : undefined;
        const payload = (row.payload ?? null) as Record<string, unknown> | null;
        return {
          id: row.id,
          stripeEventId: row.stripeEventId,
          type: row.type,
          label: plainStripeEventLabel(row.type, row.status, payload),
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
        payoutsPaused:
          (account.requirements?.past_due?.length ?? 0) > 0 ||
          account.payouts_enabled !== true ||
          !!account.requirements?.disabled_reason,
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
              failureCode: latest.failure_code || null,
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
   * Fill stripe_events from Stripe (last 30 days). Platform Events.list alone
   * misses Connect payout/account traffic on bedev — those need the `account`
   * (stripeAccount) scope per connected account. Idempotent via stripe_event_id.
   */
  async backfillRecentStripeEvents(opts?: { force?: boolean }): Promise<{ inserted: number }> {
    if (!this.stripe) return { inserted: 0 };
    if (this.backfillStarted && !opts?.force) return { inserted: 0 };
    this.backfillStarted = true;

    const since = Math.floor((Date.now() - 30 * 24 * 60 * 60 * 1000) / 1000);
    const platformTypes = [
      'account.updated',
      'transfer.created',
      'transfer.updated',
      'transfer.reversed',
      'payout.created',
      'payout.updated',
      'payout.paid',
      'payout.failed',
      'payout.canceled',
    ];
    const connectTypes = [
      'account.updated',
      'payout.created',
      'payout.updated',
      'payout.paid',
      'payout.failed',
      'payout.canceled',
    ];
    let inserted = 0;
    inserted += await this.listAndUpsertStripeEvents(platformTypes, since, undefined);

    const hosts = await this.users
      .createQueryBuilder('user')
      .select(['user.id', 'user.stripeConnectAccountId'])
      .where(`NULLIF(user.stripe_connect_account_id, '') IS NOT NULL`)
      .getMany();
    await mapPool(hosts, 3, async (host) => {
      const accountId = host.stripeConnectAccountId!.trim();
      const n = await this.listAndUpsertStripeEvents(connectTypes, since, accountId);
      inserted += n;
    });

    this.log.log(`Stripe events backfill inserted ${inserted} rows`);
    return { inserted };
  }

  private async listAndUpsertStripeEvents(
    types: string[],
    since: number,
    stripeAccount: string | undefined,
  ): Promise<number> {
    if (!this.stripe) return 0;
    let inserted = 0;
    let startingAfter: string | undefined;
    for (;;) {
      const page = await this.stripe.events.list(
        {
          types,
          created: { gte: since },
          limit: 100,
          starting_after: startingAfter,
        },
        stripeAccount ? { stripeAccount } : undefined,
      );
      for (const event of page.data) {
        const ok = await this.upsertStripeEventFromApi(event, stripeAccount);
        if (ok) inserted += 1;
      }
      if (!page.has_more || !page.data.length) break;
      startingAfter = page.data[page.data.length - 1]!.id;
    }
    return inserted;
  }

  private async upsertStripeEventFromApi(
    event: Stripe.Event,
    scopedAccountId?: string | null,
  ): Promise<boolean> {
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
      scopedAccountId ||
      (transfer && typeof transfer.destination === 'string' ? transfer.destination : null) ||
      null;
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
            failureCode: payout.failure_code ?? null,
            failureMessage: scrubPlain(payout.failure_message),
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

  /** RYR trip/extension payouts still not transferred per host. */
  private async notSentYetByHost(hostIds: string[]): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (!hostIds.length) return map;
    const rows = await this.buildPayoutRows();
    const open = new Set(['scheduled', 'overdue', 'held', 'no_account']);
    const wanted = new Set(hostIds);
    for (const row of rows) {
      if (!wanted.has(row.hostId) || !open.has(row.status)) continue;
      map.set(row.hostId, (map.get(row.hostId) ?? 0) + Math.max(0, row.amountCents));
    }
    return map;
  }

  private async payoutsPausedByHost(hostIds: string[]): Promise<Map<string, boolean>> {
    const map = new Map<string, boolean>();
    const unique = [...new Set(hostIds.filter(Boolean))];
    if (!unique.length) return map;
    const hosts = await this.users.find({ where: { id: In(unique) } });
    await mapPool(hosts, 4, async (host) => {
      const accountId = host.stripeConnectAccountId?.trim();
      if (!accountId) {
        map.set(host.id, false);
        return;
      }
      const snap = await this.snapshot(accountId);
      map.set(host.id, snap?.payoutsPaused === true);
    });
    return map;
  }

  private async connectAccountByHost(hostIds: string[]): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    const unique = [...new Set(hostIds.filter(Boolean))];
    if (!unique.length) return map;
    const hosts = await this.users.find({ where: { id: In(unique) } });
    for (const host of hosts) {
      const accountId = host.stripeConnectAccountId?.trim();
      if (accountId) map.set(host.id, accountId);
    }
    return map;
  }

  /**
   * Match Stripe transfers to booking/extension ids via metadata (and stripe_events
   * payloads that already stored those ids).
   */
  private async loadTransferMatches(): Promise<{
    byBookingId: Map<string, MatchedTransfer>;
    byExtensionId: Map<string, MatchedTransfer>;
  }> {
    const byBookingId = new Map<string, MatchedTransfer>();
    const byExtensionId = new Map<string, MatchedTransfer>();
    const remember = (hit: MatchedTransfer) => {
      if (hit.extensionId && !byExtensionId.has(hit.extensionId)) {
        byExtensionId.set(hit.extensionId, hit);
      }
      if (hit.bookingId && !hit.extensionId && !byBookingId.has(hit.bookingId)) {
        byBookingId.set(hit.bookingId, hit);
      }
      if (hit.bookingId && hit.extensionId && !byBookingId.has(hit.bookingId)) {
        // Extension transfers also name the parent booking — don't steal the trip row.
      }
    };

    const eventRows = await this.events.find({
      where: { type: In(['transfer.created', 'transfer.updated']) },
      order: { createdAt: 'DESC' },
      take: 300,
    });
    for (const row of eventRows) {
      const payload = (row.payload ?? null) as Record<string, unknown> | null;
      const transferId =
        (typeof payload?.transferId === 'string' && payload.transferId) ||
        (typeof row.status === 'string' && row.status.startsWith('tr_') ? row.status : null);
      if (!transferId) continue;
      const bookingId =
        typeof payload?.bookingId === 'string' && payload.bookingId.trim()
          ? payload.bookingId.trim()
          : null;
      const extensionId =
        typeof payload?.extensionId === 'string' && payload.extensionId.trim()
          ? payload.extensionId.trim()
          : null;
      if (!bookingId && !extensionId) continue;
      remember({
        id: transferId,
        createdAt:
          row.createdAt instanceof Date
            ? row.createdAt.toISOString()
            : String(row.createdAt || ''),
        amountCents: Number(row.amountCents) || Number(payload?.amountCents) || 0,
        bookingId,
        extensionId,
      });
    }

    if (this.stripe) {
      const since = Math.floor((Date.now() - 60 * 24 * 60 * 60 * 1000) / 1000);
      let startingAfter: string | undefined;
      for (let pageNum = 0; pageNum < 5; pageNum += 1) {
        const page = await this.stripe.transfers.list({
          limit: 100,
          created: { gte: since },
          starting_after: startingAfter,
        });
        for (const transfer of page.data) {
          const bookingId = transfer.metadata?.bookingId?.trim() || null;
          const extensionId = transfer.metadata?.extensionId?.trim() || null;
          if (!bookingId && !extensionId) continue;
          remember({
            id: transfer.id,
            createdAt: new Date(transfer.created * 1000).toISOString(),
            amountCents: transfer.amount || 0,
            bookingId,
            extensionId,
          });
        }
        if (!page.has_more || !page.data.length) break;
        startingAfter = page.data[page.data.length - 1]!.id;
      }
    }

    return { byBookingId, byExtensionId };
  }

  private async writeBackBookingTransfer(
    booking: BookingEntity,
    transfer: MatchedTransfer,
  ): Promise<void> {
    const life = { ...((booking.lifecycle ?? {}) as Record<string, unknown>) };
    if (typeof life.hostTransferId === 'string' && life.hostTransferId) return;
    life.hostTransferId = transfer.id;
    life.hostTransferredAt = Date.parse(transfer.createdAt) || Date.now();
    if (!(Number(life.hostTransferAmountCents) > 0) && transfer.amountCents > 0) {
      life.hostTransferAmountCents = transfer.amountCents;
    }
    const status = String(life.hostPayoutStatus || '').toLowerCase();
    if (status !== 'paid') life.hostPayoutStatus = 'sent';
    booking.lifecycle = life;
    await this.bookings.save(booking);
  }

  private async writeBackExtensionTransfer(
    ext: BookingExtensionEntity,
    transfer: MatchedTransfer,
  ): Promise<void> {
    if (ext.hostTransferId) return;
    ext.hostTransferId = transfer.id;
    if (!(Number(ext.hostPayoutCents) > 0) && transfer.amountCents > 0) {
      ext.hostPayoutCents = transfer.amountCents;
    }
    if (String(ext.hostPayoutStatus || '').toLowerCase() !== 'paid') {
      ext.hostPayoutStatus = 'sent';
    }
    await this.extensions.save(ext);
  }

  private tripPayoutRow(
    booking: BookingEntity,
    opts: {
      payoutsPaused?: boolean;
      noPayoutAccount?: boolean;
      matched?: MatchedTransfer | null;
    } = {},
  ): AdminPayoutRow {
    const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
    const parts = Array.isArray(life.hostPayoutParts)
      ? (life.hostPayoutParts as Array<Record<string, unknown>>)
      : [];
    const partTransfer = [...parts]
      .reverse()
      .find((part) => typeof part.transferId === 'string' && part.transferId);
    const transferId =
      (typeof life.hostTransferId === 'string' && life.hostTransferId) ||
      (typeof partTransfer?.transferId === 'string' ? partTransfer.transferId : '') ||
      opts.matched?.id ||
      null;
    const scheduledAt =
      epochIso(life.hostPayoutScheduledAt) ||
      epochIso(life.hostPayoutPendingSince) ||
      epochIso(parts[0]?.blockStart) ||
      null;
    const stripeFailure = scrubPlain(
      (typeof life.hostPayoutFailureMessage === 'string' && life.hostPayoutFailureMessage) ||
        (typeof life.hostTransferFailureMessage === 'string' && life.hostTransferFailureMessage) ||
        null,
    );
    const status = classifyAdminPayout({
      status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
      transferId,
      supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
      nextRetryAt: life.hostNextPayoutRetryAt,
      scheduledAt: life.hostPayoutScheduledAt ?? life.hostPayoutPendingSince,
      pendingSince: life.hostPayoutPendingSince,
      stripeFailure,
      payoutsPaused: opts.payoutsPaused === true,
      noPayoutAccount: opts.noPayoutAccount === true,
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
          : opts.matched?.amountCents && opts.matched.amountCents > 0
            ? opts.matched.amountCents
            : hostNetCentsForPricing(booking.pricing as Record<string, unknown>);
    const sentAt =
      epochIso(life.hostTransferredAt) ||
      epochIso(life.hostPayoutSentAt) ||
      partSent ||
      opts.matched?.createdAt ||
      null;
    const failureCode =
      typeof life.hostPayoutFailureCode === 'string' ? life.hostPayoutFailureCode : null;
    return {
      id: booking.id,
      kind: 'trip',
      bookingId: booking.id,
      extensionId: null,
      status,
      statusLabel: adminPayoutStatusLabel(status),
      amountCents,
      hostId: booking.hostUserId,
      hostName: fullName(booking.host),
      tripNumber: tripNumber(booking.id),
      scheduledAt,
      sentAt,
      transferId: transferId || null,
      reason: adminPayoutStatusLabel(status),
      failureReason: stripeFailure || (failureCode ? plainRequirementLabel(failureCode) : null),
      failureAt: epochIso(life.hostPayoutFailedAt) || epochIso(life.hostTransferFailedAt),
      nextRetryAt: epochIso(life.hostNextPayoutRetryAt),
    };
  }

  private extensionPayoutRow(
    ext: BookingExtensionEntity,
    opts: {
      payoutsPaused?: boolean;
      noPayoutAccount?: boolean;
      matched?: MatchedTransfer | null;
    } = {},
  ): AdminPayoutRow {
    const booking = ext.booking;
    const transferId = ext.hostTransferId || opts.matched?.id || null;
    const status = classifyAdminPayout({
      status: ext.hostPayoutStatus,
      transferId,
      scheduledAt: ext.hostPayoutScheduledAt,
      payoutsPaused: opts.payoutsPaused === true,
      noPayoutAccount: opts.noPayoutAccount === true,
    });
    const sent =
      status === 'sent' || status === 'in_bank'
        ? opts.matched?.createdAt || ext.updatedAt?.toISOString?.() || null
        : null;
    return {
      id: ext.id,
      kind: 'extension',
      bookingId: ext.bookingId,
      extensionId: ext.id,
      status,
      statusLabel: adminPayoutStatusLabel(status),
      amountCents: ext.hostPayoutCents ?? opts.matched?.amountCents ?? 0,
      hostId: booking?.hostUserId ?? '',
      hostName: fullName(booking?.host),
      tripNumber: tripNumber(booking?.id || ext.bookingId),
      scheduledAt: ext.hostPayoutScheduledAt?.toISOString?.() ?? null,
      sentAt: sent,
      transferId,
      reason: adminPayoutStatusLabel(status),
      failureReason: null,
      failureAt: null,
      nextRetryAt: null,
    };
  }
}
