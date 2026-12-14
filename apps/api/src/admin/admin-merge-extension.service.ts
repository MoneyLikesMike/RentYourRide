import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { AdminAuditLogEntity } from '../entities/admin-audit-log.entity';
import { PaymentsService } from '../payments/payments.service';
import { DATE_BLOCKING_BOOKING_STATUSES } from '../bookings/booking-date-ranges';
import { mergeExtensionIntoTrip } from '../bookings/extension-quote';
import { bookingTripNumber, mergeStamp } from '../bookings/merged-booking';
import { ymdInZone } from '../bookings/booking-time';
import { sanitizeForAdminAudit } from './admin-sanitize';
import {
  MERGE_PARENT_STATUSES,
  planMergeIntoExtension,
  type MergeBookingFacts,
  type MergeFacts,
  type MergePaymentFacts,
  type MergeVerdict,
} from './merge-into-extension';

function facts(b: BookingEntity): MergeBookingFacts {
  return {
    id: b.id,
    status: b.status,
    guestUserId: b.guestUserId,
    hostUserId: b.hostUserId,
    listingId: b.listingId,
    stripePaymentIntentId: b.stripePaymentIntentId ?? null,
    bookingDates: (b.bookingDates ?? null) as Record<string, unknown> | null,
    pricing: (b.pricing ?? null) as Record<string, unknown> | null,
    lifecycle: (b.lifecycle ?? null) as Record<string, unknown> | null,
  };
}

function row(b: BookingEntity) {
  const dates = (b.bookingDates ?? {}) as { start?: number; end?: number };
  return {
    id: b.id,
    tripNumber: bookingTripNumber(b.id),
    status: b.status,
    startMs: Number(dates.start) || null,
    endMs: Number(dates.end) || null,
    grandTotal: Number((b.pricing as { grandTotal?: unknown } | null)?.grandTotal) || 0,
  };
}

@Injectable()
export class AdminMergeExtensionService {
  private readonly log = new Logger(AdminMergeExtensionService.name);

