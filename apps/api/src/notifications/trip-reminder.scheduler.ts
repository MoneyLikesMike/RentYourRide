import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import {
  LATE_FOLLOW_UP_AFTER_MS,
  LATE_NOTICE_AFTER_MS,
  REMINDER_OFFSETS_MS,
  bookingUnderNewTerms,
} from '../policy/late-policy';
import { NotificationsService } from './notifications.service';

const MS_PER_HOUR = 60 * 60 * 1000;
const REMINDER_WINDOW_MS = 24 * MS_PER_HOUR;

@Injectable()
export class TripReminderScheduler {
  private readonly log = new Logger(TripReminderScheduler.name);

  constructor(
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    private readonly notifications: NotificationsService,
  ) {}

  /** Every 5 minutes: the 30-minute reminder and the grace-period notice need that precision. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async processTripReminders(): Promise<void> {
    try {
      await this.processBeginningSoon();
      await this.processEndingSoon();
      await this.processReplyReminders();
      await this.processTripOverdue();
      await this.processReturnNotices();
    } catch (err) {
      this.log.warn('Trip reminder cron failed', err instanceof Error ? err.message : err);
    }
  }

  private bookingStartMs(b: BookingEntity): number | null {
    const dates = b.bookingDates as { start?: number };
    return dates.start != null ? Number(dates.start) : null;
  }

  private bookingEndMs(b: BookingEntity): number | null {
    const dates = b.bookingDates as { end?: number };
    return dates.end != null ? Number(dates.end) : null;
  }

  private async processBeginningSoon(): Promise<void> {
    const now = Date.now();
    const rows = await this.bookings.find({
      where: { status: In(['confirmed', 'checkin_pending']) },
      select: ['id', 'bookingDates', 'lifecycle', 'status'],
    });
    for (const b of rows) {
      const lifecycle = (b.lifecycle ?? {}) as Record<string, unknown>;
      if (lifecycle.beginningSoonNotifiedAt) continue;
      const start = this.bookingStartMs(b);
      if (start == null) continue;
      const delta = start - now;
      if (delta > 0 && delta <= REMINDER_WINDOW_MS) {
        this.notifications.tripBeginningSoon(b.id);
        await this.notifications.markTripReminderSent(b.id, 'beginningSoonNotifiedAt');
      }
    }
  }

  private async processEndingSoon(): Promise<void> {
    const now = Date.now();
    const rows = await this.bookings.find({
      where: { status: In(['active', 'checkout_pending']) },
      select: ['id', 'bookingDates', 'lifecycle', 'status'],
    });
    for (const b of rows) {
      const lifecycle = (b.lifecycle ?? {}) as Record<string, unknown>;
      if (lifecycle.endingSoonNotifiedAt) continue;
      const end = this.bookingEndMs(b);
      if (end == null) continue;
      const delta = end - now;
      if (delta > 0 && delta <= REMINDER_WINDOW_MS) {
        this.notifications.tripEndingSoon(b.id);
        await this.notifications.markTripReminderSent(b.id, 'endingSoonNotifiedAt');
      }
    }
  }

  /** 2h before replyDeadline while still pending_host. */
  private async processReplyReminders(): Promise<void> {
    const now = Date.now();
    const windowMs = 2 * MS_PER_HOUR;
    const rows = await this.bookings.find({
      where: { status: 'pending_host' },
      select: ['id', 'replyDeadline', 'lifecycle', 'status'],
    });
    for (const b of rows) {
      const lifecycle = (b.lifecycle ?? {}) as Record<string, unknown>;
      if (lifecycle.replyReminderNotifiedAt) continue;
      const deadline = b.replyDeadline ? b.replyDeadline.getTime() : 0;
      if (!deadline) continue;
      const delta = deadline - now;
      if (delta > 0 && delta <= windowMs) {
        this.notifications.requestReplyReminder(b.id);
        await this.notifications.markTripReminderSent(b.id, 'replyReminderNotifiedAt');
      }
    }
  }

  /** 15 min past return, guest hasn't checked out. */
  private async processTripOverdue(): Promise<void> {
    const now = Date.now();
    const overdueAfterMs = 15 * 60 * 1000;
    const rows = await this.bookings.find({
      where: {
        status: In(['active', 'checkout_pending', 'extended', 'extension_declined']),
      },
      select: ['id', 'bookingDates', 'lifecycle', 'status'],
    });
    for (const b of rows) {
      const lifecycle = (b.lifecycle ?? {}) as Record<string, unknown>;
      if (lifecycle.tripOverdueNotifiedAt) continue;
      if (lifecycle.guestCheckedOutAt) continue;
      // New-Terms bookings get the late notice at the end of the grace period instead.
      if (bookingUnderNewTerms(lifecycle)) continue;
      const end = this.bookingEndMs(b);
      if (end == null) continue;
      if (now >= end + overdueAfterMs) {
        this.notifications.tripOverdue(b.id);
        await this.notifications.markTripReminderSent(b.id, 'tripOverdueNotifiedAt');
      }
    }
  }

  /**
   * New-Terms bookings (see policy/rental-policy.mjs): reminders 2 h and 30 min before the return time,
   * a late notice to the guest and host at the end of the grace period, and a follow-up two hours late.
   * Each goes out once per return time, so an extension gets fresh reminders for the new time.
   */
  private async processReturnNotices(): Promise<void> {
    const now = Date.now();
    const rows = await this.bookings.find({
      where: { status: In(['active', 'extended', 'extension_declined', 'checkout_pending']) },
      select: ['id', 'bookingDates', 'lifecycle', 'status'],
    });
    for (const b of rows) {
      const lifecycle = (b.lifecycle ?? {}) as Record<string, unknown>;
      if (!bookingUnderNewTerms(lifecycle) || lifecycle.guestCheckedOutAt) continue;
      const end = this.bookingEndMs(b);
      if (end == null) continue;
      const sent = (lifecycle.returnNotices ?? {}) as Record<string, number>;
      const seen = (kind: string) => sent[`${kind}:${end}`] != null;
      const mark = async (kind: string) =>
        this.notifications.markReturnNoticeSent(b.id, `${kind}:${end}`);

      const untilEnd = end - now;
      if (untilEnd > 0) {
        const [twoHours, thirtyMinutes] = REMINDER_OFFSETS_MS;
        // Only the closest reminder that applies: a trip that starts inside 2 h gets no stale "2 hours" notice.
        if (thirtyMinutes != null && untilEnd <= thirtyMinutes) {
          if (!seen('reminder30m')) {
            this.notifications.tripReturnNotice(b.id, 'reminder30m', end);
            await mark('reminder30m');
            await mark('reminder2h');
          }
        } else if (twoHours != null && untilEnd <= twoHours && !seen('reminder2h')) {
          this.notifications.tripReturnNotice(b.id, 'reminder2h', end);
          await mark('reminder2h');
        }
        continue;
      }
      const late = now - end;
      if (late >= LATE_FOLLOW_UP_AFTER_MS) {
        if (!seen('followUpGuest')) {
          this.notifications.tripReturnNotice(b.id, 'followUpGuest', end);
          await mark('followUpGuest');
          // A trip found already this late skips the grace-period notice; the follow-up covers it.
          await mark('lateHost');
        }
      } else if (late >= LATE_NOTICE_AFTER_MS && !seen('lateHost')) {
        this.notifications.tripReturnNotice(b.id, 'lateHost', end);
        await mark('lateHost');
      }
    }
  }
}
