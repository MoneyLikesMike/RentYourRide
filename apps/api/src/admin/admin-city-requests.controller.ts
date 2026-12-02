import { Controller, Get, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '../common/admin.guard';
import { CityRequestsService } from '../city-requests/city-requests.service';

@ApiTags('admin/city-requests')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/city-requests')
export class AdminCityRequestsController {
  constructor(private readonly cityRequests: CityRequestsService) {}

  /** Requests grouped by city, newest first in the full list. */
  @Get()
  list() {
    return this.cityRequests.list();
  }
}
