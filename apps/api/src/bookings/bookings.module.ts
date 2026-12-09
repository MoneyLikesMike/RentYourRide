import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { BookingChargeAttemptEntity } from '../entities/booking-charge-attempt.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { ListingEntity } from '../entities/listing.entity';
import { UserEntity } from '../entities/user.entity';
import { BookingsService } from './bookings.service';
import { BookingsController } from './bookings.controller';
import { AfterTripChargeScheduler } from './after-trip-charge.scheduler';
import { RequestExpiryScheduler } from './request-expiry.scheduler';
import { MessagingModule } from '../messaging/messaging.module';
import { PaymentsModule } from '../payments/payments.module';
import { UsersModule } from '../users/users.module';
import { SupportModule } from '../support/support.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BookingEntity,
      BookingChargeAttemptEntity,
      BookingExtensionEntity,
      ListingEntity,
      UserEntity,
    ]),
    MessagingModule,
    PaymentsModule,
    UsersModule,
    SupportModule,
  ],
  controllers: [BookingsController],
  providers: [BookingsService, AfterTripChargeScheduler, RequestExpiryScheduler],
  exports: [BookingsService],
})
export class BookingsModule {}
