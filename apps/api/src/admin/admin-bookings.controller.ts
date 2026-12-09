import {
  Body,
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
import {
  AdminBookingsListOptionsDto,
  AdminBookingsPageOptionsDto,
} from '../common/pagination.dto';
import { BookingPhase } from './admin.mapper';
import { AdminBookingsService } from './admin-bookings.service';
import { BookingsService } from '../bookings/bookings.service';
import { AdminAuditService } from './admin-audit.service';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';

@ApiTags('admin/bookings')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(
    private readonly bookings: AdminBookingsService,
    private readonly tripCharges: BookingsService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get()
  list(@Query(new ValidationPipe({ transform: true })) opts: AdminBookingsListOptionsDto) {
    return this.bookings.list(opts);
  }

  @Get('phase/:phase')
  listByPhase(
    @Param('phase') phase: BookingPhase,
    @Query(new ValidationPipe({ transform: true })) opts: AdminBookingsPageOptionsDto,
  ) {
    return this.bookings.listByPhase(phase, opts);
  }

  @Get(':id/full')
  getFull(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getFull(id);
  }

  @Get(':id')
  getRegistration(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getRegistration(id);
  }

  @Post(':id/breakdown-decline')
  async declineBreakdownRefund(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const before = await this.bookings.getFull(id);
    const result = await this.tripCharges.declineBreakdownRefund(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'breakdown_decline',
      targetType: 'booking',
      targetId: id,
      before: before.breakdown,
      after: result,
    });
    return result;
  }

  @Post(':id/breakdown-refund')
  async refundUnusedDaysForBreakdown(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: 'breakdown' | 'unsafe' },
  ) {
    const before = await this.bookings.getFull(id);
    const reason = body?.reason === 'unsafe' ? 'unsafe' : 'breakdown';
    const result = await this.tripCharges.refundUnusedDaysForBreakdown(id, reason);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'breakdown_refund',
      targetType: 'booking',
      targetId: id,
      before: before.breakdown,
      after: result,
    });
    return result;
  }

  @Post(':id/after-trip-charges/refund')
  async refundAfterTripCharges(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { itemType?: string },
  ) {
    const before = await this.bookings.getFull(id);
    const result = await this.tripCharges.refundAfterTripCharges(id, body?.itemType);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'after_trip_refund',
      targetType: 'booking',
      targetId: id,
      before: before.chargeAttempts,
      after: result,
    });
    return result;
  }
}