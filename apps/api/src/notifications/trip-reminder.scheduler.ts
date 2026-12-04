import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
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

  @Cron(CronExpression.EVERY_30_MINUTES)
  async processTripReminders(): Promise<void> {
    try {
      await this.processBeginningSoon();
      await this.processEndingSoon();
      await this.processReplyReminders();
      await this.processTripOverdue();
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
      const end = this.bookingEndMs(b);
      if (end == null) continue;
      if (now >= end + overdueAfterMs) {
        this.notifications.tripOverdue(b.id);
        await this.notifications.markTripReminderSent(b.id, 'tripOverdueNotifiedAt');
      }
    }
  }
}
