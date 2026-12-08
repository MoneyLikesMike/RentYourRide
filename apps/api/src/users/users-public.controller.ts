import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';

@ApiTags('users')
@Controller('users')
export class UsersPublicController {
  constructor(private readonly users: UsersService) {}

  /** Public profile — first name, city, stats, live rides, reviews. No auth. */
  @Get(':id/public-profile')
  async publicProfile(@Param('id') id: string) {
    try {
      return await this.users.getPublicProfile(id);
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      throw new NotFoundException('User not found');
    }
  }
}
