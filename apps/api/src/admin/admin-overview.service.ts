import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { UserEntity } from '../entities/user.entity';
import { ListingEntity } from '../entities/listing.entity';
import { BookingChargeAttemptEntity } from '../entities/booking-charge-attempt.entity';
import { SupportCaseEntity } from '../entities/support-case.entity';
import { hostEarningsForPricing } from '../bookings/host-earnings';
import { breakdownHoldOpen, TRIP_IN_PROGRESS_STATUSES } from '../bookings/host-payout-schedule';
import moment from 'moment-timezone';
import {
  ADMIN_OVERVIEW_TZ,
  comparePeriod,
  overviewRangeFromQuery,
  winnipegDayKey,
} from './admin-overview-period';
import { rideDisplayName, tripNumber } from './admin.mapper';
import { AdminPayoutsService } from './admin-payouts.service';
import { bookingHasPayoutSignalSql } from './admin-list-queries';
import {
  bookingAppearsOnPayoutsTab,
  classifyAdminPayout,
  isAdminPayoutAttention,
} from './admin-payout-status';

const ON_ROAD_STATUSES = [
  'checkin_pending',
  'active',
  'extended',
  'extension_pending',
  'extension_declined',
];
const REQUEST_STATUSES = ['pending_host', 'awaiting_verification'];

