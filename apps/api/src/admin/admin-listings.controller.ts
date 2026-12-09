import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../common/admin.guard';
import { AdminListingsPageOptionsDto } from '../common/pagination.dto';
import { AdminListingsService } from './admin-listings.service';
import { AdminAuditService } from './admin-audit.service';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';

@ApiTags('admin/rides')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/rides')
export class AdminListingsController {
  constructor(
    private readonly listings: AdminListingsService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get()
  list(
    @Query(new ValidationPipe({ transform: true })) opts: AdminListingsPageOptionsDto,
  ) {
    return this.listings.list(opts);
  }

  @Get(':id')
  getOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.listings.getOne(id);
  }

  @Patch(':id/verify')
  async verify(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.listings.getOne(id);
    const result = await this.listings.verify(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'ride_verify',
      targetType: 'listing',
      targetId: id,
      before: { isVerified: before.isVerified, isActivated: before.isActivated },
      after: { isVerified: result.isVerified, isActivated: result.isActivated },
    });
    return result;
  }

  @Patch(':id/unverify')
  async unverify(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.listings.getOne(id);
    const result = await this.listings.unverify(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'ride_unverify',
      targetType: 'listing',
      targetId: id,
      before: { isVerified: before.isVerified, isActivated: before.isActivated },
      after: { isVerified: result.isVerified, isActivated: result.isActivated },
    });
    return result;
  }

  @Patch(':id/activate')
  async activate(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.listings.getOne(id);
    const result = await this.listings.activate(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'ride_show_in_search',
      targetType: 'listing',
      targetId: id,
      before: { isVerified: before.isVerified, isActivated: before.isActivated },
      after: { isVerified: result.isVerified, isActivated: result.isActivated },
    });
    return result;
  }

  @Patch(':id/deactivate')
  async deactivate(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.listings.getOne(id);
    const result = await this.listings.deactivate(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'ride_hide_from_search',
      targetType: 'listing',
      targetId: id,
      before: { isVerified: before.isVerified, isActivated: before.isActivated },
      after: { isVerified: result.isVerified, isActivated: result.isActivated },
    });
    return result;
  }
}