import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BookingsService } from './bookings.service';

@Injectable()
export class AfterTripChargeScheduler {
  private readonly log = new Logger(AfterTripChargeScheduler.name);

  constructor(private readonly bookings: BookingsService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async retryDeclined(): Promise<void> {
    try {
      const tried = await this.bookings.retryDeclinedAfterTripCharges();
      if (tried) this.log.log(`Retried ${tried} declined after-trip charge(s)`);
      const payouts = await this.bookings.retryPendingAfterTripPayouts();
      if (payouts) this.log.log(`Retried ${payouts} pending after-trip payout(s)`);
      const trips = await this.bookings.retryPendingTripPayouts();
      if (trips) this.log.log(`Retried ${trips} pending trip payout(s)`);
    } catch (err) {
      this.log.warn('After-trip charge retry failed', err instanceof Error ? err.message : err);
    }
  }
}
