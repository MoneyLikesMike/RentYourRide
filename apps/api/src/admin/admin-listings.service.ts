import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { ListingEntity } from '../entities/listing.entity';
import { BookingEntity } from '../entities/booking.entity';
import { ListingViewEntity } from '../entities/listing-view.entity';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AdminListingsPageOptionsDto,
  PaginatedDto,
  PageMetaDto,
} from '../common/pagination.dto';
import { toAdminListingRow, toAdminRideDetail, toAdminRideTrip } from './admin.mapper';
import { listingTimeZone, ymdInZone } from '../bookings/booking-time';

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
    @InjectRepository(ListingViewEntity)
    private readonly listingViews: Repository<ListingViewEntity>,
    private readonly notifications: NotificationsService,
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

    qb.orderBy('listing.createdAt', opts.order).skip(opts.skip).take(opts.take);
    const [rows, itemCount] = await qb.getManyAndCount();
    const viewsById = await this.viewsThisWeekFor(rows);
    const tripsById = await this.tripsCountFor(rows.map((row) => row.id));
    return new PaginatedDto(
      rows.map((row) =>
        toAdminListingRow(row, {
          viewsThisWeek: viewsById.get(row.id) ?? 0,
          tripsCount: tripsById.get(row.id) ?? 0,
        }),
      ),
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
      take: 80,
    });
    const detail = toAdminRideDetail(listing);
    // Admin calendar days are America/Winnipeg (not UTC ISO), matching trip list dates.
    const calendarTz = 'America/Winnipeg';
    const booked = trips
      .map((booking) => {
        const status = String(booking.status || '').toLowerCase();
        if (status === 'cancelled' || status === 'declined' || status === 'no_show') {
          return null;
        }
        const dates = (booking.bookingDates ?? {}) as { start?: unknown; end?: unknown };
        const start = Number(dates.start);
        const end = Number(dates.end);
        if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
        return {
          start: ymdInZone(start, calendarTz),
          end: ymdInZone(end, calendarTz),
          kind: 'booked' as const,
          tripNumber: toAdminRideTrip(booking).tripNumber,
          bookingId: booking.id,
          status: booking.status,
        };
      })
      .filter((row): row is NonNullable<typeof row> => !!row);
    const blocked = (Array.isArray(listing.availability) ? listing.availability : []).map(
      (range) => ({
        start: String(range.start || '').slice(0, 10),
        end: String(range.end || '').slice(0, 10),
        kind: 'blocked' as const,
      }),
    );
    return {
      ...detail,
      recentTrips: trips.map(toAdminRideTrip),
      calendar: [...booked, ...blocked],
      tripsCount: trips.length,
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
    this.notifications.listingDenied(listing.hostUserId, listing);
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

  private async tripsCountFor(listingIds: string[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (!listingIds.length) return out;
    const raw = (await this.bookings.query(
      `SELECT listing_id AS id, COUNT(*)::int AS n
       FROM bookings
       WHERE listing_id = ANY($1::uuid[])
       GROUP BY listing_id`,
      [listingIds],
    )) as Array<{ id: string; n: number }>;
    for (const row of raw) out.set(row.id, Number(row.n) || 0);
    for (const id of listingIds) {
      if (!out.has(id)) out.set(id, 0);
    }
    return out;
  }

  private async viewsThisWeekFor(rows: ListingEntity[]): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (!rows.length) return out;
    // Batch by civil-day window in America/Winnipeg (listing TZ falls back there).
    // Avoid per-row ListingsService calls (circular module risk + N+1).
    try {
      const ids = rows.map((row) => row.id);
      const sampleTz = listingTimeZone(rows[0]!);
      const today = ymdInZone(Date.now(), sampleTz);
      const [year, month, day] = today.split('-').map(Number);
      const start = new Date(Date.UTC(year!, month! - 1, day! - 6)).toISOString().slice(0, 10);
      const raw = (await this.listingViews.query(
        `SELECT listing_id AS id, COALESCE(SUM(count), 0)::int AS views
         FROM listing_views
         WHERE listing_id = ANY($1::uuid[]) AND day >= $2 AND day <= $3
         GROUP BY listing_id`,
        [ids, start, today],
      )) as Array<{ id: string; views: number }>;
      for (const row of raw) out.set(row.id, Number(row.views) || 0);
    } catch {
      // listing_views may be missing on a fresh DB — treat as zero.
    }
    for (const row of rows) {
      if (!out.has(row.id)) out.set(row.id, 0);
    }
    return out;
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
