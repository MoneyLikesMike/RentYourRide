import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { appConfig } from './app-config';

@ApiTags('app')
@Controller('app')
export class AppConfigController {
  constructor(private readonly config: ConfigService) {}

  @Get('config')
  getConfig() {
    return appConfig({
      MIN_IOS_BUILD: this.config.get<string>('MIN_IOS_BUILD'),
      MIN_ANDROID_BUILD: this.config.get<string>('MIN_ANDROID_BUILD'),
    });
  }
}
