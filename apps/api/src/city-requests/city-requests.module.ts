import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CityRequestEntity } from '../entities/city-request.entity';
import { AuthModule } from '../auth/auth.module';
import { CityRequestsController } from './city-requests.controller';
import { CityRequestsService } from './city-requests.service';
import { OptionalJwtAuthGuard } from './optional-jwt.guard';

@Module({
  imports: [TypeOrmModule.forFeature([CityRequestEntity]), AuthModule],
  controllers: [CityRequestsController],
  providers: [CityRequestsService, OptionalJwtAuthGuard],
  exports: [CityRequestsService],
})
export class CityRequestsModule {}
