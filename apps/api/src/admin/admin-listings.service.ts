import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { ListingEntity } from '../entities/listing.entity';
import { BookingEntity } from '../entities/booking.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { ListingsService } from '../listings/listings.service';
import {
  AdminListingsPageOptionsDto,
  PaginatedDto,
  PageMetaDto,
} from '../common/pagination.dto';
import { toAdminListingRow, toAdminRideDetail, toAdminRideTrip } from './admin.mapper';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Same order as listingAdminStatus(): snoozed, listed, draft, unpublished. */
const LISTING_STATUS_SQL = `(
  CASE
    WHEN listing.published = true
      AND listing.snoozed_until IS NOT NULL
      AND listing.snoozed_until > NOW()
      THEN 'snoozed'
    WHEN listing.published = true
      AND listing.active IS DISTINCT FROM false
      THEN 'listed'
    WHEN listing.draft_step IS NOT NULL
      AND listing.published IS NOT TRUE
      THEN 'draft'
    ELSE 'unpublished'
  END
)`;

@Injectable()
export class AdminListingsService {
  constructor(
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    private readonly notifications: NotificationsService,
    private readonly listingStats: ListingsService,
  ) {}

  async list(opts: AdminListingsPageOptionsDto) {
    const qb = this.listings
      .createQueryBuilder('listing')
      .leftJoinAndSelect('listing.host', 'host');

    if (opts.query?.trim()) {
      const q = `%${opts.query.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(listing.title) LIKE :q', { q })
            .orWhere('LOWER(listing.city) LIKE :q', { q })
            .orWhere('LOWER(host.first_name) LIKE :q', { q })
            .orWhere('LOWER(host.last_name) LIKE :q', { q });
        }),
      );
    }

    if (opts.status) {
      qb.andWhere(`${LISTING_STATUS_SQL} = :listingStatus`, { listingStatus: opts.status });
    }
    if (opts.city?.trim()) {
      qb.andWhere('LOWER(listing.city) LIKE :city', {
        city: `%${opts.city.trim().toLowerCase()}%`,
      });
    }
    const vehicleType = (opts.vehicleType || opts.type || '').trim();
    if (vehicleType) {
      qb.andWhere('LOWER(listing.vehicle_type) = :vehicleType', {
        vehicleType: vehicleType.toLowerCase(),
      });
    }
    if (opts.instantBook === true) qb.andWhere('listing.instant_booking = true');
    if (opts.instantBook === false) qb.andWhere('listing.instant_booking = false');
    if (opts.smartPricing === true) {
      qb.andWhere(`COALESCE(listing.smart_pricing->>'enabled', 'false') = 'true'`);
    }
    if (opts.smartPricing === false) {
      qb.andWhere(`COALESCE(listing.smart_pricing->>'enabled', 'false') <> 'true'`);
    }
    if (opts.hostId?.trim()) {
      const hostId = opts.hostId.trim();
      if (!UUID_RE.test(hostId)) {
        return new PaginatedDto([], new PageMetaDto(opts, 0));
      }
      qb.andWhere('listing.host_user_id = :hostId', { hostId });
    }

    qb.orderBy('listing.created_at', opts.order).skip(opts.skip).take(opts.take);
    const [rows, itemCount] = await qb.getManyAndCount();
    const views = await Promise.all(
      rows.map(async (row) => {
        try {
          return await this.listingStats.viewsThisWeek(row);
        } catch {
          return 0;
        }
      }),
    );
    return new PaginatedDto(
      rows.map((row, index) => toAdminListingRow(row, { viewsThisWeek: views[index] ?? 0 })),
      new PageMetaDto(opts, itemCount),
    );
  }

  async getOne(id: string) {
    const listing = await this.listings.findOne({
      where: { id },
      relations: ['host'],
    });
    if (!listing) throw new NotFoundException('Listing not found');
    const trips = await this.bookings.find({
      where: { listingId: id },
      relations: ['guest'],
      order: { createdAt: 'DESC' },
      take: 40,
    });
    return {
      ...toAdminRideDetail(listing),
      recentTrips: trips.map(toAdminRideTrip),
    };
  }

  async verify(id: string) {
    const listing = await this.requireListing(id);
    listing.published = true;
    await this.listings.save(listing);
    this.notifications.listingApproved(listing);
    return toAdminRideDetail(listing);
  }

  async unverify(id: string) {
    const listing = await this.requireListing(id);
    listing.published = false;
    await this.listings.save(listing);
    this.notifications.listingDenied(listing.hostUserId);
    return toAdminRideDetail(listing);
  }

  async activate(id: string) {
    const listing = await this.requireListing(id);
    listing.active = true;
    await this.listings.save(listing);
    return toAdminRideDetail(listing);
  }

  async deactivate(id: string) {
    const listing = await this.requireListing(id);
    listing.active = false;
    listing.published = false;
    await this.listings.save(listing);
    return toAdminRideDetail(listing);
  }

  private async requireListing(id: string) {
    const listing = await this.listings.findOne({
      where: { id },
      relations: ['host'],
    });
    if (!listing) throw new NotFoundException('Listing not found');
    return listing;
  }
}
