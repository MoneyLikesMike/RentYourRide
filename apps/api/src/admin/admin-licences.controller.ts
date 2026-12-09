import { Controller, Get, Query, UseGuards, ValidationPipe } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../common/admin.guard';
import { AdminLicencesQueueOptionsDto } from '../common/pagination.dto';
import { AdminUsersService } from './admin-users.service';

@ApiTags('admin/licences')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/licences')
export class AdminLicencesController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  list(@Query(new ValidationPipe({ transform: true })) opts: AdminLicencesQueueOptionsDto) {
    return this.users.listLicences(opts);
  }
}
