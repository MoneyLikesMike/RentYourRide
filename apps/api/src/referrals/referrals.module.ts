import { Module } from '@nestjs/common';
import { ReferralsController } from './referrals.controller';
import { ReferralsPublicController } from './referrals-public.controller';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [UsersModule],
  controllers: [ReferralsController, ReferralsPublicController],
})
export class ReferralsModule {}
