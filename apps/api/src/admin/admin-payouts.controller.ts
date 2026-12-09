import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../common/admin.guard';
import { AdminPayoutsPageOptionsDto } from '../common/pagination.dto';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { AdminAuditService } from './admin-audit.service';
import { AdminPayoutsService } from './admin-payouts.service';

@ApiTags('admin/payouts')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/payouts')
export class AdminPayoutsController {
  constructor(
    private readonly payouts: AdminPayoutsService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get('accounts')
  accounts(@Query('filter') filter?: string) {
    return this.payouts.listAccounts(filter);
  }

  @Get('events')
  events(@Query('take') take?: string) {
    return this.payouts.listEvents(take ? Number(take) : 40);
  }

  @Get()
  list(@Query(new ValidationPipe({ transform: true })) opts: AdminPayoutsPageOptionsDto) {
    return this.payouts.listPayouts(opts);
  }

  @Post('accounts/:userId/payout-link')
  async payoutLink(
    @ReqUser() admin: UserEntity,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    const result = await this.payouts.createPayoutLink(userId);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'payout_link',
      targetType: 'user',
      targetId: userId,
      after: { linkCreated: true },
    });
    return result;
  }
}
