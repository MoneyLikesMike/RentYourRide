import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  AdminLicensesPageOptionsDto,
  AdminUsersPageOptionsDto,
} from '../common/pagination.dto';
import { BookingPhase } from './admin.mapper';
import { AdminUsersService } from './admin-users.service';
import { AuthService } from '../auth/auth.service';
import { DiditService } from '../didit/didit.service';
import { AdminAuditService } from './admin-audit.service';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { toAdminProfile } from './admin.mapper';

@ApiTags('admin/users')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly auth: AuthService,
    private readonly didit: DiditService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get('licenses')
  listLicenses(
    @Query(new ValidationPipe({ transform: true })) opts: AdminLicensesPageOptionsDto,
  ) {
    return this.users.listLicenseVerifications(opts);
  }

  @Get()
  listMembers(
    @Query(new ValidationPipe({ transform: true })) opts: AdminUsersPageOptionsDto,
  ) {
    return this.users.listMembers(opts);
  }

  @Get(':id/bookings/:phase')
  memberBookings(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('phase') phase: BookingPhase,
  ) {
    return this.users.getMemberBookings(id, phase);
  }

  @Get(':id/rides')
  memberListings(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getMemberListings(id);
  }

  @Get(':id/credits')
  memberCredits(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getCredits(id);
  }

  @Get(':id')
  getMember(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.getMember(id);
  }

  @Post(':id/licence/recheck')
  @HttpCode(200)
  async recheckLicence(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.users.getMemberSnapshot(id);
    await this.didit.reconcileUserLicense(id);
    const after = await this.users.getMemberSnapshot(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'licence_recheck',
      targetType: 'user',
      targetId: id,
      before,
      after,
    });
    return after;
  }

  @Post(':id/licence-simulation')
  @HttpCode(200)
  simulateLicence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: { decision?: string },
  ) {
    const decision = body?.decision;
    if (decision !== 'approved' && decision !== 'declined') {
      throw new BadRequestException('decision must be approved or declined');
    }
    return this.didit.simulateLicenceDecision(id, decision);
  }

  @Patch(':id')
  async updateMember(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    const before = await this.users.getMemberSnapshot(id);
    const result = await this.users.updateMember(id, body as never);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'user_patch',
      targetType: 'user',
      targetId: id,
      before,
      after: toAdminProfile(result as never),
    });
    return result;
  }

  @Delete(':id')
  async deleteMember(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.users.getMemberSnapshot(id);
    const result = await this.users.deleteMember(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'user_delete',
      targetType: 'user',
      targetId: id,
      before,
      after: result,
    });
    return result;
  }

  @Post('block/:id')
  async blockUser(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.users.getMemberSnapshot(id);
    const result = await this.users.blockUser(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'user_block',
      targetType: 'user',
      targetId: id,
      before,
      after: toAdminProfile(result as never),
    });
    return result;
  }

  @Post('unblock/:id')
  async unblockUser(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.users.getMemberSnapshot(id);
    const result = await this.users.unblockUser(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'user_unblock',
      targetType: 'user',
      targetId: id,
      before,
      after: toAdminProfile(result as never),
    });
    return result;
  }

  @Post(':id/verify-email')
  @HttpCode(200)
  async verifyEmail(@ReqUser() admin: UserEntity, @Param('id', ParseUUIDPipe) id: string) {
    const before = await this.users.getMemberSnapshot(id);
    const result = await this.auth.resendEmailVerificationAdmin(id);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'user_verify_email_resend',
      targetType: 'user',
      targetId: id,
      before,
      after: result,
    });
    return result;
  }

  @Post(':id/notes')
  @HttpCode(200)
  addNote() {
    return { id: 0, text: '', createdAt: new Date() };
  }

  @Patch(':id/notes/:noteId')
  @HttpCode(200)
  updateNote() {
    return { id: 0, text: '', createdAt: new Date() };
  }

  @Delete(':id/notes/:noteId')
  @HttpCode(200)
  deleteNote() {
    return { affected: 0 };
  }
}