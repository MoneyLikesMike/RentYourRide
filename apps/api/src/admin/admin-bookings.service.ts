import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import moment from 'moment-timezone';
import { BookingEntity } from '../entities/booking.entity';
import { BookingChargeAttemptEntity } from '../entities/booking-charge-attempt.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { ConversationEntity } from '../entities/conversation.entity';
import { MessageEntity } from '../entities/message.entity';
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
  rideDisplayName,
} from './admin.mapper';
import { SortOrder } from '../common/pagination.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';
import { AdminPayoutsService } from './admin-payouts.service';
import { ADMIN_OVERVIEW_TZ } from './admin-overview-period';
import {
  hostPayoutScheduleForBooking,
  breakdownHoldOpen,
  payoutFigures,
  bookedTripDays,
} from '../bookings/host-payout-schedule';
import { payoutHeldUntilEnd } from '../bookings/trip-completion';
import { mergedByLabel, mergedViewOf } from '../bookings/merged-booking';
import { TRIP_IN_PROGRESS_STATUSES } from '../bookings/host-payout-schedule';
import { ADMIN_STATUS_TABS, isReturnOverdueRow, resolveAdminStatusFilter } from './admin-status-filter';
import { isInspectWaitingRow } from './admin-overview.service';
import { hostEarningsForPricing, hostNetDollarsForPricing } from '../bookings/host-earnings';
import { getTripBillingDays } from '../bookings/trip-billing-days';
import {
  extensionHostNetCents,
  guestPaidFromRecords,
  mergeGapCharges,
  type PaidExtension,
} from './admin-guest-paid';
import {
  buildBookingTimeline,
  chargeKeyLabel,
  formatCardLabel,
  guestPaidSplit,
  hostPayoutPlainLabel,
  hostPayoutSlices,
  mapPaymentMethodSnapshot,
  msToIso,
  notifyChannelLabel,
  notifyTemplateLabel,
  readingsPayload,
  toEpochMs,
} from './admin-booking-detail';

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
  private readonly log = new Logger(AdminBookingsService.name);
  private readonly pmCache = new Map<string, { brand: string; last4: string | null }>();

  constructor(
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingChargeAttemptEntity)
    private readonly chargeAttempts: Repository<BookingChargeAttemptEntity>,
    @InjectRepository(BookingExtensionEntity)
    private readonly extensions: Repository<BookingExtensionEntity>,
    @InjectRepository(ConversationEntity)
    private readonly conversations: Repository<ConversationEntity>,
    @InjectRepository(MessageEntity)
    private readonly messages: Repository<MessageEntity>,
    @InjectRepository(CreditLedgerEntity)
    private readonly credits: Repository<CreditLedgerEntity>,
    private readonly notifications: NotificationsService,
    private readonly payments: PaymentsService,
    private readonly payouts: AdminPayoutsService,
  ) {}

  async list(opts: AdminBookingsListOptionsDto) {
    const q = opts.q?.trim();
    // Trip # / text search looks across every status (SPEC A1.1).
    const filter = resolveAdminStatusFilter(q ? 'all' : opts.status);
    if (!filter) {
      throw new BadRequestException(
        `Unknown trip status "${opts.status}". Use one of: ${ADMIN_STATUS_TABS.join(', ')}.`,
      );
    }
    const statuses = filter.statuses;
    const qb = this.bookings
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.guest', 'guest')
      .leftJoinAndSelect('booking.host', 'host')
      .leftJoinAndSelect('booking.listing', 'listing');

    if (statuses?.length) {
      qb.where('booking.status IN (:...statuses)', { statuses });
    }

    if (q) {
      const compact = q.replace(/^ryr-/i, '').replace(/-/g, '').toLowerCase();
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
            .orWhere(`REPLACE(booking.id::text, '-', '') ILIKE :compact`, {
              compact: `%${compact}%`,
            })
            .orWhere(
              `LOWER(LEFT(REPLACE(booking.id::text, '-', ''), 4)) = :tripPrefix`,
              { tripPrefix: compact.slice(0, 4) },
            );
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

    if (opts.attention?.trim()) {
      const attention = opts.attention.trim().toLowerCase();
      const nowMs = Date.now();
      if (attention === 'returns_overdue') {
        // Out on the road and past the booked end. Same rule as the Overview card, so the count matches.
        const candidates = await this.bookings
          .createQueryBuilder('b')
          .select(['b.id', 'b.status', 'b.bookingDates'])
          .where('b.status IN (:...statuses)', { statuses: TRIP_IN_PROGRESS_STATUSES })
          .getMany();
        const ids = candidates.filter((b) => isReturnOverdueRow(b, nowMs)).map((b) => b.id);
        if (ids.length) qb.andWhere('booking.id IN (:...attentionIds)', { attentionIds: ids });
        else qb.andWhere('1 = 0');
      } else if (attention === 'awaiting_inspection') {
        // In return for 24h+ with no host return photos. Same rule as the Overview card.
        const candidates = await this.bookings
          .createQueryBuilder('b')
          .select(['b.id', 'b.lifecycle', 'b.updatedAt'])
          .where('b.status = :status', { status: 'checkout_pending' })
          .getMany();
        const ids = candidates
          .filter((b) => isInspectWaitingRow({ lifecycle: b.lifecycle, updatedAt: b.updatedAt }, nowMs))
          .map((b) => b.id);
        if (ids.length) qb.andWhere('booking.id IN (:...attentionIds)', { attentionIds: ids });
        else qb.andWhere('1 = 0');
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

    const conversationMessages = conversation
      ? await this.messages.find({
          where: { conversationId: conversation.id },
          relations: ['sender'],
          order: { createdAt: 'ASC' },
          take: 100,
        })
      : [];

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
      holdUntilEndMs: booking.status === 'completed' ? payoutHeldUntilEnd(booking, Date.now()) : null,
      nowMs: Date.now(),
    });

    const registration = toAdminBookingRegistration(booking);
    const reports = Array.isArray(lifecycle.reports) ? lifecycle.reports : [];
    const readings = readingsPayload(lifecycle);
    const listingTitle = rideDisplayName({
      title:
        (typeof snap.title === 'string' && snap.title) || booking.listing?.title || '',
      vehicleData:
        (snap.vehicleData as Record<string, unknown> | undefined) ??
        booking.listing?.vehicleData ??
        null,
      vehicleType:
        (typeof snap.vehicleType === 'string' && snap.vehicleType) ||
        booking.listing?.vehicleType ||
        null,
    });

    const paymentMethod = await this.resolvePaymentMethod(booking);
    const showCancellation = ['cancelled', 'declined', 'no_show'].includes(booking.status);
    const creditsDollars = creditRows
      .filter((row) => Number(row.amount) < 0)
      .reduce((sum, row) => sum + Math.abs(Number(row.amount) || 0), 0);
    const paidSplit = guestPaidFromRecords(pricing, extensions as unknown as PaidExtension[], {
      creditsDollars,
    });

    return {
      summary: {
        id: booking.id,
        tripNumber: tripNumber(booking.id),
        status: booking.status,
        listingTitle,
        listingCoverUrl: listingCoverImageUrl(booking.listing),
        host: { id: booking.hostUserId, fullName: fullName(booking.host) },
        guest: { id: booking.guestUserId, fullName: fullName(booking.guest) },
        stripePaymentIntentId: booking.stripePaymentIntentId,
        conversationId: conversation?.id ?? null,
        mergedInto: adminMergedInto(lifecycle),
      },
      pricing: {
        ...pricing,
        guestTotalCents: guestTotalCentsFromPricing(pricing),
        hostEarningsDollars: hostNetDollarsForPricing(pricing),
        hostServiceFeeCents: hostEarningsForPricing(pricing).serviceFeeCents,
        tripDays,
        guestPaid: {
          ...guestPaidBreakdown(pricing, creditRows, paidSplit),
          split: paidSplit,
          lines: paidSplit.lines,
          linesSum: paidSplit.linesSum,
        },
      },
      paymentMethod: paymentMethod
        ? {
            ...paymentMethod,
            label: formatCardLabel(paymentMethod),
          }
        : null,
      chargeAttempts: [...charges.map((c) => ({
        id: c.id,
        chargeKey: c.chargeKey,
        chargeLabel: chargeKeyLabel(c.chargeKey),
        status: c.status,
        amountCents: c.amountCents,
        attemptCount: c.attemptCount,
        paymentIntentId: c.paymentIntentId,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        canRefund: c.status !== 'refunded' && !!c.chargeKey,
      })), ...mergeGapCharges(extensions as unknown as PaidExtension[])],
      extensions: extensions.map((e) => {
        const previousEndMs = toEpochMs(e.previousEndMs);
        const newEndMs = toEpochMs(e.newEndMs);
        const extPricing = (e.pricing ?? {}) as Record<string, unknown>;
        const days =
          Number(extPricing.tripDays) ||
          getTripBillingDays(previousEndMs ?? 0, newEndMs ?? 0);
        return {
          id: e.id,
          status: e.status,
          previousEndMs,
          newEndMs,
          days,
          priceCents: guestTotalCentsFromPricing(extPricing),
          hostPayoutStatus: e.hostPayoutStatus,
          hostPayoutCents: e.hostPayoutCents,
          hostTransferId: e.hostTransferId,
          createdAt: e.createdAt,
        };
      }),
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
      cancellation: showCancellation
        ? {
            declineReason: booking.declineReason,
            cancelledBy: mergedCancelledBy(lifecycle) ?? lifecycle.cancelledBy ?? lifecycle.cancelledByRole ?? null,
            cancelledAt: msToIso(lifecycle.cancelledAt) ?? msToIso(lifecycle.declinedAt),
            policy: lifecycle.cancellationPolicy ?? lifecycle.cancelPolicy ?? null,
            refundCents: lifecycle.cancelRefundCents ?? null,
          }
        : null,
      hostPayout: await (async () => {
        const after = (lifecycle.afterTripCharges ?? null) as {
          transferId?: string;
        } | null;
        const afterTransfer = after?.transferId?.trim() || null;
        const hostTransferRaw =
          typeof lifecycle.hostTransferId === 'string'
            ? lifecycle.hostTransferId.trim()
            : '';
        const tripTransfer =
          hostTransferRaw && hostTransferRaw !== afterTransfer ? hostTransferRaw : null;
        // The trip's host earnings already include its extensions; the trip slice is what is left once each
        // extension is listed on its own, so the parts add up to the host's total.
        const extensionNetCents = (extensions as unknown as PaidExtension[])
          .filter((e) => e.status === 'approved')
          .reduce((sum, e) => sum + extensionHostNetCents(e), 0);
        const payoutSlices = hostPayoutSlices({
          lifecycle,
          tripAmountCents: Math.max(0, figures.hostNetCents - extensionNetCents),
          extensions,
        });
        let slices = payoutSlices.slices;
        let label = hostPayoutPlainLabel({
          kind: 'trip',
          status: lifecycle.hostPayoutStatus as string | null,
          transferId: tripTransfer,
          transferredAt: tripTransfer
            ? lifecycle.hostTransferredAt ?? lifecycle.hostPayoutSentAt
            : null,
          nextRetryAt: lifecycle.hostNextPayoutRetryAt,
          supportFlaggedAt: lifecycle.hostPayoutSupportFlaggedAt,
          heldUntilMs: schedule.heldUntilEnd ? schedule.releaseBy : null,
          scheduledAt:
            lifecycle.hostPayoutScheduledAt ??
            lifecycle.hostPayoutPendingSince ??
            lifecycle.hostNextPayoutRetryAt,
        });
        try {
          const built = await this.payouts.buildPayoutRowsWithUnmatched({
            allowWriteBack: false,
          });
          const forBooking = built.rows.filter((row) => row.bookingId === booking.id);
          const mismatchRows = forBooking.filter((row) => row.status === 'amount_mismatch');
          if (mismatchRows.length) {
            slices = slices.map((slice) => {
              const match = mismatchRows.find((row) => {
                if (row.kind !== slice.kind) return false;
                if (slice.kind === 'trip' && row.partNumber != null) {
                  const partMatch = /part\s+(\d+)/i.exec(slice.label || '');
                  const slicePart = partMatch ? Number(partMatch[1]) : 1;
                  return row.partNumber === slicePart;
                }
                return true;
              });
              if (!match) return slice;
              return {
                ...slice,
                status: 'amount_mismatch',
                statusLabel:
                  match.reason ||
                  `Amount mismatch · row $${(slice.amountCents / 100).toFixed(2)} · transfer $${(
                    (match.transferAmountCents ?? 0) / 100
                  ).toFixed(2)}`,
                transferId: match.transferId,
                transferAmountCents: match.transferAmountCents ?? null,
              };
            });
            label = mismatchRows[0]!.reason || 'Amount mismatch';
          }
        } catch {
          // Trip detail still renders lifecycle payout if Stripe match fails.
        }
        return {
          status: slices.some((s) => s.status === 'amount_mismatch')
            ? 'amount_mismatch'
            : (lifecycle.hostPayoutStatus ?? null),
          label,
          heldUntil: schedule.heldUntilEnd && schedule.releaseBy ? new Date(schedule.releaseBy).toISOString() : null,
          summaryLabel: payoutSlices.summaryLabel,
          slices,
          schedule,
          parts: lifecycle.hostPayoutParts ?? [],
          transferId: tripTransfer,
          supportFlaggedAt: lifecycle.hostPayoutSupportFlaggedAt ?? null,
          nextRetryAt: lifecycle.hostNextPayoutRetryAt ?? null,
        };
      })(),
      timeline: buildBookingTimeline(lifecycle, booking, extensions),
      checkInAndReturn: {
        hostCheckIn: mapLifecycleRegistration(lifecycle, 'host', 'checkIn'),
        guestCheckIn: mapLifecycleRegistration(lifecycle, 'guest', 'checkIn'),
        hostReturn: mapLifecycleRegistration(lifecycle, 'host', 'checkOut'),
        guestReturn: mapLifecycleRegistration(lifecycle, 'guest', 'checkOut'),
        readings,
      },
      reports: reports.map((item, index) => sanitizeReport(item, index)),
      helpRequests: conversationMessages
        .filter((m) => (m.metadata as { event?: string } | null)?.event === 'after_trip_charges_help')
        .map((m) => ({
          id: m.id,
          text: m.text,
          createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
          event: 'after_trip_charges_help',
        })),
      agreement: {
        host: {
          signerName:
            (lifecycle.hostAgreementSignerName as string | undefined) ||
            (lifecycle.hostRentalAgreementSignerName as string | undefined) ||
            null,
          signedAt: msToIso(lifecycle.hostAgreementSignedAt),
          termsVersion:
            (lifecycle.hostAgreementTermsVersion as string | undefined) ||
            (lifecycle.rentalTermsVersion as string | undefined) ||
            null,
        },
        guest: {
          signerName:
            (lifecycle.guestAgreementSignerName as string | undefined) ||
            (lifecycle.guestRentalAgreementSignerName as string | undefined) ||
            null,
          signedAt: msToIso(
            lifecycle.guestAgreementSignedAt ?? lifecycle.agreementSignedAt,
          ),
          termsVersion:
            (lifecycle.guestAgreementTermsVersion as string | undefined) ||
            (lifecycle.rentalTermsVersion as string | undefined) ||
            null,
        },
        sections: registration.agreementSections ?? null,
      },
      conversation: conversation
        ? {
            id: conversation.id,
            messages: conversationMessages.map((m) => {
              const automatic =
                m.type === 'system' ||
                !m.senderUserId ||
                /^(system|ryr|rent\s*your\s*ride)$/i.test(fullName(m.sender) || '');
              return {
                id: m.id,
                text: m.text,
                type: m.type,
                createdAt: m.createdAt,
                senderUserId: m.senderUserId,
                senderFullName: automatic ? 'Rent Your Ride' : fullName(m.sender) || 'Member',
              };
            }),
          }
        : null,
      notifyAttempts: notifyAttempts.map((row) => ({
        ...row,
        channelLabel: notifyChannelLabel(row.channel),
        templateLabel: row.templateLabel || notifyTemplateLabel(row),
      })),
    };
  }

  private async resolvePaymentMethod(booking: BookingEntity) {
    const snap = mapPaymentMethodSnapshot(
      booking.selectedPaymentMethod as Record<string, unknown> | null,
    );
    if (snap?.brand && snap.brand !== 'Card' && snap.last4) return snap;

    const piId = booking.stripePaymentIntentId?.trim();
    if (!piId) return snap;

    const cached = this.pmCache.get(piId);
    if (cached) return cached;

    try {
      const pi = await this.payments.retrievePaymentIntent(piId);
      const pmId =
        typeof pi.payment_method === 'string'
          ? pi.payment_method
          : pi.payment_method && typeof pi.payment_method === 'object'
            ? pi.payment_method.id
            : null;
      if (!pmId || !booking.guestUserId) return snap;

      const fromCust = await this.payments.paymentMethodSnapshot(
        booking.guestUserId,
        pmId,
      );
      const resolved = {
        brand: String(fromCust.brand || 'Card'),
        last4: String(fromCust.last4 || '').replace(/\D/g, '').slice(-4) || null,
        walletType: (fromCust as { walletType?: string | null }).walletType ?? null,
      };
      resolved.brand = resolved.brand.charAt(0).toUpperCase() + resolved.brand.slice(1);
      this.pmCache.set(piId, resolved);
      booking.selectedPaymentMethod = {
        ...(booking.selectedPaymentMethod ?? {}),
        id: pmId,
        brand: resolved.brand,
        last4: resolved.last4,
        walletType: resolved.walletType,
      };
      await this.bookings.save(booking).catch((err) => {
        this.log.warn(
          `Could not cache payment method on booking ${booking.id}: ${
            err instanceof Error ? err.message : err
          }`,
        );
      });
      return resolved;
    } catch (err) {
      this.log.warn(
        `PaymentIntent ${piId} lookup failed: ${err instanceof Error ? err.message : err}`,
      );
    }
    return snap;
  }
}

