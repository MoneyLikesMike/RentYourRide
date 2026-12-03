import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { BookingsService } from './bookings.service';

/** Releases authorisations on requests the host did not answer in time. */
@Injectable()
export class RequestExpiryScheduler {
  private readonly log = new Logger(RequestExpiryScheduler.name);

  constructor(private readonly bookings: BookingsService) {}

  @Cron('*/5 * * * *')
  async expire(): Promise<void> {
    try {
      const count = await this.bookings.expireDueReplies(new Date());
      if (count) this.log.log(`Expired ${count} unanswered request(s)`);
    } catch (err) {
      this.log.warn('Request expiry failed', err instanceof Error ? err.message : err);
    }
  }
}
