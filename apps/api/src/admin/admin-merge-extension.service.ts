import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Not, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { AdminAuditLogEntity } from '../entities/admin-audit-log.entity';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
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
    private readonly notifications: NotificationsService,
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

  /** The card to charge for extra days: the one the daily was booked with, else the parent's, else their default. */
  private async savedCardId(daily: BookingEntity, parent: BookingEntity): Promise<string | null> {
    const fromBooking = (b: BookingEntity) => {
      const id = (b.selectedPaymentMethod as { id?: unknown } | null)?.id;
      return typeof id === 'string' && id.startsWith('pm_') ? id : null;
    };
    const direct = fromBooking(daily) || fromBooking(parent);
    if (direct) return direct;
    try {
      return (await this.payments.defaultCardForGuest(daily.guestUserId)) || null;
    } catch (err) {
      this.log.warn(`Merge: could not read the guest's default card: ${err instanceof Error ? err.message : err}`);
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
      savedPaymentMethodId: await this.savedCardId(daily, parent),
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
            totalCents: plan.totalCents,
            hostShareCents: plan.hostShareCents,
            payout: plan.payout,
            parentStatusAfter: plan.parentStatusAfter,
            extra: plan.extra
              ? {
                  days: plan.extra.days,
                  gapHours: plan.extra.gapHours,
                  cents: plan.extra.cents,
                  hostShareCents: plan.extra.hostShareCents,
                  serviceFeeCents: plan.extra.serviceFeeCents,
                  startMs: plan.extra.startMs,
                  endMs: plan.extra.endMs,
                }
              : null,
          }
        : null,
    };
  }

  /**
   * Fold the daily into an extension on the parent. One transaction: either all of it happens or none.
   * The daily's payment becomes the extension's payment as it is. If the extension is longer than the daily
   * was priced for (hours between the two trips are paid), the extra days are charged to the guest's saved
   * card first, off-session, and recorded as their own extension. If that charge fails nothing is merged;
   * if anything after it fails the charge is refunded.
   */
  async merge(dailyId: string, parentId: string, admin: { id: string }) {
    const [dailyPre, parentPre] = await Promise.all([this.requireBooking(dailyId), this.requireBooking(parentId)]);
    const payment = await this.readPayment(dailyPre.stripePaymentIntentId?.trim() || null);

    let notice: Parameters<NotificationsService['tripsMerged']>[0] | null = null;
    const result = await this.dataSource.transaction(async (manager) => {
      let extensionId = '';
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

      // 0. The extra days, if any, are charged first. Nothing is written if the card says no.
      let gapCharge: { paymentIntentId: string; chargeId: string | null; amountCents: number } | null = null;
      if (plan.extra) {
        try {
          const charged = await this.payments.chargeOffSession({
            guestUserId: daily.guestUserId,
            paymentMethodId: plan.extra.paymentMethodId,
            amountCents: plan.extra.cents,
            description: `Extension of ${bookingTripNumber(parent.id)}: ${plan.extra.days} extra day${plan.extra.days === 1 ? '' : 's'} before ${bookingTripNumber(daily.id)}`,
            metadata: {
              bookingId: parent.id,
              dailyBookingId: daily.id,
              purpose: 'merge_gap_extension',
            },
            // Each attempt is its own charge: a declined card must not replay the decline for the next try.
            idempotencyKey: `${daily.id}_merge_gap_${parent.id}_${plan.extra.cents}_${plan.extra.paymentMethodId}_${nowMs}`,
          });
          gapCharge = {
            paymentIntentId: charged.paymentIntentId,
            chargeId: charged.chargeId,
            amountCents: charged.amountCents,
          };
        } catch (err) {
          const why = err instanceof Error && err.message ? err.message : 'The charge did not go through.';
          const message = `The guest's saved card was not charged ${(plan.extra.cents / 100).toLocaleString('en-CA', { style: 'currency', currency: 'CAD' })} for the extra ${plan.extra.days} day${plan.extra.days === 1 ? '' : 's'}: ${why} Nothing was merged.`;
          throw new BadRequestException({ message, problems: [message], cardDeclined: (err as { cardDeclined?: boolean })?.cardDeclined === true });
        }
      }

      try {
        // 1. The extensions on the parent. With gap days there are two: the gap days (own charge), then the daily's days.
        let gapExtId: string | null = null;
        if (plan.extra && gapCharge) {
          const gapExt = manager.create(BookingExtensionEntity, {
            bookingId: parent.id,
            previousEndMs: String(plan.extra.startMs),
            newEndMs: String(plan.extra.endMs),
            status: 'approved',
            pricing: plan.extra.pricing,
            stripePaymentIntentId: gapCharge.paymentIntentId,
            stripeChargeId: gapCharge.chargeId,
            hostPayoutStatus: plan.extra.hostShareCents > 0 ? 'scheduled' : null,
            hostPayoutCents: plan.extra.hostShareCents > 0 ? plan.extra.hostShareCents : null,
            hostPayoutScheduledAt: plan.extra.hostShareCents > 0 ? new Date(nowMs) : null,
            hostTransferId: null,
            guestMessage: null,
          });
          gapExtId = (await manager.save(BookingExtensionEntity, gapExt)).id;
        }
        const ext = manager.create(BookingExtensionEntity, {
          bookingId: parent.id,
          previousEndMs: String(plan.dailyPreviousEndMs),
          newEndMs: String(plan.newEndMs),
          status: 'approved',
          pricing: plan.extra ? plan.dailyExtensionPricing : plan.extensionPricing,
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
          {
            bookingId: daily.id,
            extensionId: savedExt.id,
            ...(gapExtId ? { gapExtensionId: gapExtId } : {}),
            mergedAt: nowMs,
            mergedBy: { type: 'admin', userId: admin.id },
          },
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
              gapExtensionId: gapExtId,
              paymentIntentId: plan.paymentIntentId,
              amountCents: plan.amountCents,
              extraCharge: gapCharge
                ? { paymentIntentId: gapCharge.paymentIntentId, amountCents: gapCharge.amountCents, days: plan.extra?.days }
                : null,
              daysAdded: plan.daysAdded,
              newEndMs: plan.newEndMs,
              hostPayout: plan.payout,
            }) as Record<string, unknown>,
          }),
        );

        extensionId = savedExt.id;
        notice = {
          bookingId: parent.id,
          newEndMs: plan.newEndMs,
          gapCents: gapCharge?.amountCents ?? 0,
          gapDays: plan.extra?.days ?? 0,
          movedCents: plan.amountCents,
          movedTripNumber: bookingTripNumber(daily.id),
          hostEarnMoreCents: plan.extra?.hostShareCents ?? 0,
        };
      } catch (err) {
        // The card was charged but the merge could not be written: give the money back.
        if (gapCharge) {
          try {
            await this.payments.refundBookingPayment(
              gapCharge.paymentIntentId,
              'Merge into extension failed; extra days not charged',
            );
          } catch (refundErr) {
            this.log.error(
              `Merge failed AND the refund of ${gapCharge.paymentIntentId} failed: ${refundErr instanceof Error ? refundErr.message : refundErr}`,
            );
          }
        }
        throw err;
      }

      this.log.log(
        `Merged ${bookingTripNumber(daily.id)} into ${bookingTripNumber(parent.id)} as extension ${extensionId} (admin ${admin.id}); payment ${plan.paymentIntentId} reused${gapCharge ? `, extra ${gapCharge.paymentIntentId}` : ''}`,
      );
      return {
        ok: true,
        dailyId: daily.id,
        parentId: parent.id,
        parentTrip: bookingTripNumber(parent.id),
        extensionId,
        daysAdded: plan.daysAdded,
        paymentIntentId: plan.paymentIntentId,
        payout: plan.payout,
        extraCharge: gapCharge
          ? { paymentIntentId: gapCharge.paymentIntentId, amountCents: gapCharge.amountCents, days: plan.extra?.days ?? 0 }
          : null,
      };
    });
    // After the transaction commits: email, push and an inbox note to both people, logged on the trip.
    if (notice) this.notifications.tripsMerged(notice);
    return result;
  }
}
