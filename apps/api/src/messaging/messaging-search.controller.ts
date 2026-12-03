import {
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MessagingService } from './messaging.service';

@ApiTags('messaging')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('messaging')
export class MessagingSearchController {
  constructor(private readonly messaging: MessagingService) {}

  @Get('search')
  async search(
    @Req() req,
    @Query('q') q?: string,
    @Query('type') type?: 'everything' | 'photos' | 'places',
    @Query('take', new DefaultValuePipe(40), ParseIntPipe) take?: number,
  ) {
    return this.messaging.searchMessages(req.user.id, {
      q: q || '',
      type: type || 'everything',
      take,
    });
  }
}