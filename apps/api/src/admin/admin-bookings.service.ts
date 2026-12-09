import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import moment from 'moment-timezone';
import { BookingEntity } from '../entities/booking.entity';
import { BookingChargeAttemptEntity } from '../entities/booking-charge-attempt.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { ConversationEntity } from '../entities/conversation.entity';
import { CreditLedgerEntity } from '../entities/credit-ledger.entity';
import {
  AdminBookingsListOptionsDto,
  AdminBookingsPageOptionsDto,
  PaginatedDto,
  PageMetaDto,
} from '../common/pagination.dto';
import {
  AdminBookingStatusTab,
  BookingPhase,
  guestTotalCentsFromPricing,
  listingCoverImageUrl,
  mapLifecycleRegistration,
  statusesForAdminTab,
  statusesForPhase,
  toAdminBookingListRow,
  toAdminBookingRegistration,
  toAdminBookingRow,
  tripNumber,
  fullName,
  resolveImageUrl,
} from './admin.mapper';
import { SortOrder } from '../common/pagination.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { ADMIN_OVERVIEW_TZ } from './admin-overview-period';
import {
  hostPayoutScheduleForBooking,
  breakdownHoldOpen,
  payoutFigures,
  bookedTripDays,
} from '../bookings/host-payout-schedule';
import { hostEarningsForPricing, hostNetDollarsForPricing } from '../bookings/host-earnings';
import { getTripBillingDays } from '../bookings/trip-billing-days';

function bookingOrderField(field?: string): string {
  switch (field) {
    case 'hostName':
      return "CONCAT(host.first_name, ' ', host.last_name)";
    case 'guestName':
      return "CONCAT(guest.first_name, ' ', guest.last_name)";
    case 'requestStart':
    case 'requestEnd':
    case 'requestTime':
    default:
      return 'booking.createdAt';
  }
}

function parseSort(sort?: string): { field: string; order: SortOrder } {
  if (!sort?.trim()) return { field: 'booking.createdAt', order: SortOrder.DESC };
  const [rawField, rawOrder] = sort.split(':');
  const order = rawOrder?.toUpperCase() === 'ASC' ? SortOrder.ASC : SortOrder.DESC;
  const fieldMap: Record<string, string> = {
    createdAt: 'booking.createdAt',
    start: "CAST(booking.booking_dates->>'start' AS BIGINT)",
    end: "CAST(booking.booking_dates->>'end' AS BIGINT)",
    status: 'booking.status',
  };
  return { field: fieldMap[rawField] ?? 'booking.createdAt', order };
}

