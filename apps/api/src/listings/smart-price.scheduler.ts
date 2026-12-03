import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ListingsService } from './listings.service';

/** Once an hour. A listing is repriced only at 4:00 in its own time zone. */
@Injectable()
export class SmartPriceScheduler {
  private readonly log = new Logger(SmartPriceScheduler.name);

  constructor(private readonly listings: ListingsService) {}

  @Cron('5 * * * *')
  async repriceMorning(): Promise<void> {
    try {
      const count = await this.listings.refreshDueSmartPrices(new Date());
      if (count) this.log.log(`Repriced ${count} listing(s)`);
    } catch (err) {
      this.log.warn('Smart pricing failed', err instanceof Error ? err.message : err);
    }
  }
}
