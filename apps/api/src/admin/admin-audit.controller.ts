import { Controller, Get, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../common/admin.guard';
import { AdminAuditPageOptionsDto } from '../common/pagination.dto';
import { AdminAuditService } from './admin-audit.service';

@ApiTags('admin/audit')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/audit')
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

  @Get()
  list(@Query(new ValidationPipe({ transform: true })) opts: AdminAuditPageOptionsDto) {
    return this.audit.list(opts);
  }
}