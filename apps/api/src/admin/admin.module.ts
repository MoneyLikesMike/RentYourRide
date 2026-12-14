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
import { StripeEventEntity } from '../entities/stripe-event.entity';
import { ListingViewEntity } from '../entities/listing-view.entity';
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
import { AdminPayoutsController } from './admin-payouts.controller';
import { AdminPayoutsService } from './admin-payouts.service';
import { AdminLicencesController } from './admin-licences.controller';
import { AdminSupportController } from './admin-support.controller';
import { AdminSupportService } from './admin-support.service';
import { AdminCrispController } from './admin-crisp.controller';
import { AdminCrispService } from './admin-crisp.service';
import { PayoutsModule } from '../payouts/payouts.module';
import { AdminMergeExtensionService } from './admin-merge-extension.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserEntity,
      BookingEntity,
      ListingEntity,
      ListingViewEntity,
      BookingChargeAttemptEntity,
      BookingExtensionEntity,
      ConversationEntity,
      MessageEntity,
      CreditLedgerEntity,
      PushDeviceTokenEntity,
      SupportCaseEntity,
      AdminAuditLogEntity,
      StripeEventEntity,
    ]),
    AuthModule,
    DiditModule,
    CityRequestsModule,
    BookingsModule,
    PaymentsModule,
    PayoutsModule,
  ],
  controllers: [
    AdminUsersController,
    AdminBookingsController,
    AdminListingsController,
    AdminCityRequestsController,
    AdminAuditController,
    AdminOverviewController,
    AdminConversationsController,
    AdminPayoutsController,
    AdminLicencesController,
    AdminSupportController,
    AdminCrispController,
  ],
  providers: [
    AdminUsersService,
    AdminBookingsService,
    AdminMergeExtensionService,
    AdminListingsService,
    AdminAuditService,
    AdminOverviewService,
    AdminPayoutsService,
    AdminSupportService,
    AdminCrispService,
    AdminGuard,
  ],
  exports: [AdminAuditService, AdminSupportService, AdminCrispService],
})
export class AdminModule {}
