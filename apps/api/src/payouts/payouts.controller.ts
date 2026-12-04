import { BadRequestException, Body, Controller, Get, Param, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { PayoutSetupDto } from './payout-setup.dto';
import { PayoutsService } from './payouts.service';

@ApiTags('payouts')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('payouts')
export class PayoutsController {
  constructor(private readonly payouts: PayoutsService) {}

  @Post('connect/onboarding-link')
  async onboarding(
    @ReqUser() user: UserEntity,
    @Body() body: { refreshUrl?: string; returnUrl?: string },
  ) {
    return this.payouts.createOnboardingLink(
      user.id,
      body.refreshUrl ?? '',
      body.returnUrl ?? '',
    );
  }

  @Post('connect/setup')
  async setup(@ReqUser() user: UserEntity, @Body() body: PayoutSetupDto, @Req() req: Request) {
    const forwarded = req.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || req.ip || '';
    return this.payouts.submitPayoutDetails(user.id, body, ip);
  }

  @Get('requirements')
  async requirements(@ReqUser() user: UserEntity) {
    return this.payouts.requirements(user.id);
  }

  @Post('documents')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } }))
  async documents(
    @ReqUser() user: UserEntity,
    @UploadedFile() file: { buffer: Buffer; mimetype?: string; originalname?: string },
    @Body() body: { side?: string },
  ) {
    if (!file?.buffer) throw new BadRequestException('Choose a photo.');
    return this.payouts.submitDocument(user.id, file, body?.side || '');
  }

  @Post('identity-number')
  async identityNumber(@ReqUser() user: UserEntity, @Body() body: { sin?: string }) {
    return this.payouts.submitSin(user.id, body?.sin || '');
  }

  @Get('account-status')
  async status(@ReqUser() user: UserEntity) {
    return this.payouts.accountStatus(user.id);
  }

  @Get('summary')
  async summary(@ReqUser() user: UserEntity) {
    return this.payouts.summary(user.id);
  }

  @Get('statements/:year/:month')
  async statement(
    @ReqUser() user: UserEntity,
    @Param('year') year: string,
    @Param('month') month: string,
  ) {
    return this.payouts.statementFile(user.id, Number(year), Number(month));
  }

  @Get('item/:payoutId')
  async detail(@ReqUser() user: UserEntity, @Param('payoutId') payoutId: string) {
    return this.payouts.payoutDetail(user.id, payoutId);
  }

  @Post('schedule')
  async schedule(@ReqUser() user: UserEntity, @Body() body: { interval?: 'daily' | 'weekly' }) {
    const interval = body?.interval === 'weekly' ? 'weekly' : 'daily';
    return this.payouts.setSchedule(user.id, interval);
  }

  @Post('bank')
  async bank(
    @ReqUser() user: UserEntity,
    @Body() body: { transitNumber?: string; institutionNumber?: string; accountNumber?: string },
  ) {
    return this.payouts.replaceBank(user.id, body);
  }

  @Post('gst')
  async gst(@ReqUser() user: UserEntity, @Body() body: { gst?: string }) {
    return this.payouts.saveGst(user.id, body?.gst || '');
  }
}
