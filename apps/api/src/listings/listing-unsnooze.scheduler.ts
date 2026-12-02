import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ListingsService } from './listings.service';

/** Winnipeg morning. Listings whose snooze date has passed go back on the market. */
@Injectable()
export class ListingUnsnoozeScheduler {
  private readonly log = new Logger(ListingUnsnoozeScheduler.name);

  constructor(private readonly listings: ListingsService) {}

  @Cron('15 8 * * *', { timeZone: 'America/Winnipeg' })
  async unsnoozeDue(): Promise<void> {
    try {
      const count = await this.listings.unsnoozeDue(new Date());
      if (count) this.log.log(`Un-snoozed ${count} listing(s)`);
    } catch (err) {
      this.log.warn('Listing un-snooze failed', err instanceof Error ? err.message : err);
    }
  }
}
