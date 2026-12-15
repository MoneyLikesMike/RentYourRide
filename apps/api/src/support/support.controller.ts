import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync, unlinkSync } from 'node:fs';
import { IsArray, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { uploadsSubdir } from '../common/uploads-path';
import {
  PHOTO_KINDS,
  safeUploadFilename,
  uploadFileFilter,
  verifyStoredUpload,
} from '../common/upload-security';
import { SupportService } from './support.service';

const MAX_BYTES = 10 * 1024 * 1024;
const IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

class CreateSupportCaseDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  topic: string;

  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  message: string;

  @IsOptional()
  @IsUUID()
  bookingId?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  photoUrls?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(32)
  kind?: string;
}

function unlinkQuiet(path: string) {
  try {
    unlinkSync(path);
  } catch {
    // ignore
  }
}

@ApiTags('support')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('support')
export class SupportController {
  constructor(
    private readonly support: SupportService,
    private readonly config: ConfigService,
  ) {}

  @Post('cases')
  create(@Req() req, @Body() body: CreateSupportCaseDto) {
    return this.support.create(req.user, body);
  }

  @Post('photos')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const dir = uploadsSubdir('support');
          mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: safeUploadFilename(PHOTO_KINDS),
      }),
      limits: { fileSize: MAX_BYTES },
      fileFilter: uploadFileFilter(PHOTO_KINDS, 'Only JPEG, PNG, WebP, or HEIC photos are allowed.'),
    }),
  )
  uploadPhoto(@UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('Choose a photo to attach.');
    if (file.size > MAX_BYTES) {
      unlinkQuiet(file.path);
      throw new BadRequestException('Photo must be under 10 MB.');
    }
    verifyStoredUpload(file, PHOTO_KINDS, 'Only JPEG, PNG, WebP, or HEIC photos are allowed.');
    const base =
      this.config.get<string>('PUBLIC_BASE_URL') ||
      `http://127.0.0.1:${Number(process.env.PORT) || 8080}`;
    return { url: `${base.replace(/\/$/, '')}/v1/uploads/support/${file.filename}` };
  }
}