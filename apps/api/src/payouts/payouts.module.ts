import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { ListingEntity } from '../entities/listing.entity';
import { StripeEventEntity } from '../entities/stripe-event.entity';
import { PayoutsService } from './payouts.service';
import { PayoutsController } from './payouts.controller';
import { StripeWebhookController } from './stripe-webhook.controller';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [UsersModule, TypeOrmModule.forFeature([ListingEntity, BookingEntity, StripeEventEntity])],
  controllers: [PayoutsController, StripeWebhookController],
  providers: [PayoutsService],
  exports: [PayoutsService],
})
export class PayoutsModule {}
