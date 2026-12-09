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
  parseAdminPayoutStatusFilter,
  type AdminPayoutBucket,
} from './admin-payout-status';
import { bookingHasPayoutSignalSql } from './admin-list-queries';
import { collapseStripeEvents, plainStripeEventLabel } from './admin-stripe-events';
import {
  assertTransfersAccountedFor,
  bookingIdFromDescription,
  enrichTransfer,
  matchTransfersToTargets,
  transferFromStripeObject,
  type MatchedTransferHit,
  type PayoutMatchTargetWithTransfer,
  type StripeTransferLike,
  type TransferPartKind,
} from './admin-transfer-match';
import { adminBootstrapDryRun } from './admin-bootstrap-dry-run';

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
  amount_mismatch: 2,
  overdue: 3,
  held: 4,
  no_account: 5,
  scheduled: 6,
  sent: 7,
  in_bank: 8,
};

type AdminPayoutRow = {
  id: string;
  kind: 'trip' | 'charges' | 'extension' | 'late_cancel';
  partKind: TransferPartKind;
  partLabel: string;
  partNumber: number | null;
  bookingId: string;
  extensionId: string | null;
  status: AdminPayoutBucket;
  statusLabel: string;
  amountCents: number;
  /** Stripe transfer amount when status is amount_mismatch (row amount differs). */
  transferAmountCents: number | null;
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

export type UnmatchedAdminTransfer = {
  id: string;
  amountCents: number;
  createdAt: string;
  bookingId: string | null;
  extensionId: string | null;
  tripNumber: string | null;
  bookingFound: boolean;
  kind: string | null;
  part: string | null;
  partKind: TransferPartKind;
  description: string | null;
  destination: string | null;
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
    // Stripe list is read-only into stripe_events (new table); no booking row writes.
    void this.backfillRecentStripeEvents()
      .then(async () => {
        if (!adminBootstrapDryRun((key) => this.config.get<string>(key))) return;
        // Triggers A4 dry-run transfer write-back count log (no DB writes).
        const opts = Object.assign(new AdminPayoutsPageOptionsDto(), {
          page: 1,
          take: 50,
        });
        await this.listPayouts(opts);
      })
      .catch((err) => {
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
      ? parseAdminPayoutStatusFilter(opts.status)
      : null;
    if (opts.status?.trim() && !statusFilter) {
      throw new BadRequestException('Unknown payout status');
    }

    const built = await this.buildPayoutRowsWithUnmatched();
    const filtered = statusFilter
      ? built.rows.filter((row) => statusFilter.buckets.includes(row.status))
      : built.rows;
    const page = filtered.slice(opts.skip, opts.skip + opts.take);
    return {
      ...new PaginatedDto(page, new PageMetaDto(opts, filtered.length)),
      unmatchedTransfers: built.unmatched,
    };
  }

  /** Same classify + transfer matching as the Payouts tab (Overview counts). */
  async buildPayoutRows(): Promise<AdminPayoutRow[]> {
    return (await this.buildPayoutRowsWithUnmatched()).rows;
  }

  async buildPayoutRowsWithUnmatched(opts?: {
    /** When false, never persist matched transfer ids (trip detail overlay). Default true. */
    allowWriteBack?: boolean;
  }): Promise<{
    rows: AdminPayoutRow[];
    unmatched: UnmatchedAdminTransfer[];
  }> {
    const allowWriteBack = opts?.allowWriteBack !== false;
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
      this.loadTransfers(),
    ]);

    const hostIds = [
      ...tripRows.map((b) => b.hostUserId),
      ...(extensionRows.map((e) => e.booking?.hostUserId).filter(Boolean) as string[]),
    ];
    const [pausedByHost, accountByHost, payoutPaidAtByAccount] = await Promise.all([
      this.payoutsPausedByHost(hostIds),
      this.connectAccountByHost(hostIds),
      this.loadPayoutPaidAtByAccount(),
    ]);

    const bankArrivedFor = (hostId: string, sentAt: string | null, transferId: string | null) => {
      if (!transferId) return false;
      const accountId = accountByHost.get(hostId);
      if (!accountId) return false;
      const times = payoutPaidAtByAccount.get(accountId);
      if (!times?.length) return false;
      const sentMs = Date.parse(sentAt || '') || 0;
      // Connect payout.paid after the transfer (allow 1h skew) ⇒ money left for the bank.
      return times.some((t) => t >= sentMs - 60 * 60 * 1000);
    };

    const applySentOrInBank = (row: AdminPayoutRow) => {
      if (!row.transferId) return;
      if (row.status !== 'sent' && row.status !== 'in_bank') return;
      const next = bankArrivedFor(row.hostId, row.sentAt, row.transferId)
        ? 'in_bank'
        : 'sent';
      row.status = next;
      row.statusLabel = adminPayoutStatusLabel(next);
      row.reason = row.statusLabel;
    };

    const draftRows: AdminPayoutRow[] = [];
    const targets: PayoutMatchTargetWithTransfer[] = [];

    for (const booking of tripRows) {
      const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
      const after = (life.afterTripCharges ?? null) as Record<string, unknown> | null;
      const afterTransfer =
        typeof after?.transferId === 'string' && after.transferId.trim()
          ? after.transferId.trim()
          : null;
      const hostTransferRaw =
        typeof life.hostTransferId === 'string' && life.hostTransferId.trim()
          ? life.hostTransferId.trim()
          : null;
      // Never treat an after-trip transfer as the trip payout (72A8).
      const hostTransferId =
        hostTransferRaw && hostTransferRaw !== afterTransfer ? hostTransferRaw : null;

      const parts = Array.isArray(life.hostPayoutParts)
        ? (life.hostPayoutParts as Array<Record<string, unknown>>)
        : [];
      const tripAmountFallback = hostNetCentsForPricing(
        booking.pricing as Record<string, unknown>,
      );
      const appears = bookingAppearsOnPayoutsTab({
        bookingStatus: booking.status,
        hostPayoutStatus:
          typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
        transferId: hostTransferId,
        amountCents: tripAmountFallback,
        supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
        nextRetryAt: life.hostNextPayoutRetryAt,
      });

      const paused = pausedByHost.get(booking.hostUserId) === true;
      const noAccount = !accountByHost.get(booking.hostUserId);
      const hostName = fullName(booking.host);
      const number = tripNumber(booking.id);

      if (appears) {
        if (parts.length) {
          for (const part of parts) {
            const partNumber = Number(part.n) || 1;
            const partTransfer =
              typeof part.transferId === 'string' && part.transferId.trim()
                ? part.transferId.trim()
                : null;
            const key = `${booking.id}:trip:${partNumber}`;
            const weeks = Number(part.weeks) || 1;
            const label =
              weeks > 1
                ? `Trip · part ${partNumber} of ${weeks}`
                : parts.length > 1
                  ? `Trip · part ${partNumber}`
                  : 'Trip';
            const amountCents = Math.max(0, Math.round(Number(part.amountCents) || 0));
            const transferId = partTransfer || (parts.length === 1 ? hostTransferId : null);
            const status = classifyAdminPayout({
              status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
              transferId,
              supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
              nextRetryAt: part.nextPayoutRetryAt ?? life.hostNextPayoutRetryAt,
              scheduledAt:
                part.payoutPendingSince ??
                life.hostPayoutScheduledAt ??
                life.hostPayoutPendingSince,
              pendingSince: part.payoutPendingSince ?? life.hostPayoutPendingSince,
              stripeFailure: scrubPlain(
                (typeof life.hostPayoutFailureMessage === 'string' &&
                  life.hostPayoutFailureMessage) ||
                  null,
              ),
              payoutsPaused: paused,
              noPayoutAccount: noAccount,
            });
            draftRows.push({
              id: key,
              kind: 'trip',
              partKind: 'trip',
              partLabel: label,
              partNumber,
              bookingId: booking.id,
              extensionId: null,
              status,
              statusLabel: adminPayoutStatusLabel(status),
              amountCents: amountCents || tripAmountFallback,
              transferAmountCents: null,
              hostId: booking.hostUserId,
              hostName,
              tripNumber: number,
              scheduledAt:
                epochIso(part.payoutPendingSince) ||
                epochIso(life.hostPayoutScheduledAt) ||
                epochIso(life.hostPayoutPendingSince) ||
                epochIso(part.blockStart),
              sentAt: epochIso(part.sentAt) || (transferId ? epochIso(life.hostTransferredAt) : null),
              transferId,
              reason: adminPayoutStatusLabel(status),
              failureReason: scrubPlain(
                (typeof life.hostPayoutFailureMessage === 'string' &&
                  life.hostPayoutFailureMessage) ||
                  null,
              ),
              failureAt: epochIso(life.hostPayoutFailedAt),
              nextRetryAt: epochIso(part.nextPayoutRetryAt ?? life.hostNextPayoutRetryAt),
            });
            targets.push({
              key,
              bookingId: booking.id,
              partKind: 'trip',
              partNumber,
              expectedAmountCents: amountCents || tripAmountFallback,
              existingTransferId: transferId,
            });
          }
        } else {
          const key = `${booking.id}:trip:1`;
          const status = classifyAdminPayout({
            status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
            transferId: hostTransferId,
            supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
            nextRetryAt: life.hostNextPayoutRetryAt,
            scheduledAt: life.hostPayoutScheduledAt ?? life.hostPayoutPendingSince,
            pendingSince: life.hostPayoutPendingSince,
            stripeFailure: scrubPlain(
              (typeof life.hostPayoutFailureMessage === 'string' &&
                life.hostPayoutFailureMessage) ||
                null,
            ),
            payoutsPaused: paused,
            noPayoutAccount: noAccount,
          });
          draftRows.push({
            id: key,
            kind: 'trip',
            partKind: 'trip',
            partLabel: 'Trip',
            partNumber: 1,
            bookingId: booking.id,
            extensionId: null,
            status,
            statusLabel: adminPayoutStatusLabel(status),
            amountCents: tripAmountFallback,
            transferAmountCents: null,
            hostId: booking.hostUserId,
            hostName,
            tripNumber: number,
            scheduledAt:
              epochIso(life.hostPayoutScheduledAt) || epochIso(life.hostPayoutPendingSince),
            sentAt: hostTransferId
              ? epochIso(life.hostTransferredAt) || epochIso(life.hostPayoutSentAt)
              : null,
            transferId: hostTransferId,
            reason: adminPayoutStatusLabel(status),
            failureReason: scrubPlain(
              (typeof life.hostPayoutFailureMessage === 'string' &&
                life.hostPayoutFailureMessage) ||
                null,
            ),
            failureAt: epochIso(life.hostPayoutFailedAt),
            nextRetryAt: epochIso(life.hostNextPayoutRetryAt),
          });
          targets.push({
            key,
            bookingId: booking.id,
            partKind: 'trip',
            partNumber: 1,
            expectedAmountCents: tripAmountFallback,
            existingTransferId: hostTransferId,
          });
        }
      }

      const chargesCents = afterTripHostCents(after);
      if (chargesCents > 0 || afterTransfer) {
        const key = `${booking.id}:charges`;
        const status = classifyAdminPayout({
          status: typeof after?.hostPayoutStatus === 'string' ? after.hostPayoutStatus : null,
          transferId: afterTransfer,
          scheduledAt: after?.transferredAt ?? after?.chargedAt,
          payoutsPaused: paused,
          noPayoutAccount: noAccount,
        });
        draftRows.push({
          id: key,
          kind: 'charges',
          partKind: 'charges',
          partLabel: 'After-trip charges',
          partNumber: null,
          bookingId: booking.id,
          extensionId: null,
          status,
          statusLabel: adminPayoutStatusLabel(status),
          amountCents: chargesCents || 0,
          transferAmountCents: null,
          hostId: booking.hostUserId,
          hostName,
          tripNumber: number,
          scheduledAt: epochIso(after?.chargedAt) || epochIso(after?.closedAt),
          sentAt:
            epochIso(after?.transferredAt) ||
            (afterTransfer ? epochIso(after?.chargedAt) : null),
          transferId: afterTransfer,
          reason: adminPayoutStatusLabel(status),
          failureReason: null,
          failureAt: null,
          nextRetryAt: null,
        });
        targets.push({
          key,
          bookingId: booking.id,
          partKind: 'charges',
          expectedAmountCents: chargesCents || 0,
          existingTransferId: afterTransfer,
        });
      }

      const late = (life.lateCancel ?? null) as Record<string, unknown> | null;
      const lateCents = Math.max(0, Math.round(Number(late?.hostCents) || 0));
      const lateTransfer =
        typeof late?.transferId === 'string' && late.transferId.trim()
          ? late.transferId.trim()
          : null;
      if (
        lateCents > 0 &&
        (booking.status === 'cancelled' || booking.status === 'no_show')
      ) {
        const key = `${booking.id}:late_cancel`;
        const status = classifyAdminPayout({
          status: typeof late?.hostPayoutStatus === 'string' ? late.hostPayoutStatus : null,
          transferId: lateTransfer || hostTransferId,
          scheduledAt: life.hostPayoutScheduledAt ?? life.hostPayoutPendingSince,
          payoutsPaused: paused,
          noPayoutAccount: noAccount,
        });
        draftRows.push({
          id: key,
          kind: 'late_cancel',
          partKind: 'late_cancel',
          partLabel: 'Late cancel',
          partNumber: null,
          bookingId: booking.id,
          extensionId: null,
          status,
          statusLabel: adminPayoutStatusLabel(status),
          amountCents: lateCents,
          transferAmountCents: null,
          hostId: booking.hostUserId,
          hostName,
          tripNumber: number,
          scheduledAt:
            epochIso(life.hostPayoutScheduledAt) || epochIso(life.hostPayoutPendingSince),
          sentAt: epochIso(late?.transferredAt) || epochIso(life.hostTransferredAt),
          transferId: lateTransfer || hostTransferId,
          reason: adminPayoutStatusLabel(status),
          failureReason: null,
          failureAt: null,
          nextRetryAt: null,
        });
        targets.push({
          key,
          bookingId: booking.id,
          partKind: 'late_cancel',
          expectedAmountCents: lateCents,
          existingTransferId: lateTransfer || hostTransferId,
        });
      }
    }

    for (const ext of extensionRows) {
      const transferId = ext.hostTransferId || null;
      if (
        !bookingAppearsOnPayoutsTab({
          bookingStatus: ext.booking?.status,
          hostPayoutStatus: ext.hostPayoutStatus,
          transferId,
          amountCents: ext.hostPayoutCents ?? 0,
        })
      ) {
        continue;
      }
      const hostId = ext.booking?.hostUserId || '';
      const paused = pausedByHost.get(hostId) === true;
      const noAccount = !accountByHost.get(hostId);
      const status = classifyAdminPayout({
        status: ext.hostPayoutStatus,
        transferId,
        scheduledAt: ext.hostPayoutScheduledAt,
        payoutsPaused: paused,
        noPayoutAccount: noAccount,
      });
      const key = `${ext.id}:extension`;
      draftRows.push({
        id: key,
        kind: 'extension',
        partKind: 'extension',
        partLabel: 'Extension',
        partNumber: null,
        bookingId: ext.bookingId,
        extensionId: ext.id,
        status,
        statusLabel: adminPayoutStatusLabel(status),
        amountCents: ext.hostPayoutCents ?? 0,
        transferAmountCents: null,
        hostId,
        hostName: fullName(ext.booking?.host),
        tripNumber: tripNumber(ext.booking?.id || ext.bookingId),
        scheduledAt: ext.hostPayoutScheduledAt?.toISOString?.() ?? null,
        sentAt:
          status === 'sent' || status === 'in_bank'
            ? ext.updatedAt?.toISOString?.() || null
            : null,
        transferId,
        reason: adminPayoutStatusLabel(status),
        failureReason: null,
        failureAt: null,
        nextRetryAt: null,
      });
      targets.push({
        key,
        bookingId: ext.bookingId,
        extensionId: ext.id,
        partKind: 'extension',
        expectedAmountCents: ext.hostPayoutCents ?? 0,
        existingTransferId: transferId,
      });
    }

    const {
      byTargetKey,
      amountMismatches,
      unmatched: matchedUnmatched,
    } = matchTransfersToTargets(transfers, targets);
    const unmatched = [...matchedUnmatched];
    const writeBacks: Promise<void>[] = [];
    const dryRun = adminBootstrapDryRun((key) => this.config.get<string>(key));

      for (const row of draftRows) {
      const mismatch = amountMismatches.get(row.id);
      if (mismatch) {
        if (row.status !== 'flagged' && row.status !== 'failed') {
          row.status = 'amount_mismatch';
          row.statusLabel = adminPayoutStatusLabel('amount_mismatch');
          row.sentAt = null;
          row.reason = `Amount mismatch · row $${(row.amountCents / 100).toFixed(2)} · transfer $${(
            mismatch.amountCents / 100
          ).toFixed(2)}`;
        }
        row.transferId = row.transferId || mismatch.id;
        row.transferAmountCents = mismatch.amountCents;
        // Never write back a mismatched transfer.
        continue;
      }

      const hit = byTargetKey.get(row.id);
      if (!hit) continue;
      if (!row.transferId) {
        row.transferId = hit.id;
        row.sentAt = hit.createdAt;
        row.status = classifyAdminPayout({
          status: 'sent',
          transferId: hit.id,
          bankArrived: bankArrivedFor(row.hostId, hit.createdAt, hit.id),
        });
        row.statusLabel = adminPayoutStatusLabel(row.status);
        row.reason = row.statusLabel;
        row.transferAmountCents = hit.amountCents;
        if (!(row.amountCents > 0) && hit.amountCents > 0) {
          row.amountCents = hit.amountCents;
        }
        if (!allowWriteBack) {
          // In-memory status only (e.g. trip detail).
        } else if (dryRun) {
          writeBacks.push(Promise.resolve());
        } else {
          writeBacks.push(this.writeBackMatchedTransfer(row, hit));
        }
      } else if (row.transferId === hit.id && !row.sentAt) {
        row.sentAt = hit.createdAt;
      }
    }

    if (writeBacks.length) {
      if (dryRun) {
        this.log.log(
          `A4 dry-run: transfer write-back would update ${writeBacks.length} booking/extension row(s) (no writes)`,
        );
      } else {
        void Promise.all(writeBacks).catch((err) => {
          this.log.warn(`Transfer write-back failed: ${err instanceof Error ? err.message : err}`);
        });
      }
    }

    // Sent = transfer done; In bank = Connect payout.paid after that transfer. Exclusive.
    for (const row of draftRows) applySentOrInBank(row);

    // Every loaded transfer must sit on a row (same transferId) or in Unmatched.
    const onRows = new Set(
      draftRows.map((row) => (row.transferId || '').trim()).filter(Boolean),
    );
    const unmatchedIds = new Set(unmatched.map((hit) => hit.id));
    const byId = new Map(transfers.map((t) => [t.id, t]));
    const { missing } = assertTransfersAccountedFor(
      transfers.map((t) => t.id),
      [...onRows],
      [...unmatchedIds],
    );
    for (const id of missing) {
      if (unmatchedIds.has(id) || onRows.has(id)) continue;
      const raw = byId.get(id);
      if (!raw) continue;
      unmatched.push(enrichTransfer(raw));
      unmatchedIds.add(id);
    }

    draftRows.sort((a, b) => {
      const rank = PAYOUT_RANK[a.status] - PAYOUT_RANK[b.status];
      if (rank) return rank;
      const aTime = Date.parse(a.sentAt || a.scheduledAt || '') || 0;
      const bTime = Date.parse(b.sentAt || b.scheduledAt || '') || 0;
      return bTime - aTime;
    });

    unmatched.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const bookingIds = [
      ...new Set(
        unmatched
          .map((hit) => hit.bookingId)
          .filter((id): id is string => !!id),
      ),
    ];
    const foundBookings = bookingIds.length
      ? await this.bookings.find({
          where: { id: In(bookingIds) },
          select: ['id'],
        })
      : [];
    const foundIds = new Set(foundBookings.map((b) => b.id));

    return {
      rows: draftRows,
      unmatched: unmatched.map((hit) => {
        const bookingId = hit.bookingId ?? null;
        const bookingFound = !!(bookingId && foundIds.has(bookingId));
        return {
          id: hit.id,
          amountCents: hit.amountCents,
          createdAt: hit.createdAt,
          bookingId,
          extensionId: hit.extensionId ?? null,
          tripNumber: bookingFound && bookingId ? tripNumber(bookingId) : null,
          bookingFound: bookingId ? bookingFound : false,
          kind: hit.kind ?? null,
          part: hit.part ?? null,
          partKind: hit.partKind,
          description: hit.description ?? null,
          destination: hit.destination ?? null,
        };
      }),
    };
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
              kind: transfer.metadata?.kind?.trim() || null,
              part: transfer.metadata?.part?.trim() || null,
              description: transfer.description || null,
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

  /** Connect `payout.paid` times by account — used to tell Sent from In bank. */
  private async loadPayoutPaidAtByAccount(): Promise<Map<string, number[]>> {
    const map = new Map<string, number[]>();
    const rows = await this.events.find({
      where: { type: In(['payout.paid', 'payout.updated']) },
      order: { createdAt: 'DESC' },
      take: 1000,
    });
    for (const row of rows) {
      const accountId = (row.accountId || '').trim();
      if (!accountId) continue;
      const payload = (row.payload ?? null) as Record<string, unknown> | null;
      const status =
        (typeof payload?.status === 'string' && payload.status) ||
        (typeof row.status === 'string' && row.status) ||
        '';
      if (row.type === 'payout.updated' && status !== 'paid') continue;
      const ms =
        row.createdAt instanceof Date
          ? row.createdAt.getTime()
          : Date.parse(String(row.createdAt || '')) || 0;
      if (!ms) continue;
      const list = map.get(accountId) || [];
      list.push(ms);
      map.set(accountId, list);
    }
    return map;
  }

  /**
   * Load Stripe transfers from stripe_events (all transfer.* rows) and enrich from
   * the Transfers API. Every event transfer must be matchable or unmatched — never dropped.
   */
  private async loadTransfers(): Promise<StripeTransferLike[]> {
    const byId = new Map<string, StripeTransferLike>();

    const eventRows = await this.events.find({
      where: { type: In(['transfer.created', 'transfer.updated']) },
      order: { createdAt: 'DESC' },
      take: 2000,
    });
    for (const row of eventRows) {
      const payload = (row.payload ?? null) as Record<string, unknown> | null;
      const transferId =
        (typeof payload?.transferId === 'string' && payload.transferId) ||
        (typeof row.status === 'string' && row.status.startsWith('tr_') ? row.status : null);
      if (!transferId || byId.has(transferId)) continue;
      const description =
        typeof payload?.description === 'string' ? payload.description : null;
      const bookingId =
        (typeof payload?.bookingId === 'string' && payload.bookingId.trim()
          ? payload.bookingId.trim()
          : null) || bookingIdFromDescription(description);
      const extensionId =
        typeof payload?.extensionId === 'string' && payload.extensionId.trim()
          ? payload.extensionId.trim()
          : null;
      byId.set(transferId, {
        id: transferId,
        amountCents: Number(row.amountCents) || Number(payload?.amountCents) || 0,
        createdAt:
          row.createdAt instanceof Date
            ? row.createdAt.toISOString()
            : String(row.createdAt || ''),
        bookingId,
        extensionId,
        kind: typeof payload?.kind === 'string' ? payload.kind : null,
        part: typeof payload?.part === 'string' ? payload.part : null,
        description,
        destination: typeof payload?.destination === 'string' ? payload.destination : null,
      });
    }

    if (this.stripe) {
      const since = Math.floor((Date.now() - 90 * 24 * 60 * 60 * 1000) / 1000);
      let startingAfter: string | undefined;
      for (let pageNum = 0; pageNum < 10; pageNum += 1) {
        const page = await this.stripe.transfers.list({
          limit: 100,
          created: { gte: since },
          starting_after: startingAfter,
        });
        for (const transfer of page.data) {
          const hit = transferFromStripeObject(transfer);
          // Stripe API wins over sparse event payloads (has description + kind/part).
          byId.set(hit.id, hit);
        }
        if (!page.has_more || !page.data.length) break;
        startingAfter = page.data[page.data.length - 1]!.id;
      }
    }

    return [...byId.values()].sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
    );
  }

  private async writeBackMatchedTransfer(
    row: AdminPayoutRow,
    transfer: MatchedTransferHit,
  ): Promise<void> {
    if (row.kind === 'extension' && row.extensionId) {
      const ext = await this.extensions.findOne({ where: { id: row.extensionId } });
      if (!ext || ext.hostTransferId) return;
      ext.hostTransferId = transfer.id;
      if (!(Number(ext.hostPayoutCents) > 0) && transfer.amountCents > 0) {
        ext.hostPayoutCents = transfer.amountCents;
      }
      if (String(ext.hostPayoutStatus || '').toLowerCase() !== 'paid') {
        ext.hostPayoutStatus = 'sent';
      }
      await this.extensions.save(ext);
      return;
    }

    const booking = await this.bookings.findOne({ where: { id: row.bookingId } });
    if (!booking) return;
    const life = { ...((booking.lifecycle ?? {}) as Record<string, unknown>) };

    if (row.kind === 'charges') {
      const after = {
        ...((life.afterTripCharges ?? {}) as Record<string, unknown>),
      };
      if (typeof after.transferId === 'string' && after.transferId) return;
      after.transferId = transfer.id;
      after.transferredAt = Date.parse(transfer.createdAt) || Date.now();
      if (!(Number(after.hostCents) > 0) && transfer.amountCents > 0) {
        after.hostCents = transfer.amountCents;
      }
      life.afterTripCharges = after;
      booking.lifecycle = life;
      await this.bookings.save(booking);
      return;
    }

    if (row.kind === 'late_cancel') {
      const late = { ...((life.lateCancel ?? {}) as Record<string, unknown>) };
      if (typeof late.transferId === 'string' && late.transferId) return;
      late.transferId = transfer.id;
      late.transferredAt = Date.parse(transfer.createdAt) || Date.now();
      life.lateCancel = late;
      booking.lifecycle = life;
      await this.bookings.save(booking);
      return;
    }

    // Trip part — never write an after-trip transfer onto hostTransferId.
    const after = (life.afterTripCharges ?? null) as { transferId?: string } | null;
    if (after?.transferId && after.transferId === transfer.id) return;

    const parts = Array.isArray(life.hostPayoutParts)
      ? ([...life.hostPayoutParts] as Array<Record<string, unknown>>)
      : [];
    if (parts.length && row.partNumber != null) {
      const idx = parts.findIndex((part) => Number(part.n) === row.partNumber);
      if (idx >= 0) {
        const part = { ...parts[idx]! };
        if (typeof part.transferId === 'string' && part.transferId) return;
        part.transferId = transfer.id;
        part.sentAt = Date.parse(transfer.createdAt) || Date.now();
        parts[idx] = part;
        life.hostPayoutParts = parts;
      }
    }

    const existingHost =
      typeof life.hostTransferId === 'string' && life.hostTransferId.trim()
        ? life.hostTransferId.trim()
        : null;
    if (!existingHost || existingHost === after?.transferId) {
      // Only set booking-level hostTransferId for the trip slice.
      life.hostTransferId = transfer.id;
      life.hostTransferredAt = Date.parse(transfer.createdAt) || Date.now();
      if (!(Number(life.hostTransferAmountCents) > 0) && transfer.amountCents > 0) {
        life.hostTransferAmountCents = transfer.amountCents;
      }
      const status = String(life.hostPayoutStatus || '').toLowerCase();
      if (status !== 'paid') life.hostPayoutStatus = 'sent';
    }

    booking.lifecycle = life;
    await this.bookings.save(booking);
  }
}

function afterTripHostCents(after: Record<string, unknown> | null): number {
  if (!after) return 0;
  const status = String(after.status || '');
  if (status === 'none' || status === 'refunded' || status === 'declined') return 0;
  const direct = Number(after.hostCents);
  if (Number.isFinite(direct) && direct > 0) return Math.round(direct);
  const items = Array.isArray(after.items) ? after.items : [];
  return items.reduce(
    (sum, item) =>
      sum + Math.max(0, Math.round(Number((item as { hostCents?: number })?.hostCents) || 0)),
    0,
  );
}
