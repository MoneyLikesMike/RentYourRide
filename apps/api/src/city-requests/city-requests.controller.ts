import { Body, Controller, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';
import { albClientIp, IpRateLimiter } from '../common/ip-rate-limiter';
import { UserEntity } from '../entities/user.entity';
import { CityRequestsService } from './city-requests.service';
import { OptionalJwtAuthGuard } from './optional-jwt.guard';

export class CreateCityRequestDto {
  @IsString()
  @MinLength(1)
  @MaxLength(180)
  city: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  province?: string;

  @IsEmail()
  @MaxLength(180)
  email: string;
}

const cityRequestLimiter = new IpRateLimiter(
  8,
  60 * 60 * 1000,
  'Too many city requests. Please try again later.',
);

@ApiTags('city-requests')
@Controller('city-requests')
export class CityRequestsController {
  constructor(private readonly cityRequests: CityRequestsService) {}

  @Post()
  @HttpCode(200)
  @UseGuards(OptionalJwtAuthGuard)
  create(@Body() body: CreateCityRequestDto, @Req() req: Request) {
    cityRequestLimiter.hit(albClientIp(req));
    const user = req.user as UserEntity | undefined;
    return this.cityRequests.create({
      city: body.city,
      province: body.province,
      email: user?.email || body.email,
      userId: user?.id || null,
    });
  }
}