  constructor(
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingExtensionEntity)
    private readonly extensions: Repository<BookingExtensionEntity>,
    private readonly payments: PaymentsService,
    private readonly dataSource: DataSource,
  ) {}

  private async requireBooking(id: string, repo: Repository<BookingEntity> | EntityManager = this.bookings) {
    const booking =
      repo instanceof EntityManager
        ? await repo.findOne(BookingEntity, { where: { id } })
        : await repo.findOne({ where: { id } });
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  /** Trips this daily could be merged into: same guest and ride, upcoming or under way. */
  async candidates(dailyId: string) {
    const daily = await this.requireBooking(dailyId);
    const rows = await this.bookings.find({
      where: {
        guestUserId: daily.guestUserId,
        listingId: daily.listingId,
        status: In([...MERGE_PARENT_STATUSES]),
        id: Not(daily.id),
      },
    });
    return {
      daily: row(daily),
      eligibleDaily: daily.status === 'confirmed',
      parents: rows.map(row).sort((a, b) => (a.endMs ?? 0) - (b.endMs ?? 0)),
    };
  }

  private async readPayment(piId: string | null): Promise<MergePaymentFacts | null> {
    if (!piId || !this.payments.isConfigured()) return null;
    try {
      const pi = await this.payments.retrievePaymentIntent(piId);
      const charge = pi.latest_charge;
      return {
        id: pi.id,
        status: pi.status,
        amountCents: pi.amount ?? null,
        amountReceivedCents: pi.amount_received ?? null,
        currency: pi.currency ?? null,
        chargeId: !charge ? null : typeof charge === 'string' ? charge : charge.id,
        metadataGuestId: (pi.metadata?.guestId as string | undefined) ?? null,
      };
    } catch (err) {
      this.log.warn(`Merge preview: could not read ${piId}: ${err instanceof Error ? err.message : err}`);
      return null;
    }
  }

  private async gather(
    daily: BookingEntity,
    parent: BookingEntity,
    payment: MergePaymentFacts | null,
    manager?: EntityManager,
  ): Promise<MergeFacts> {
    const bookingsRepo = manager ? manager.getRepository(BookingEntity) : this.bookings;
    const extRepo = manager ? manager.getRepository(BookingExtensionEntity) : this.extensions;
    const piId = daily.stripePaymentIntentId?.trim() || null;
    const dates = (daily.bookingDates ?? {}) as { start?: number; end?: number };
    const parentEnd = Number((parent.bookingDates as { end?: number } | null)?.end);
    const dailyEnd = Number(dates.end);

    const [parentExtensions, sameListing, onPayment, extOnPayment] = await Promise.all([
      extRepo.find({ where: { bookingId: parent.id } }),
      bookingsRepo.find({ where: { listingId: parent.listingId, status: In(DATE_BLOCKING_BOOKING_STATUSES) } }),
      piId ? bookingsRepo.find({ where: { stripePaymentIntentId: piId } }) : Promise.resolve([] as BookingEntity[]),
      piId ? extRepo.find({ where: { stripePaymentIntentId: piId } }) : Promise.resolve([] as BookingExtensionEntity[]),
    ]);

    const overlapping = sameListing
      .filter((b) => b.id !== daily.id && b.id !== parent.id)
      .map((b) => {
        const d = (b.bookingDates ?? {}) as { start?: number; end?: number };
        return { id: b.id, startMs: Number(d.start), endMs: Number(d.end) };
      })
      .filter(
        (b) =>
          Number.isFinite(b.startMs) &&
          Number.isFinite(b.endMs) &&
          Number.isFinite(parentEnd) &&
          Number.isFinite(dailyEnd) &&
          b.startMs < dailyEnd &&
          b.endMs > parentEnd,
      );

    return {
      nowMs: Date.now(),
      daily: facts(daily),
      parent: facts(parent),
      parentExtensions: parentExtensions.map((e) => ({ id: e.id, status: e.status })),
      otherBookingsOnPayment: onPayment.filter((b) => b.id !== daily.id).map((b) => b.id),
      extensionsOnPayment: extOnPayment.map((e) => e.id),
      overlappingBookings: overlapping,
      payment,
      stripeConfigured: this.payments.isConfigured(),
    };
  }

  /** What the merge would do and what stands in the way. Reads only. */
  async preview(dailyId: string, parentId: string) {
    const [daily, parent] = await Promise.all([this.requireBooking(dailyId), this.requireBooking(parentId)]);
    const payment = await this.readPayment(daily.stripePaymentIntentId?.trim() || null);
    const verdict = planMergeIntoExtension(await this.gather(daily, parent, payment));
    return this.presentVerdict(daily, parent, verdict);
  }

  private presentVerdict(daily: BookingEntity, parent: BookingEntity, verdict: MergeVerdict) {
    const plan = verdict.plan;
    return {
      ok: verdict.ok,
      problems: verdict.problems,
      warnings: verdict.warnings,
      daily: row(daily),
      parent: row(parent),
      plan: plan
        ? {
            daysAdded: plan.daysAdded,
            parentDaysAfter: plan.parentDaysAfter,
            previousEndMs: plan.previousEndMs,
            newEndMs: plan.newEndMs,
            paymentIntentId: plan.paymentIntentId,
            amountCents: plan.amountCents,
            hostShareCents: plan.hostShareCents,
            payout: plan.payout,
            parentStatusAfter: plan.parentStatusAfter,
          }
        : null,
    };
  }

  /**
   * Fold the daily into an extension on the parent. One transaction: either all of it happens or none.
   * No Stripe call is made: the daily's payment becomes the extension's payment as it is.
   */
  async merge(dailyId: string, parentId: string, admin: { id: string }) {
    const [dailyPre, parentPre] = await Promise.all([this.requireBooking(dailyId), this.requireBooking(parentId)]);
    const payment = await this.readPayment(dailyPre.stripePaymentIntentId?.trim() || null);

    return this.dataSource.transaction(async (manager) => {
      // Lock both rows so nothing else changes them while we decide and write.
      const lock = { mode: 'pessimistic_write' as const };
      const [first, second] = [dailyId, parentId].sort();
      await manager.findOne(BookingEntity, { where: { id: first }, lock });
      await manager.findOne(BookingEntity, { where: { id: second }, lock });
      const daily = await this.requireBooking(dailyId, manager);
      const parent = await this.requireBooking(parentId, manager);

      const verdict = planMergeIntoExtension(await this.gather(daily, parent, payment, manager));
      if (!verdict.ok || !verdict.plan) {
        throw new BadRequestException({
          message: verdict.problems[0] || 'These trips cannot be merged.',
          problems: verdict.problems,
        });
      }
      const plan = verdict.plan;
      const nowMs = Date.now();
      const beforeParent = { status: parent.status, bookingDates: parent.bookingDates, pricing: parent.pricing };
      const beforeDaily = { status: daily.status, lifecycle: daily.lifecycle };

      // 1. The extension on the parent, paid by the daily's own payment.
      const ext = manager.create(BookingExtensionEntity, {
        bookingId: parent.id,
        previousEndMs: String(plan.previousEndMs),
        newEndMs: String(plan.newEndMs),
        status: 'approved',
        pricing: plan.extensionPricing,
        stripePaymentIntentId: plan.paymentIntentId,
        stripeChargeId: plan.chargeId,
        hostPayoutStatus: plan.payout.mode === 'none' ? null : plan.payout.mode === 'attach' ? 'paid' : 'scheduled',
        hostPayoutCents: plan.payout.mode === 'none' ? null : plan.payout.amountCents,
        hostPayoutScheduledAt: plan.payout.mode === 'none' ? null : new Date(nowMs),
        hostTransferId: plan.payout.mode === 'attach' ? plan.payout.transferId : null,
        guestMessage: null,
      });
      const savedExt = await manager.save(BookingExtensionEntity, ext);

      // 2. The parent now runs to the daily's end.
      const parentDates = { ...((parent.bookingDates ?? {}) as Record<string, unknown>) };
      const tz = typeof parentDates.timeZone === 'string' && parentDates.timeZone.trim() ? String(parentDates.timeZone) : 'America/Winnipeg';
      parentDates.end = plan.newEndMs;
      parentDates.endDate = plan.endDate || ymdInZone(plan.newEndMs, tz);
      if (plan.endTime) parentDates.endTime = plan.endTime;
      parent.bookingDates = parentDates as BookingEntity['bookingDates'];
      parent.pricing = mergeExtensionIntoTrip(
        (parent.pricing ?? {}) as Record<string, unknown>,
        plan.extensionPricing,
      ) as BookingEntity['pricing'];
      parent.status = plan.parentStatusAfter as BookingEntity['status'];
      const parentLife = { ...((parent.lifecycle ?? {}) as Record<string, unknown>) };
      const folded = Array.isArray(parentLife.mergedDailies) ? (parentLife.mergedDailies as unknown[]) : [];
      parentLife.mergedDailies = [
        ...folded,
        { bookingId: daily.id, extensionId: savedExt.id, mergedAt: nowMs, mergedBy: { type: 'admin', userId: admin.id } },
      ];
      parent.lifecycle = parentLife as BookingEntity['lifecycle'];
      await manager.save(BookingEntity, parent);

      // 3. The daily is cancelled and says where it went. No refund, no cancel flow.
      daily.status = 'cancelled';
      daily.lifecycle = {
        ...((daily.lifecycle ?? {}) as Record<string, unknown>),
        ...mergeStamp({
          targetBookingId: parent.id,
          extensionId: savedExt.id,
          nowMs,
          by: { type: 'admin', userId: admin.id },
        }),
        cancelledReason: 'merged_as_extension',
        cancelledAt: nowMs,
      } as BookingEntity['lifecycle'];
      await manager.save(BookingEntity, daily);

      // 4. Audit, in the same transaction.
      await manager.save(
        AdminAuditLogEntity,
        manager.create(AdminAuditLogEntity, {
          adminUserId: admin.id,
          action: 'merge_into_extension',
          targetType: 'booking',
          targetId: daily.id,
          beforeJson: sanitizeForAdminAudit({ daily: beforeDaily, parent: beforeParent }) as Record<string, unknown>,
          afterJson: sanitizeForAdminAudit({
            dailyTrip: bookingTripNumber(daily.id),
            parentTrip: bookingTripNumber(parent.id),
            parentId: parent.id,
            extensionId: savedExt.id,
            paymentIntentId: plan.paymentIntentId,
            amountCents: plan.amountCents,
            daysAdded: plan.daysAdded,
            newEndMs: plan.newEndMs,
            hostPayout: plan.payout,
          }) as Record<string, unknown>,
        }),
      );

      this.log.log(
        `Merged ${bookingTripNumber(daily.id)} into ${bookingTripNumber(parent.id)} as extension ${savedExt.id} (admin ${admin.id}); payment ${plan.paymentIntentId} reused`,
      );
      return {
        ok: true,
        dailyId: daily.id,
        parentId: parent.id,
        parentTrip: bookingTripNumber(parent.id),
        extensionId: savedExt.id,
        daysAdded: plan.daysAdded,
        paymentIntentId: plan.paymentIntentId,
        payout: plan.payout,
      };
    });
  }
}