export function dollarsCents(pricing: Record<string, unknown>): number {
  const n = Number(pricing.grandTotal ?? pricing.guestTotal ?? pricing.total ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function ryrRevenueCents(pricing: Record<string, unknown>): number {
  const tripFee = Number(pricing.tripFee ?? pricing.serviceFee ?? 0);
  const tripFeeCents = Number.isFinite(tripFee) ? Math.round(Math.max(0, tripFee) * 100) : 0;
  const hostFee = hostEarningsForPricing(pricing).serviceFeeCents;
  return tripFeeCents + hostFee;
}

/** Pure helper so overview attention math can be tested without TypeORM. */
export function isInspectWaitingRow(
  row: {
    lifecycle?: Record<string, unknown> | null;
    updatedAt?: Date | string | null;
  },
  nowMs: number,
): boolean {
  const life = (row.lifecycle ?? {}) as {
    hostReturnPhotos?: unknown[];
    hostCheckedOutAt?: number;
  };
  const hasHostReturn =
    (Array.isArray(life.hostReturnPhotos) && life.hostReturnPhotos.length > 0) ||
    !!life.hostCheckedOutAt;
  if (hasHostReturn) return false;
  const updatedMs =
    row.updatedAt instanceof Date
      ? row.updatedAt.getTime()
      : row.updatedAt
        ? new Date(row.updatedAt).getTime()
        : NaN;
  if (!Number.isFinite(updatedMs)) return false;
  return nowMs - updatedMs > 24 * 60 * 60 * 1000;
}

export function overviewTotalsFromSeed(seed: {
  bookings: Array<{ pricing?: Record<string, unknown> | null }>;
}): { grossBookingValueCents: number; ryrRevenueCents: number; bookingsMade: number } {
  let gross = 0;
  let ryr = 0;
  for (const row of seed.bookings) {
    const pricing = (row.pricing ?? {}) as Record<string, unknown>;
    gross += dollarsCents(pricing);
    ryr += ryrRevenueCents(pricing);
  }
  return {
    bookingsMade: seed.bookings.length,
    grossBookingValueCents: gross,
    ryrRevenueCents: ryr,
  };
}

@Injectable()
export class AdminOverviewService {
  constructor(
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    @InjectRepository(BookingChargeAttemptEntity)
    private readonly charges: Repository<BookingChargeAttemptEntity>,
    @InjectRepository(SupportCaseEntity)
    private readonly supportCases: Repository<SupportCaseEntity>,
    private readonly payoutAccounts: AdminPayoutsService,
  ) {}

  async getOverview(from?: string, to?: string) {
    const range = overviewRangeFromQuery(from, to);
    const nowMs = Date.now();

    const [
      bookingsCurrent,
      bookingsPrevious,
      completedCurrent,
      completedPrevious,
      grossCurrent,
      grossPrevious,
      ryrCurrent,
      ryrPrevious,
      membersCurrent,
      membersPrevious,
      listingsCurrent,
      listingsPrevious,
      licencesCurrent,
      licencesPrevious,
      onRoadNow,
      payoutsSentCurrent,
      payoutsSentPrevious,
      payoutsWaiting,
      chargeDeclines,
      breakdownOpen,
      payoutIssues,
      licenceStuck,
      supportNew,
      returnsOverdue,
      inspectWaiting,
      requestsExpiring,
      stripePastDue,
    ] = await Promise.all([
      this.countBookingsInRange(range.startUtc, range.endUtc),
      this.countBookingsInRange(range.previousStartUtc, range.previousEndUtc),
      this.countCompletedInRange(range.startUtc, range.endUtc),
      this.countCompletedInRange(range.previousStartUtc, range.previousEndUtc),
      this.sumGrossInRange(range.startUtc, range.endUtc),
      this.sumGrossInRange(range.previousStartUtc, range.previousEndUtc),
      this.sumRyrRevenueInRange(range.startUtc, range.endUtc),
      this.sumRyrRevenueInRange(range.previousStartUtc, range.previousEndUtc),
      this.countMembersInRange(range.startUtc, range.endUtc),
      this.countMembersInRange(range.previousStartUtc, range.previousEndUtc),
      this.countListingsPublishedInRange(range.startUtc, range.endUtc),
      this.countListingsPublishedInRange(range.previousStartUtc, range.previousEndUtc),
      this.countLicencesVerifiedInRange(range.startUtc, range.endUtc),
      this.countLicencesVerifiedInRange(range.previousStartUtc, range.previousEndUtc),
      this.bookings
        .createQueryBuilder('b')
        .where('b.status IN (:...onRoad)', { onRoad: ON_ROAD_STATUSES })
        .getCount(),
      this.sumHostPayoutsSentInRange(range.startUtc, range.endUtc),
      this.sumHostPayoutsSentInRange(range.previousStartUtc, range.previousEndUtc),
      this.countPayoutsWaiting(),
      this.countChargeAttention(),
      this.countBreakdownHoldsOpen(),
      this.countPayoutAttention(),
      this.countLicenceStuck(),
      this.supportCases.count(),
      this.countReturnsOverdue(nowMs),
      this.countInspectWaiting(nowMs),
      this.countRequestsExpiring(nowMs),
      this.payoutAccounts.countPastDue(),
    ]);

    const chart = await this.dailyChart(range.startUtc, range.endUtc);
    const latestActivity = await this.latestActivity();

    return {
      range: {
        from: range.labelFrom,
        to: range.labelTo,
        timeZone: 'America/Winnipeg',
      },
      kpis: {
        bookingsMade: comparePeriod(bookingsCurrent, bookingsPrevious),
        tripsOnRoadNow: { value: onRoadNow, previous: null, delta: null, deltaPct: null },
        tripsCompleted: comparePeriod(completedCurrent, completedPrevious),
        grossBookingValueCents: comparePeriod(grossCurrent, grossPrevious),
        ryrRevenueCents: comparePeriod(ryrCurrent, ryrPrevious),
        hostPayoutsSentCents: comparePeriod(payoutsSentCurrent, payoutsSentPrevious),
        hostPayoutsWaiting: { value: payoutsWaiting, previous: null, delta: null, deltaPct: null },
        newMembers: comparePeriod(membersCurrent, membersPrevious),
        newListingsPublished: comparePeriod(listingsCurrent, listingsPrevious),
        licencesVerified: comparePeriod(licencesCurrent, licencesPrevious),
      },
      needsAttention: {
        requestsExpiringWithin2h: requestsExpiring,
        returnsOverdue: returnsOverdue,
        returnedAwaitingInspection24h: inspectWaiting,
        declinedAfterTripOrExtensionCharges: chargeDeclines,
        breakdownHoldsOpen: breakdownOpen,
        hostPayoutsFailedOrFlagged: payoutIssues,
        stripeRequirementsPastDue: stripePastDue,
        newSupportCases: supportNew,
        tripReportsUnhandled: 0,
        licencesStuckOver48h: licenceStuck,
      },
      chart,
      latestActivity,
    };
  }

  private async countBookingsInRange(start: Date, end: Date): Promise<number> {
    return this.bookings
      .createQueryBuilder('b')
      .where('b.created_at >= :start AND b.created_at <= :end', { start, end })
      .getCount();
  }

  private async countCompletedInRange(start: Date, end: Date): Promise<number> {
    // Prefer trip completion time (checkout / completedAt), not row updated_at.
    return this.bookings
      .createQueryBuilder('b')
      .where('b.status = :status', { status: 'completed' })
      .andWhere(
        `COALESCE(
          CASE WHEN (b.lifecycle->>'completedAt') ~ '^[0-9]+$'
            THEN to_timestamp((b.lifecycle->>'completedAt')::double precision / 1000.0) END,
          CASE WHEN (b.lifecycle->>'hostCheckoutTripEndedAt') ~ '^[0-9]+$'
            THEN to_timestamp((b.lifecycle->>'hostCheckoutTripEndedAt')::double precision / 1000.0) END,
          CASE WHEN (b.lifecycle->>'closedAt') ~ '^[0-9]+$'
            THEN to_timestamp((b.lifecycle->>'closedAt')::double precision / 1000.0) END,
          b.updated_at
        ) BETWEEN :start AND :end`,
        { start, end },
      )
      .getCount();
  }

  private async sumGrossInRange(start: Date, end: Date): Promise<number> {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.pricing'])
      .where('b.created_at >= :start AND b.created_at <= :end', { start, end })
      .getMany();
    return rows.reduce((sum, b) => sum + dollarsCents((b.pricing ?? {}) as Record<string, unknown>), 0);
  }

  private async sumRyrRevenueInRange(start: Date, end: Date): Promise<number> {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.pricing'])
      .where('b.created_at >= :start AND b.created_at <= :end', { start, end })
      .getMany();
    return rows.reduce((sum, b) => sum + ryrRevenueCents((b.pricing ?? {}) as Record<string, unknown>), 0);
  }

  private async countMembersInRange(start: Date, end: Date): Promise<number> {
    return this.users
      .createQueryBuilder('u')
      .where('u.created_at >= :start AND u.created_at <= :end', { start, end })
      .getCount();
  }

  private async countListingsPublishedInRange(start: Date, end: Date): Promise<number> {
    return this.listings
      .createQueryBuilder('l')
      .where('l.published = true')
      .andWhere('l.created_at >= :start AND l.created_at <= :end', { start, end })
      .getCount();
  }

  private async countLicencesVerifiedInRange(start: Date, end: Date): Promise<number> {
    return this.users
      .createQueryBuilder('u')
      .where('u.license_verified = true')
      .andWhere('u.updated_at >= :start AND u.updated_at <= :end', { start, end })
      .getCount();
  }

  private async sumHostPayoutsSentInRange(start: Date, end: Date): Promise<number> {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.lifecycle'])
      .where(`b.lifecycle->>'hostPayoutStatus' = 'paid'`)
      .andWhere('b.updated_at >= :start AND b.updated_at <= :end', { start, end })
      .getMany();
    let cents = 0;
    for (const row of rows) {
      const life = (row.lifecycle ?? {}) as Record<string, unknown>;
      const parts = Array.isArray(life.hostPayoutParts) ? life.hostPayoutParts : [];
      for (const part of parts) {
        if (!part || typeof part !== 'object') continue;
        const p = part as { amountCents?: number; sentAt?: number | null };
        if (p.sentAt) cents += Number(p.amountCents) || 0;
      }
    }
    return cents;
  }

  private async countPayoutsWaiting(): Promise<number> {
    return this.bookings
      .createQueryBuilder('b')
      .where(
        `COALESCE(b.lifecycle->>'hostPayoutStatus', '') IN ('', 'pending', 'support')`,
      )
      .andWhere('b.status = :status', { status: 'completed' })
      .getCount();
  }

  private async countChargeAttention(): Promise<number> {
    return this.charges.count({
      where: [{ status: 'declined' }, { status: 'support' }],
    });
  }

  private async countBreakdownHoldsOpen(): Promise<number> {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.lifecycle'])
      .where(`b.lifecycle ? 'breakdownHold'`)
      .getMany();
    const nowMs = Date.now();
    return rows.filter((b) => {
      const hold = (b.lifecycle as { breakdownHold?: unknown } | null)?.breakdownHold;
      return breakdownHoldOpen(hold as never, nowMs);
    }).length;
  }

  private async countPayoutAttention(): Promise<number> {
    // Same classifyAdminPayout rules as the Payouts tab — failed + flagged only.
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.status', 'b.lifecycle', 'b.pricing'])
      .where(bookingHasPayoutSignalSql('b'))
      .getMany();
    let n = 0;
    for (const booking of rows) {
      const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
      if (
        !bookingAppearsOnPayoutsTab({
          bookingStatus: booking.status,
          hostPayoutStatus:
            typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
          transferId: typeof life.hostTransferId === 'string' ? life.hostTransferId : null,
          amountCents: Number(life.hostTransferAmountCents) || 0,
          supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
          nextRetryAt: life.hostNextPayoutRetryAt,
        })
      ) {
        continue;
      }
      const bucket = classifyAdminPayout({
        status: typeof life.hostPayoutStatus === 'string' ? life.hostPayoutStatus : null,
        transferId: typeof life.hostTransferId === 'string' ? life.hostTransferId : null,
        supportFlaggedAt: life.hostPayoutSupportFlaggedAt,
        nextRetryAt: life.hostNextPayoutRetryAt,
        scheduledAt: life.hostPayoutScheduledAt ?? life.hostPayoutPendingSince,
        pendingSince: life.hostPayoutPendingSince,
        stripeFailure:
          typeof life.hostPayoutFailureMessage === 'string'
            ? life.hostPayoutFailureMessage
            : null,
      });
      if (isAdminPayoutAttention(bucket)) n += 1;
    }
    return n;
  }

  private async countLicenceStuck(): Promise<number> {
    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000);
    return this.users
      .createQueryBuilder('u')
      .where('u.license_verified = false')
      .andWhere(
        `LOWER(COALESCE(u.license_verification_status, '')) IN ('pending_review', 'in_progress', 'in_review', 'submitted')`,
      )
      .andWhere('COALESCE(u.license_verification_updated_at, u.updated_at) < :cutoff', { cutoff })
      .getCount();
  }

  private async countReturnsOverdue(nowMs: number): Promise<number> {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.bookingDates', 'b.status'])
      .where('b.status IN (:...statuses)', { statuses: [...TRIP_IN_PROGRESS_STATUSES, 'checkout_pending'] })
      .getMany();
    return rows.filter((b) => {
      const dates = (b.bookingDates ?? {}) as { end?: number };
      const end = Number(dates.end);
      return Number.isFinite(end) && end < nowMs && b.status !== 'checkout_pending';
    }).length;
  }

  private async countInspectWaiting(nowMs: number): Promise<number> {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.lifecycle', 'b.status', 'b.updatedAt'])
      .where('b.status = :status', { status: 'checkout_pending' })
      .getMany();
    return rows.filter((b) =>
      isInspectWaitingRow(
        {
          lifecycle: b.lifecycle,
          updatedAt: b.updatedAt,
        },
        nowMs,
      ),
    ).length;
  }

  private async countRequestsExpiring(nowMs: number): Promise<number> {
    const in2h = new Date(nowMs + 2 * 60 * 60 * 1000);
    return this.bookings
      .createQueryBuilder('b')
      .where('b.status IN (:...statuses)', { statuses: REQUEST_STATUSES })
      .andWhere('b.reply_deadline IS NOT NULL')
      .andWhere('b.reply_deadline <= :in2h', { in2h })
      .andWhere('b.reply_deadline > :now', { now: new Date(nowMs) })
      .getCount();
  }

  private async dailyChart(start: Date, end: Date) {
    const rows = await this.bookings
      .createQueryBuilder('b')
      .select(['b.id', 'b.createdAt', 'b.pricing'])
      .where('b.created_at >= :start AND b.created_at <= :end', { start, end })
      .getMany();
    const byDay = new Map<string, { bookings: number; revenueCents: number }>();
    // Fill every Winnipeg calendar day in the range (including today with zeros).
    const startDay = moment(start).tz(ADMIN_OVERVIEW_TZ).startOf('day');
    const endDay = moment(end).tz(ADMIN_OVERVIEW_TZ).startOf('day');
    for (let d = startDay.clone(); d.isSameOrBefore(endDay, 'day'); d.add(1, 'day')) {
      byDay.set(d.format('YYYY-MM-DD'), { bookings: 0, revenueCents: 0 });
    }
    for (const row of rows) {
      if (!row.createdAt) continue;
      const day = winnipegDayKey(row.createdAt);
      const slot = byDay.get(day) ?? { bookings: 0, revenueCents: 0 };
      slot.bookings += 1;
      slot.revenueCents += dollarsCents((row.pricing ?? {}) as Record<string, unknown>);
      byDay.set(day, slot);
    }
    return [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, stats]) => ({ date, ...stats }));
  }

  private async latestActivity() {
    const [recentBookings, recentUsers, recentListings, recentCancels] = await Promise.all([
      this.bookings.find({
        order: { createdAt: 'DESC' },
        take: 8,
        relations: ['guest', 'host', 'listing'],
      }),
      this.users.find({ order: { createdAt: 'DESC' }, take: 5 }),
      this.listings.find({ order: { createdAt: 'DESC' }, take: 5, relations: ['host'] }),
      this.bookings.find({
        where: [{ status: 'cancelled' }, { status: 'declined' }],
        order: { updatedAt: 'DESC' },
        take: 5,
        relations: ['guest'],
      }),
    ]);
    const items: Array<Record<string, unknown>> = [];
    for (const b of recentBookings) {
      const snap = (b.listingSnapshot ?? {}) as Record<string, unknown>;
      items.push({
        type: 'booking_created',
        at: b.createdAt,
        bookingId: b.id,
        tripNumber: tripNumber(b.id),
        status: b.status,
        listingTitle: rideDisplayName({
          title:
            (typeof snap.title === 'string' && snap.title) || b.listing?.title || '',
          vehicleData:
            (snap.vehicleData as Record<string, unknown> | undefined) ??
            b.listing?.vehicleData ??
            null,
          vehicleType:
            (typeof snap.vehicleType === 'string' && snap.vehicleType) ||
            b.listing?.vehicleType ||
            null,
        }),
      });
    }
    for (const u of recentUsers) {
      items.push({
        type: 'member_joined',
        at: u.createdAt,
        userId: u.id,
        email: u.email,
      });
    }
    for (const l of recentListings) {
      items.push({
        type: l.published ? 'listing_published' : 'listing_created',
        at: l.createdAt,
        listingId: l.id,
        published: !!l.published,
        title: rideDisplayName({
          title: l.title,
          vehicleData: l.vehicleData,
          vehicleType: l.vehicleType,
        }),
      });
    }
    for (const b of recentCancels) {
      items.push({
        type: 'booking_cancelled',
        at: b.updatedAt,
        bookingId: b.id,
        tripNumber: tripNumber(b.id),
        status: b.status,
      });
    }
    items.sort((a, b) => new Date(String(b.at)).getTime() - new Date(String(a.at)).getTime());
    return items.slice(0, 20);
  }
}