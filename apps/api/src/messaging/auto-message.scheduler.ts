import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { MessagingService } from './messaging.service';

@Injectable()
export class AutoMessageScheduler {
  private readonly log = new Logger(AutoMessageScheduler.name);
  private running = false;

  constructor(private readonly messaging: MessagingService) {}

  @Interval(5 * 60 * 1000)
  async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.messaging.runScheduledAutoMessages();
    } catch (err) {
      this.log.warn(
        'Auto-message tick failed',
        err instanceof Error ? err.message : err,
      );
    } finally {
      this.running = false;
    }
  }
}