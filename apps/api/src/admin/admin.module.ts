import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';
import { ListingEntity } from '../entities/listing.entity';
import { BookingChargeAttemptEntity } from '../entities/booking-charge-attempt.entity';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { ConversationEntity } from '../entities/conversation.entity';
import { MessageEntity } from '../entities/message.entity';
import { CreditLedgerEntity } from '../entities/credit-ledger.entity';
import { PushDeviceTokenEntity } from '../entities/push-device-token.entity';
import { SupportCaseEntity } from '../entities/support-case.entity';
import { AdminAuditLogEntity } from '../entities/admin-audit-log.entity';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminBookingsController } from './admin-bookings.controller';
import { AdminBookingsService } from './admin-bookings.service';
import { AdminListingsController } from './admin-listings.controller';
import { AdminListingsService } from './admin-listings.service';
import { AdminGuard } from '../common/admin.guard';
import { AuthModule } from '../auth/auth.module';
import { DiditModule } from '../didit/didit.module';
import { CityRequestsModule } from '../city-requests/city-requests.module';
import { BookingsModule } from '../bookings/bookings.module';
import { PaymentsModule } from '../payments/payments.module';
import { AdminCityRequestsController } from './admin-city-requests.controller';
import { AdminAuditService } from './admin-audit.service';
import { AdminAuditController } from './admin-audit.controller';
import { AdminOverviewService } from './admin-overview.service';
import { AdminOverviewController } from './admin-overview.controller';
import { AdminConversationsController } from './admin-conversations.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      BookingEntity,
      ListingEntity,
      BookingChargeAttemptEntity,
      BookingExtensionEntity,
      ConversationEntity,
      MessageEntity,
      CreditLedgerEntity,
      PushDeviceTokenEntity,
      SupportCaseEntity,
      AdminAuditLogEntity,
    ]),
    AuthModule,
    DiditModule,
    CityRequestsModule,
    BookingsModule,
    PaymentsModule,
  ],
  controllers: [
    AdminUsersController,
    AdminBookingsController,
    AdminListingsController,
    AdminCityRequestsController,
    AdminAuditController,
    AdminOverviewController,
    AdminConversationsController,
  ],
  providers: [
    AdminUsersService,
    AdminBookingsService,
    AdminListingsService,
    AdminAuditService,
    AdminOverviewService,
    AdminGuard,
  ],
  exports: [AdminAuditService],
})
export class AdminModule {}