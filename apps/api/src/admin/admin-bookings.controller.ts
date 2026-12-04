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
import { AdminBookingsPageOptionsDto } from '../common/pagination.dto';
import { BookingPhase } from './admin.mapper';
import { AdminBookingsService } from './admin-bookings.service';
import { BookingsService } from '../bookings/bookings.service';

@ApiTags('admin/bookings')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/bookings')
export class AdminBookingsController {
  constructor(
    private readonly bookings: AdminBookingsService,
    private readonly tripCharges: BookingsService,
  ) {}

  @Get('phase/:phase')
  listByPhase(
    @Param('phase') phase: BookingPhase,
    @Query(new ValidationPipe({ transform: true })) opts: AdminBookingsPageOptionsDto,
  ) {
    return this.bookings.listByPhase(phase, opts);
  }

  @Get(':id')
  getRegistration(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.getRegistration(id);
  }

  @Post(':id/breakdown-decline')
  declineBreakdownRefund(@Param('id', ParseUUIDPipe) id: string) {
    return this.tripCharges.declineBreakdownRefund(id);
  }

  @Post(':id/breakdown-refund')
  refundUnusedDaysForBreakdown(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { reason?: 'breakdown' | 'unsafe' },
  ) {
    const reason = body?.reason === 'unsafe' ? 'unsafe' : 'breakdown';
    return this.tripCharges.refundUnusedDaysForBreakdown(id, reason);
  }

  @Post(':id/after-trip-charges/refund')
  refundAfterTripCharges(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { itemType?: string },
  ) {
    return this.tripCharges.refundAfterTripCharges(id, body?.itemType);
  }
}