@Injectable()
export class AdminBookingsService {
  constructor(
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingChargeAttemptEntity)
    private readonly chargeAttempts: Repository<BookingChargeAttemptEntity>,
    @InjectRepository(BookingExtensionEntity)
    private readonly extensions: Repository<BookingExtensionEntity>,
    @InjectRepository(ConversationEntity)
    private readonly conversations: Repository<ConversationEntity>,
    @InjectRepository(CreditLedgerEntity)
    private readonly credits: Repository<CreditLedgerEntity>,
    private readonly notifications: NotificationsService,
  ) {}

  async list(opts: AdminBookingsListOptionsDto) {
    const tab = (opts.status?.trim() || 'all') as AdminBookingStatusTab;
    const statuses = statusesForAdminTab(tab);
    const qb = this.bookings
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.guest', 'guest')
      .leftJoinAndSelect('booking.host', 'host')
      .leftJoinAndSelect('booking.listing', 'listing');

    if (statuses?.length) {
      qb.where('booking.status IN (:...statuses)', { statuses });
    }

    const q = opts.q?.trim();
    if (q) {
      const compact = q.replace(/^ryr-/i, '').toLowerCase();
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(guest.first_name) LIKE :q', { q: `%${q.toLowerCase()}%` })
            .orWhere('LOWER(guest.last_name) LIKE :q', { q: `%${q.toLowerCase()}%` })
            .orWhere('LOWER(host.first_name) LIKE :q', { q: `%${q.toLowerCase()}%` })
            .orWhere('LOWER(host.last_name) LIKE :q', { q: `%${q.toLowerCase()}%` })
            .orWhere('LOWER(guest.email) LIKE :q', { q: `%${q.toLowerCase()}%` })
            .orWhere('LOWER(host.email) LIKE :q', { q: `%${q.toLowerCase()}%` })
            .orWhere('booking.id::text ILIKE :idq', { idq: `%${q}%` })
            .orWhere(`REPLACE(booking.id::text, '-', '') ILIKE :compact`, { compact: `%${compact}%` });
        }),
      );
    }

    if (opts.hostId?.trim()) {
      qb.andWhere('booking.host_user_id = :hostId', { hostId: opts.hostId.trim() });
    }
    if (opts.guestId?.trim()) {
      qb.andWhere('booking.guest_user_id = :guestId', { guestId: opts.guestId.trim() });
    }
    if (opts.city?.trim()) {
      qb.andWhere('LOWER(listing.city) LIKE :city', { city: `%${opts.city.trim().toLowerCase()}%` });
    }

    if (opts.from?.trim() || opts.to?.trim()) {
      const fromMs = opts.from?.trim()
        ? moment.tz(opts.from.trim(), 'YYYY-MM-DD', ADMIN_OVERVIEW_TZ).startOf('day').valueOf()
        : 0;
      const toMs = opts.to?.trim()
        ? moment.tz(opts.to.trim(), 'YYYY-MM-DD', ADMIN_OVERVIEW_TZ).endOf('day').valueOf()
        : Number.MAX_SAFE_INTEGER;
      qb.andWhere(`CAST(booking.booking_dates->>'start' AS BIGINT) BETWEEN :fromMs AND :toMs`, {
        fromMs,
        toMs,
      });
    }

    if (opts.hasReport) {
      qb.andWhere(`jsonb_array_length(COALESCE(booking.lifecycle->'reports', '[]'::jsonb)) > 0`);
    }

    if (opts.payout?.trim()) {
      const payout = opts.payout.trim().toLowerCase();
      if (payout === 'paid') {
        qb.andWhere(`booking.lifecycle->>'hostPayoutStatus' = 'paid'`);
      } else if (payout === 'waiting' || payout === 'pending') {
        qb.andWhere(
          `(COALESCE(booking.lifecycle->>'hostPayoutStatus', '') IN ('', 'pending') AND booking.status = 'completed')`,
        );
      } else if (payout === 'flagged' || payout === 'support') {
        qb.andWhere(`booking.lifecycle->>'hostPayoutStatus' = 'support'`);
      }
    }

    const { field, order } = parseSort(opts.sort);
    qb.orderBy(field, order);

    const [rows, itemCount] = await Promise.all([
      qb.clone().skip(opts.skip).take(opts.take).getMany(),
      qb.getCount(),
    ]);
    return new PaginatedDto(
      rows.map(toAdminBookingListRow),
      new PageMetaDto(opts, itemCount),
    );
  }

  async listByPhase(phase: BookingPhase, opts: AdminBookingsPageOptionsDto) {
    const statuses = statusesForPhase(phase);
    const qb = this.bookings
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.guest', 'guest')
      .leftJoinAndSelect('booking.host', 'host')
      .where('booking.status IN (:...statuses)', { statuses });

    if (opts.query?.trim()) {
      const q = `%${opts.query.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(guest.first_name) LIKE :q', { q })
            .orWhere('LOWER(guest.last_name) LIKE :q', { q })
            .orWhere('LOWER(host.first_name) LIKE :q', { q })
            .orWhere('LOWER(host.last_name) LIKE :q', { q })
            .orWhere('LOWER(guest.email) LIKE :q', { q })
            .orWhere('LOWER(host.email) LIKE :q', { q });
        }),
      );
    }

    const orderField = bookingOrderField(opts.field);
    const order = opts.order ?? SortOrder.DESC;
    qb.orderBy(orderField, order);

    const [rows, itemCount] = await Promise.all([
      qb.clone().skip(opts.skip).take(opts.take).getMany(),
      qb.getCount(),
    ]);
    return new PaginatedDto(
      rows.map(toAdminBookingRow),
      new PageMetaDto(opts, itemCount),
    );
  }

  async getRegistration(id: string) {
    const booking = await this.bookings.findOne({
      where: { id },
      relations: ['guest', 'host', 'listing'],
    });
    if (!booking) throw new NotFoundException('Booking not found');
    const notifyAttempts = await this.notifications.listDispatchLogForBooking(id);
    return { ...toAdminBookingRegistration(booking), notifyAttempts };
  }

  async getFull(id: string) {
    const booking = await this.bookings.findOne({
      where: { id },
      relations: ['guest', 'host', 'listing'],
    });
    if (!booking) throw new NotFoundException('Booking not found');

    const [charges, extensions, conversation, creditRows, notifyAttempts] = await Promise.all([
      this.chargeAttempts.find({ where: { bookingId: id }, order: { createdAt: 'ASC' } }),
      this.extensions.find({ where: { bookingId: id }, order: { createdAt: 'ASC' } }),
      this.conversations.findOne({ where: { bookingId: id } }),
      this.credits.find({
        where: { bookingId: id },
        order: { createdAt: 'ASC' },
      }),
      this.notifications.listDispatchLogForBooking(id),
    ]);

    const pricing = (booking.pricing ?? {}) as Record<string, unknown>;
    const dates = (booking.bookingDates ?? {}) as { start?: number; end?: number };
    const lifecycle = (booking.lifecycle ?? {}) as Record<string, unknown>;
    const snap = (booking.listingSnapshot ?? {}) as Record<string, unknown>;
    const tripDays =
      Number(pricing.tripDays) || getTripBillingDays(Number(dates.start), Number(dates.end));
    const startMs = Number(dates.start);
    const endMs = Number(dates.end);
    const figures = payoutFigures(pricing);
    const billedDays = bookedTripDays(
      { tripDays },
      Number.isFinite(startMs) ? startMs : 0,
      Number.isFinite(endMs) ? endMs : 0,
    );
    const schedule = hostPayoutScheduleForBooking({
      status: booking.status,
      startMs: Number.isFinite(startMs) ? startMs : 0,
      endMs: Number.isFinite(endMs) ? endMs : 0,
      actualEndMs: (lifecycle.hostCheckoutTripEndedAt as number | null) ?? null,
      tripDays: billedDays,
      ...figures,
      breakdownHostShareCents: Math.max(
        0,
        Math.round(Number((lifecycle.breakdownRefund as { hostShareCents?: number } | undefined)?.hostShareCents) || 0),
      ),
      breakdownHold: (lifecycle.breakdownHold as never) ?? null,
      parts: Array.isArray(lifecycle.hostPayoutParts) ? lifecycle.hostPayoutParts : [],
      hostTransferId: (lifecycle.hostTransferId as string | null) ?? null,
      hostTransferredAt: (lifecycle.hostTransferredAt as number | null) ?? null,
      nowMs: Date.now(),
    });

    const registration = toAdminBookingRegistration(booking);
    const paymentMethod = booking.selectedPaymentMethod as Record<string, unknown> | null;
    const reports = Array.isArray(lifecycle.reports) ? lifecycle.reports : [];

    return {
      summary: {
        id: booking.id,
        tripNumber: tripNumber(booking.id),
        status: booking.status,
        listingTitle: typeof snap.title === 'string' ? snap.title : booking.listing?.title ?? '',
        listingCoverUrl: listingCoverImageUrl(booking.listing),
        host: { id: booking.hostUserId, fullName: fullName(booking.host) },
        guest: { id: booking.guestUserId, fullName: fullName(booking.guest) },
        stripePaymentIntentId: booking.stripePaymentIntentId,
        conversationId: conversation?.id ?? null,
      },
      pricing: {
        ...pricing,
        guestTotalCents: guestTotalCentsFromPricing(pricing),
        hostEarningsDollars: hostNetDollarsForPricing(pricing),
        hostServiceFeeCents: hostEarningsForPricing(pricing).serviceFeeCents,
        tripDays,
      },
      paymentMethod: paymentMethod
        ? {
            brand: paymentMethod.brand ?? paymentMethod.cardBrand,
            last4: paymentMethod.last4 ?? paymentMethod.cardLast4,
          }
        : null,
      chargeAttempts: charges.map((c) => ({
        id: c.id,
        chargeKey: c.chargeKey,
        status: c.status,
        amountCents: c.amountCents,
        attemptCount: c.attemptCount,
        paymentIntentId: c.paymentIntentId,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
      extensions: extensions.map((e) => ({
        id: e.id,
        status: e.status,
        previousEndMs: e.previousEndMs,
        newEndMs: e.newEndMs,
        pricing: e.pricing,
        stripePaymentIntentId: e.stripePaymentIntentId,
        hostPayoutStatus: e.hostPayoutStatus,
        hostPayoutCents: e.hostPayoutCents,
        hostTransferId: e.hostTransferId,
        createdAt: e.createdAt,
      })),
      creditsUsed: creditRows
        .filter((row) => Number(row.amount) < 0)
        .map((row) => ({
          id: row.id,
          amount: row.amount,
          reason: row.reason,
          createdAt: row.createdAt,
        })),
      breakdown: {
        hold: lifecycle.breakdownHold ?? null,
        holdOpen: breakdownHoldOpen(lifecycle.breakdownHold as never, Date.now()),
        refund: lifecycle.breakdownRefund ?? null,
      },
      cancellation: {
        declineReason: booking.declineReason,
        cancelledBy: lifecycle.cancelledBy ?? lifecycle.cancelledByRole ?? null,
        cancelledAt: lifecycle.cancelledAt ?? null,
        policy: lifecycle.cancellationPolicy ?? lifecycle.cancelPolicy ?? null,
        refundCents: lifecycle.cancelRefundCents ?? null,
      },
      hostPayout: {
        status: lifecycle.hostPayoutStatus ?? null,
        schedule,
        parts: lifecycle.hostPayoutParts ?? [],
        transferId: lifecycle.hostTransferId ?? null,
        supportFlaggedAt: lifecycle.hostPayoutSupportFlaggedAt ?? null,
        nextRetryAt: lifecycle.hostNextPayoutRetryAt ?? null,
      },
      timeline: buildBookingTimeline(lifecycle, booking),
      checkInAndReturn: {
        hostCheckIn: mapLifecycleRegistration(lifecycle, 'host', 'checkIn'),
        guestCheckIn: mapLifecycleRegistration(lifecycle, 'guest', 'checkIn'),
        hostReturn: mapLifecycleRegistration(lifecycle, 'host', 'checkOut'),
        guestReturn: mapLifecycleRegistration(lifecycle, 'guest', 'checkOut'),
        readings: {
          checkIn: lifecycle.checkInReadings ?? lifecycle.hostCheckInReadings ?? null,
          return: lifecycle.returnReadings ?? lifecycle.hostReturnReadings ?? null,
        },
      },
      reports: reports.map((item, index) => sanitizeReport(item, index)),
      agreement: registration,
      notifyAttempts,
    };
  }
}

function msToIso(value: unknown): string | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n).toISOString();
}

function buildBookingTimeline(
  lifecycle: Record<string, unknown>,
  booking: BookingEntity,
): Array<{ key: string; at: string | null; label: string }> {
  const events: Array<{ key: string; at: string | null; label: string; sort: number }> = [
    { key: 'requested', at: booking.createdAt.toISOString(), label: 'Requested', sort: 1 },
    {
      key: 'accepted',
      at: msToIso(lifecycle.hostAcceptedAt ?? lifecycle.acceptedAt),
      label: booking.instantBooking ? 'Instant book' : 'Accepted',
      sort: 2,
    },
    {
      key: 'host_check_in',
      at: msToIso(lifecycle.hostCheckedInAt),
      label: 'Host check-in',
      sort: 5,
    },
    {
      key: 'guest_check_in',
      at: msToIso(lifecycle.guestCheckedInAt),
      label: 'Guest check-in',
      sort: 6,
    },
    {
      key: 'return',
      at: msToIso(lifecycle.guestReturnedAt ?? lifecycle.returnedAt),
      label: 'Return',
      sort: 7,
    },
    {
      key: 'closed',
      at: msToIso(lifecycle.completedAt ?? lifecycle.closedAt),
      label: 'Closed',
      sort: 8,
    },
    {
      key: 'payout_sent',
      at: msToIso(lifecycle.hostPayoutSentAt),
      label: 'Payout sent',
      sort: 9,
    },
  ];
  return events
    .filter((e) => e.at)
    .sort((a, b) => a.sort - b.sort)
    .map(({ key, at, label }) => ({ key, at, label }));
}

function sanitizeReport(item: unknown, index: number) {
  if (!item || typeof item !== 'object') return { id: index, raw: item };
  const row = item as Record<string, unknown>;
  const photos = Array.isArray(row.photos)
    ? row.photos.map((p) => (typeof p === 'string' ? resolveImageUrl(p) : p))
  : row.photos;
  return {
    id: row.id ?? index,
    issue: row.issue ?? row.topic,
    note: row.note ?? row.message,
    reportedBy: row.reportedBy ?? row.role,
    reportedAt: row.reportedAt ?? row.at,
    photos,
    handledAt: row.handledAt ?? null,
  };
}