function guestPaidBreakdown(
  pricing: Record<string, unknown>,
  creditRows: Array<{ amount: number | string }>,
  split?: ReturnType<typeof guestPaidSplit>,
) {
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const creditsDollars = creditRows
    .filter((r) => Number(r.amount) < 0)
    .reduce((sum, r) => sum + Math.abs(Number(r.amount) || 0), 0);
  const pricePerDay = num(pricing.pricePerDay);
  const tripDays = split?.hasExtension ? split.originalDays : num(pricing.tripDays);
  return {
    pricePerDay,
    tripDays,
    rateTimesDays:
      (split?.hasExtension ? split.originalRateTimesDays : null) ??
      (pricePerDay * tripDays || num(pricing.subtotal)),
    weeklyDiscount: num(pricing.weeklyDiscountAmount ?? pricing.weeklyDiscount),
    monthlyDiscount: num(pricing.monthlyDiscountAmount ?? pricing.monthlyDiscount),
    delivery: num(pricing.deliveryFee ?? pricing.selectedDeliveryFee),
    extras: num(pricing.extrasTotal ?? pricing.extrasFee),
    tripFee: num(pricing.tripFee ?? pricing.serviceFee),
    credits: creditsDollars || num(pricing.creditsApplied ?? pricing.travelCredit),
    extensionTotal: split?.hasExtension ? split.extensionTotal : 0,
    hasExtension: !!split?.hasExtension,
    originalTotal: split?.originalTotal ?? null,
    total: num(pricing.grandTotal ?? pricing.guestTotal ?? pricing.total),
  };
}

