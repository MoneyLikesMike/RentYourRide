import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { AdminSupportService } from './admin-support.service';
import { AdminMergeExtensionService } from './admin-merge-extension.service';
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
    private readonly support: AdminSupportService,
    private readonly mergeExtension: AdminMergeExtensionService,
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

  @Get(':id/merge-candidates')
  mergeCandidates(@Param('id', ParseUUIDPipe) id: string) {
    return this.mergeExtension.candidates(id);
  }

  @Get(':id/merge-preview')
  mergePreview(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('parentId', ParseUUIDPipe) parentId: string,
  ) {
    return this.mergeExtension.preview(id, parentId);
  }

  @Post(':id/merge-into-extension')
  mergeIntoExtension(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { parentId?: string },
  ) {
    const parentId = String(body?.parentId ?? '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentId)) {
      throw new BadRequestException('Pick the trip to merge into.');
    }
    return this.mergeExtension.merge(id, parentId, admin);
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

  @Patch(':id/reports/:reportId')
  async markReportHandled(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('reportId') reportId: string,
  ) {
    const result = await this.support.markReportHandled(id, reportId, admin);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'trip_report_handled',
      targetType: 'booking',
      targetId: id,
      before: result.before,
      after: result.after,
    });
    return result.report;
  }
}