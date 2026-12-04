import { Module } from '@nestjs/common';
import { QaController } from './qa.controller';
import { BookingsModule } from '../bookings/bookings.module';
import { PaymentsModule } from '../payments/payments.module';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [BookingsModule, PaymentsModule, UsersModule],
  controllers: [QaController],
})
export class QaModule {}