function sanitizeReport(item: unknown, index: number) {
  if (!item || typeof item !== 'object') return { id: index, raw: item };
  const row = item as Record<string, unknown>;
  const photoRaw = Array.isArray(row.photoUris)
    ? row.photoUris
    : Array.isArray(row.photos)
      ? row.photos
      : [];
  const photos = photoRaw
    .map((p) => {
      if (typeof p === 'string') return resolveImageUrl(p) || null;
      if (!p || typeof p !== 'object') return null;
      const row = p as Record<string, unknown>;
      const uri =
        (typeof row.uri === 'string' && row.uri) ||
        (typeof row.url === 'string' && row.url) ||
        (typeof row.photo === 'string' && row.photo) ||
        (typeof row.imageUrl === 'string' && row.imageUrl) ||
        '';
      return resolveImageUrl(uri) || null;
    })
    .filter((p): p is string => !!p);
  const issues = Array.isArray(row.issues)
    ? row.issues.map((i) => String(i))
    : row.issue
      ? [String(row.issue)]
      : [];
  const createdMs =
    typeof row.createdAt === 'number'
      ? row.createdAt
      : typeof row.reportedAt === 'number'
        ? row.reportedAt
        : null;
  const handledAt =
    typeof row.handledAt === 'number'
      ? new Date(row.handledAt).toISOString()
      : typeof row.handledAt === 'string'
        ? row.handledAt
        : null;
  return {
    id: row.id ?? index,
    issues,
    issue: issues[0] ?? row.issue ?? row.topic ?? null,
    note: row.note ?? row.message ?? '',
    reportedBy: row.reportedBy ?? row.role ?? null,
    reporterId: typeof row.userId === 'string' ? row.userId : null,
    reportedAt: createdMs ? new Date(createdMs).toISOString() : row.at ?? null,
    createdAt: createdMs ? new Date(createdMs).toISOString() : null,
    photos,
    handledAt,
    handledBy: typeof row.handledBy === 'string' ? row.handledBy : null,
  };
}
/** A trip folded into another trip's extension was cancelled by the merge, not by a person. */
function mergedCancelledBy(lifecycle: Record<string, unknown>): string | null {
  const view = mergedViewOf(lifecycle);
  if (!view) return null;
  const type = view.mergedBy?.type;
  return type === 'admin' ? 'Admin (merged)' : type === 'system' ? 'System (merged)' : 'Merged';
}

/** "Merged into RYR-xxxx" block for the admin trip page (null for a normal booking). */
function adminMergedInto(lifecycle: Record<string, unknown>) {
  const view = mergedViewOf(lifecycle);
  if (!view) return null;
  return {
    bookingId: view.bookingId,
    tripNumber: view.tripNumber,
    extensionId: view.extensionId,
    mergedAt: view.mergedAt ? new Date(view.mergedAt).toISOString() : null,
    by: mergedByLabel(view.mergedBy),
    note: `Merged into ${view.tripNumber}`,
  };
}
