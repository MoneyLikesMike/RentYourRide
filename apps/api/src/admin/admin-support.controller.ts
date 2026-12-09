import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { AdminAuditService } from './admin-audit.service';
import { AdminSupportService } from './admin-support.service';

class PatchSupportCaseDto {
  @IsOptional()
  @IsIn(['new', 'in_progress', 'handled'])
  status?: 'new' | 'in_progress' | 'handled';

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  adminNote?: string | null;
}

@ApiTags('admin/support')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin')
export class AdminSupportController {
  constructor(
    private readonly support: AdminSupportService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get('support-cases')
  listCases(
    @Query('status') status?: string,
    @Query('topic') topic?: string,
    @Query('page') page?: string,
    @Query('take') take?: string,
  ) {
    return this.support.listCases({
      status,
      topic,
      page: page ? Number(page) : 1,
      take: take ? Number(take) : 25,
    });
  }

  @Get('support-cases/:id')
  getCase(@Param('id', ParseUUIDPipe) id: string) {
    return this.support.getCase(id);
  }

  @Patch('support-cases/:id')
  async patchCase(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PatchSupportCaseDto,
  ) {
    const result = await this.support.updateCase(id, admin, body);
    await this.audit.record({
      adminUserId: admin.id,
      action: 'support_case_update',
      targetType: 'support_case',
      targetId: id,
      before: result.before,
      after: result.after,
    });
    return result.case;
  }

  @Get('reports')
  listReports(
    @Query('page') page?: string,
    @Query('take') take?: string,
    @Query('handled') handled?: string,
  ) {
    return this.support.listReports({
      page: page ? Number(page) : 1,
      take: take ? Number(take) : 50,
      handled,
    });
  }
}
