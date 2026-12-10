import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { MessagingService } from './messaging.service';

class PutAutoMessagesDto {
  @IsOptional()
  autoMessages?: Record<string, { enabled?: boolean; text?: string }>;
}

class SavedReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  title: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text: string;
}

class PatchSavedReplyDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  title?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text?: string;
}

class ArchiveBodyDto {
  @IsBoolean()
  archived: boolean;
}

class MuteBodyDto {
  @IsBoolean()
  muted: boolean;
}

class ReportBodyDto {
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  message: string;
}

@ApiTags('messaging')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('messaging')
export class MessagingHostSettingsController {
  constructor(private readonly messaging: MessagingService) {}

  @Get('host-settings')
  getHostSettings(@Req() req) {
    return this.messaging.getHostMessagingSettings(req.user.id);
  }

  @Put('host-settings')
  putHostSettings(@Req() req, @Body() body: PutAutoMessagesDto) {
    return this.messaging.putHostMessagingSettings(req.user.id, body);
  }

  @Post('host-settings/saved-replies')
  createSavedReply(@Req() req, @Body() body: SavedReplyDto) {
    return this.messaging.createSavedReply(req.user.id, body);
  }

  @Put('host-settings/saved-replies/:id')
  @Patch('host-settings/saved-replies/:id')
  updateSavedReply(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: PatchSavedReplyDto,
  ) {
    return this.messaging.updateSavedReply(req.user.id, id, body);
  }

  @Delete('host-settings/saved-replies/:id')
  deleteSavedReply(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.messaging.deleteSavedReply(req.user.id, id);
  }
}

export { ArchiveBodyDto, MuteBodyDto, ReportBodyDto };