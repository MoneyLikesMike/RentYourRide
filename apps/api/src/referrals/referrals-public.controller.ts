import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsersService } from '../users/users.service';
import { normalizeReferralCode } from '../users/referral-credits';

@ApiTags('referrals')
@Controller('referrals')
export class ReferralsPublicController {
  constructor(private readonly users: UsersService) {}

  /** Public invite landing lookup — first name only, no auth. */
  @Get('invite/:code')
  async lookupInvite(@Param('code') code: string) {
    const normalized = normalizeReferralCode(code);
    if (!normalized) {
      throw new NotFoundException('This invite link isn\'t valid');
    }
    const referrer = await this.users.findByReferralCode(normalized);
    if (!referrer) {
      throw new NotFoundException('This invite link isn\'t valid');
    }
    const firstName = (referrer.firstName || '').trim();
    return {
      valid: true,
      firstName: firstName || null,
    };
  }
}
