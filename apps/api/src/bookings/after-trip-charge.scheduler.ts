import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BookingsService } from './bookings.service';

@Injectable()
export class AfterTripChargeScheduler {
  private readonly log = new Logger(AfterTripChargeScheduler.name);

  constructor(private readonly bookings: BookingsService) {}

  /** Hourly, so a finished week is paid soon after it ends and a 72-hour breakdown hold can release. */
  @Cron(CronExpression.EVERY_HOUR)
  async retryDeclined(): Promise<void> {
    try {
      const tried = await this.bookings.retryDeclinedAfterTripCharges();
      if (tried) this.log.log(`Retried ${tried} declined after-trip charge(s)`);
      // New-Terms bookings: charge an unclosed late return when the host's 24-hour window ends.
      const auto = await this.bookings.autoChargeLateReturns();
      if (auto) this.log.log(`Charged ${auto} late return(s) automatically`);
      const late = await this.bookings.retryDeclinedLateCancelCharges();
      if (late) this.log.log(`Retried ${late} declined late-cancel charge(s)`);
      const payouts = await this.bookings.retryPendingAfterTripPayouts();
      if (payouts) this.log.log(`Retried ${payouts} pending after-trip payout(s)`);
      const trips = await this.bookings.retryPendingTripPayouts();
      if (trips) this.log.log(`Sent or retried ${trips} host trip payout(s)`);
    } catch (err) {
      this.log.warn('After-trip charge retry failed', err instanceof Error ? err.message : err);
    }
  }
}
