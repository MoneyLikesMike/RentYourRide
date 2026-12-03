import { forwardRef, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ListingEntity } from '../entities/listing.entity';
import { ListingViewEntity } from '../entities/listing-view.entity';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';
import { OptionalJwtAuthGuard } from '../city-requests/optional-jwt.guard';
import { ListingsService } from './listings.service';
import { ListingUnsnoozeScheduler } from './listing-unsnooze.scheduler';
import { SmartPriceScheduler } from './smart-price.scheduler';
import { VinDecodeService } from './vin-decode.service';
import { ListingsPublicController } from './listings-public.controller';
import { HostListingsController } from './host-listings.controller';
import { GeocodeModule } from '../geocode/geocode.module';
import { PayoutsModule } from '../payouts/payouts.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ListingEntity, ListingViewEntity, UserEntity, BookingEntity]),
    forwardRef(() => GeocodeModule),
    PayoutsModule,
  ],
  controllers: [ListingsPublicController, HostListingsController],
  providers: [ListingsService, VinDecodeService, ListingUnsnoozeScheduler, SmartPriceScheduler, OptionalJwtAuthGuard],
  exports: [ListingsService, VinDecodeService],
})
export class ListingsModule {}
