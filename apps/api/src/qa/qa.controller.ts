import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { BookingsService } from '../bookings/bookings.service';
import { PaymentsService } from '../payments/payments.service';
import { UsersService } from '../users/users.service';
import { qaToolsAllowed } from '../auth/qa-account';

@Controller('dev/qa')
@UseGuards(AuthGuard('jwt'))
export class QaController {
  constructor(
    private readonly config: ConfigService,
    private readonly bookings: BookingsService,
    private readonly payments: PaymentsService,
    private readonly users: UsersService,
  ) {}

  private assertBedev() {
    if (!qaToolsAllowed(this.config.get<string>('PUBLIC_BASE_URL'))) {
      throw new NotFoundException();
    }
  }

  /** Attach the QA guest's test cards. Other QA accounts are left alone. */
  @Post('ready')
  @HttpCode(200)
  async ready(@ReqUser() user: UserEntity) {
    this.assertBedev();
    if (user.email !== 'qa-guest@rentyourride.ca') return { ok: true };
    const cards = await this.payments.ensureQaTestCards(user.id);
    return { ok: true, ...cards };
  }

  /** Point the QA guest's default card at Visa or the card that declines on charge. */
  @Post('default-card')
  @HttpCode(200)
  async defaultCard(
    @ReqUser() user: UserEntity,
    @Body() body: { paymentMethodId?: string },
  ) {
    this.assertBedev();
    if (user.email !== 'qa-guest@rentyourride.ca') throw new NotFoundException();
    const paymentMethodId = body?.paymentMethodId?.trim();
    if (!paymentMethodId) throw new BadRequestException('paymentMethodId is required');
    await this.payments.setQaDefaultCard(user.id, paymentMethodId);
    return { ok: true };
  }

  /** Leave the QA guest with $25 travel credit. */
  @Post('credit')
  @HttpCode(200)
  async credit(@ReqUser() user: UserEntity) {
    this.assertBedev();
    if (user.email !== 'qa-guest@rentyourride.ca') throw new NotFoundException();
    await this.users.setCreditsBalance(user.id, 25);
    return { ok: true, creditsBalance: 25 };
  }

  @Post('bookings/:id/clock')
  @HttpCode(200)
  clock(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { start?: number; end?: number; startTime?: string; endTime?: string; letter?: string; createdAt?: number },
  ) {
    this.assertBedev();
    return this.bookings.qaShiftClock(user.id, id, body ?? {});
  }

  @Post('bookings/:id/settle')
  @HttpCode(200)
  settle(@ReqUser() user: UserEntity, @Param('id') id: string) {
    this.assertBedev();
    return this.bookings.qaSettlePayout(user.id, id);
  }

  @Post('bookings/:id/expire')
  @HttpCode(200)
  expire(@ReqUser() user: UserEntity, @Param('id') id: string) {
    this.assertBedev();
    return this.bookings.qaExpireReply(user.id, id);
  }
}
