import {
  BadRequestException,
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import {
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { diskStorage } from 'multer';
import { mkdirSync, unlinkSync } from 'fs';
import { uploadsSubdir } from '../common/uploads-path';
import { MessagingService } from './messaging.service';
import { ArchiveBodyDto, MuteBodyDto, ReportBodyDto } from './messaging-host-settings.controller';

class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text: string;
}

class FindOrCreateDto {
  @IsString()
  @IsOptional()
  bookingId?: string;
}

const CHAT_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const MAX_CHAT_IMAGE_BYTES = 10 * 1024 * 1024;

function unlinkQuiet(path: string | undefined) {
  if (!path) return;
  try {
    unlinkSync(path);
  } catch {
    /* ignore */
  }
}

@ApiTags('messaging')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('conversations')
export class MessagingController {
  constructor(
    private readonly messaging: MessagingService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  async list(
    @Req() req,
    @Query('archived') archived?: string,
    @Query('filter') filter?: 'all' | 'unread' | 'hosting' | 'my_trips',
  ) {
    const archivedOnly = archived === 'true' || archived === '1';
    return this.messaging.listForUser(req.user.id, {
      archived: archivedOnly,
      filter: filter || 'all',
    });
  }

  @Get('unread-count')
  async unread(@Req() req) {
    const count = await this.messaging.unreadTotalForUser(req.user.id);
    return { count };
  }

  @Get('booking/:bookingId')
  async forBooking(
    @Req() req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.messaging.findOrCreateForBooking(req.user.id, bookingId);
  }

  @Post('booking/:bookingId')
  async createForBooking(
    @Req() req,
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
  ) {
    return this.messaging.findOrCreateForBooking(req.user.id, bookingId);
  }

  @Get(':id')
  async getOne(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.messaging.getConversationById(req.user.id, id);
  }

  @Get(':id/messages')
  async messages(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('take', new DefaultValuePipe(50), ParseIntPipe) take: number,
    @Query('before') before?: string,
  ) {
    const beforeMs = before ? Number(before) : undefined;
    return this.messaging.listMessages(req.user.id, id, {
      before: Number.isFinite(beforeMs) ? beforeMs : undefined,
      take,
    });
  }

  @Post(':id/messages')
  async send(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SendMessageDto,
  ) {
    return this.messaging.sendMessage(req.user.id, id, body.text);
  }

  /** Post-accept photo. Locked while booking is pending_host / declined / cancelled. */
  @Post(':id/messages/photo')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const dir = uploadsSubdir('chat');
          mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: (_req, file, cb) => {
          const ext = file.originalname.includes('.')
            ? file.originalname.split('.').pop()
            : 'jpg';
          cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`);
        },
      }),
      limits: { fileSize: MAX_CHAT_IMAGE_BYTES },
      fileFilter: (_req, file, cb) => {
        const mime = String(file.mimetype || '').toLowerCase();
        if (CHAT_IMAGE_MIME.has(mime) || mime.startsWith('image/')) {
          cb(null, true);
          return;
        }
        cb(new BadRequestException('Only JPEG, PNG, or WebP photos are allowed.') as Error, false);
      },
    }),
  )
  async sendPhoto(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Choose a photo to send.');
    }
    if (file.size > MAX_CHAT_IMAGE_BYTES) {
      unlinkQuiet(file.path);
      throw new BadRequestException('Photo must be under 10 MB.');
    }
    const base =
      this.config.get<string>('PUBLIC_BASE_URL') ||
      `http://127.0.0.1:${Number(process.env.PORT) || 8080}`;
    const uri = `${base.replace(/\/$/, '')}/v1/uploads/chat/${file.filename}`;
    try {
      return await this.messaging.sendImageMessage(req.user.id, id, uri);
    } catch (err) {
      unlinkQuiet(file.path);
      throw err;
    }
  }

  @Post(':id/read')
  async read(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.messaging.markRead(req.user.id, id);
  }

  @Post(':id/archive')
  async archive(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ArchiveBodyDto,
  ) {
    return this.messaging.setArchived(req.user.id, id, body.archived);
  }

  @Post(':id/mute')
  async mute(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MuteBodyDto,
  ) {
    return this.messaging.setMuted(req.user.id, id, body.muted);
  }

  @Post(':id/report')
  async report(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReportBodyDto,
  ) {
    return this.messaging.reportConversation(req.user, id, body.message);
  }

  @Post(':id/block')
  async block(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.messaging.blockCounterpart(req.user.id, id);
  }

  @Post(':id/messages/location')
  async sendLocation(
    @Req() req,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SendLocationDto,
  ) {
    return this.messaging.sendLocationMessage(req.user.id, id, body);
  }
}

class SendLocationDto {
  @IsNumber()
  lat: number;

  @IsNumber()
  lng: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  address?: string;
}
