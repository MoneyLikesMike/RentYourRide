import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThanOrEqual, QueryFailedError, Repository } from 'typeorm';
import { ListingEntity } from '../entities/listing.entity';
import { ListingViewEntity } from '../entities/listing-view.entity';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { assertIdentityVerified } from '../common/user-verification';
import {
  DATE_BLOCKING_BOOKING_STATUSES,
} from '../bookings/booking-date-ranges';
import { listingTimeZone, ymdInZone } from '../bookings/booking-time';
import { applyInstantBookTerms } from './instant-book-terms';
import { isLocalMediaUri, replaceListingPhotos } from './listing-photos';
import {
  dailyPriceMap,
  discountsFor,
  nextDates,
  provinceCode,
  suggestionFromPrices,
} from './smart-price';
import {
  NEW_LISTING_HOSTING_DEFAULTS,
  blockedRangesForListing,
  listingUnavailableForSearch,
  blockedYmdsFromAvailability,
  calendarMonth,
  listingZone,
  ymdsToAvailabilityRanges,
  type OccupiedTrip,
} from '../bookings/listing-availability';
import { honestHostRating } from '../common/listing-rating';
import { toPublicListingDto, PublicListingDto } from './public-listing.dto';
import { listingStatus, normalizeSmartPricingDto, isListingRemoved } from './listing-status';
import { PayoutsService } from '../payouts/payouts.service';

type HostListingWrite = Partial<ListingEntity> & { applyHostingDefaults?: boolean };

@Injectable()
export class ListingsService {
  constructor(
    @InjectRepository(ListingEntity)
    private readonly repo: Repository<ListingEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(ListingViewEntity)
    private readonly views: Repository<ListingViewEntity>,
    private readonly notifications: NotificationsService,
    private readonly payouts: PayoutsService,
  ) {}

  private async requireVerifiedHost(hostUserId: string): Promise<UserEntity> {
    const user = await this.users.findOne({ where: { id: hostUserId } });
    if (!user) throw new NotFoundException('User not found');
    assertIdentityVerified(user);
    return user;
  }

  private assertHostProfilePhoto(user: UserEntity): void {
    if (user.avatarUrl?.trim()) return;
    throw new ForbiddenException({
      code: 'PROFILE_PHOTO_REQUIRED',
      message:
        'Add a profile photo before you can list a vehicle. Guests need to see who they are booking with.',
    });
  }

  private mapPersistenceError(err: unknown): never {
    if (err instanceof QueryFailedError) {
      const code = (err as { code?: string }).code;
      if (code === '23505') {
        throw new ConflictException('This vehicle VIN is already listed');
      }
    }
    throw err;
  }

  async search(
    q?: string,
    city?: string,
    latitude?: number,
    longitude?: number,
    radiusKm = 50,
    startMs?: number,
    endMs?: number,
    searchGuestId?: string | null,
  ): Promise<ListingEntity[]> {
    const qb = this.repo
      .createQueryBuilder('l')
      .leftJoinAndSelect('l.host', 'host')
      .where('l.active = true AND l.published = true');

    const parts: string[] = [];
    const params: Record<string, string | number> = {};
    let cityClause = '';

    if (city?.trim()) {
      const segments = city
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const primary = segments[0] ?? city.trim();
      const secondary = segments.length > 1 ? segments[1] : '';
      cityClause =
        '(LOWER(l.city) = LOWER(:cityPrimary) OR LOWER(l.city) LIKE :cityLike OR LOWER(l.pickup_address) LIKE :cityLike' +
          (secondary
            ? ' OR LOWER(l.city) = LOWER(:citySecondary) OR LOWER(l.pickup_address) LIKE :citySecondaryLike'
            : '') +
          ')';
      params.cityPrimary = primary;
      params.cityLike = `%${primary.toLowerCase()}%`;
      if (secondary) {
        params.citySecondary = secondary;
        params.citySecondaryLike = `%${secondary.toLowerCase()}%`;
      }
    }

    const hasCoordinates =
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude! >= -90 &&
      latitude! <= 90 &&
      longitude! >= -180 &&
      longitude! <= 180;
    if (hasCoordinates) {
      // Great-circle distance in kilometres. This lets searches for a major
      // city include nearby municipalities (for example Headingley in a
      // Winnipeg search) without requiring PostGIS.
      const distanceClause = `(
        l.latitude IS NOT NULL
        AND l.longitude IS NOT NULL
        AND 6371 * ACOS(
          LEAST(1, GREATEST(-1,
            COS(RADIANS(:searchLat)) * COS(RADIANS(l.latitude))
            * COS(RADIANS(l.longitude) - RADIANS(:searchLng))
            + SIN(RADIANS(:searchLat)) * SIN(RADIANS(l.latitude))
          ))
        ) <= :radiusKm
      )`;
      parts.push(cityClause ? `(${cityClause} OR ${distanceClause})` : distanceClause);
      params.searchLat = latitude!;
      params.searchLng = longitude!;
      params.radiusKm = Math.min(100, Math.max(1, radiusKm));
    } else if (cityClause) {
      parts.push(cityClause);
    }

    if (q?.trim()) {
      parts.push(
        '(LOWER(l.title) LIKE :q OR LOWER(l.city) LIKE :q OR LOWER(l.pickup_address) LIKE :q)',
      );
      params.q = `%${q.trim().toLowerCase()}%`;
    }

    if (parts.length) {
      qb.andWhere(parts.join(' AND '), params);
    }

    qb.orderBy('l.createdAt', 'DESC');
    const rows = await qb.getMany();
    return this.omitUnavailable(rows, startMs, endMs, searchGuestId);
  }

  /** Drop rides booked or blocked on any day of the searched range. */
  private async omitUnavailable(
    rows: ListingEntity[],
    startMs?: number,
    endMs?: number,
    searchGuestId?: string | null,
  ): Promise<ListingEntity[]> {
    if (!rows.length || !Number.isFinite(startMs) || !Number.isFinite(endMs)) return rows;
    const bookings = await this.bookings.find({
      where: { listingId: In(rows.map((row) => row.id)), status: In(DATE_BLOCKING_BOOKING_STATUSES) },
    });
    const trips = new Map<string, OccupiedTrip[]>();
    for (const booking of bookings) {
      const start = Number((booking.bookingDates as { start?: number } | null)?.start);
      const end = Number((booking.bookingDates as { end?: number } | null)?.end);
      if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
      const list = trips.get(booking.listingId) || [];
      list.push({ startMs: start, endMs: end, guestUserId: booking.guestUserId });
      trips.set(booking.listingId, list);
    }
    return rows.filter((row) => {
      const occupied = trips.get(row.id) || [];
      return !listingUnavailableForSearch(
        row,
        startMs as number,
        endMs as number,
        occupied,
        blockedYmdsFromAvailability(row.availability, listingZone(row)),
        blockedRangesForListing(row, occupied),
        searchGuestId,
      );
    });
  }

  async citySuggestions(input: string): Promise<string[]> {
    const q = input.trim().toLowerCase();
    if (q.length < 2) return [];
    const rows = await this.repo
      .createQueryBuilder('l')
      .select('DISTINCT l.city', 'city')
      .where('l.active = true AND l.published = true')
      .andWhere('LOWER(l.city) LIKE :q', { q: `%${q}%` })
      .orderBy('l.city', 'ASC')
      .limit(8)
      .getRawMany<{ city: string }>();
    return rows.map((r) => r.city).filter(Boolean);
  }

  async findPublic(id: string): Promise<ListingEntity> {
    const listing = await this.repo.findOne({
      where: { id },
      relations: ['host'],
    });
    if (!listing || !listing.active || !listing.published) {
      throw new NotFoundException('Listing not found');
    }
    return listing;
  }

  /**
   * Public blocked date ranges for a listing = host manual blocks + open bookings.
   * Cancelled, declined, and completed bookings are not in DATE_BLOCKING_BOOKING_STATUSES,
   * so cancelling a confirmed trip reopens those dates.
   * Safe to expose (no guest/payment details).
   * Timestamps are the stored booking/manual bounds so mobile local calendars align.
   */
  async getBlockedRanges(
    listingId: string,
    listing?: ListingEntity,
  ): Promise<Array<{ start: string; end: string }>> {
    const row = listing ?? (await this.findPublic(listingId));
    const trips = await this.occupiedTrips(row.id);
    return blockedRangesForListing(row, trips);
  }

  private async occupiedTrips(listingId: string): Promise<Array<OccupiedTrip & { id: string; guestFirstName: string }>> {
    const openBookings = await this.bookings.find({
      where: {
        listingId,
        status: In(DATE_BLOCKING_BOOKING_STATUSES),
      },
      relations: ['guest'],
    });
    const trips: Array<OccupiedTrip & { id: string; guestFirstName: string }> = [];
    for (const booking of openBookings) {
      const dates = booking.bookingDates as { start?: number; end?: number; startTime?: string; endTime?: string };
      const startMs = Number(dates?.start);
      const endMs = Number(dates?.end);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) continue;
      const first = (booking.guest?.firstName || '').trim();
      trips.push({
        id: booking.id,
        startMs,
        endMs,
        startTime: typeof dates?.startTime === 'string' ? dates.startTime : '',
        endTime: typeof dates?.endTime === 'string' ? dates.endTime : '',
        guestFirstName: first || 'Guest',
      });
    }
    return trips;
  }

  /**
   * Search / map cards: listing-scoped ★ / trips / reviews (match detail page).
   * hostTrips stay host-wide for the home “New hosts” strip.
   */
  async toPublicCards(rows: ListingEntity[]): Promise<PublicListingDto[]> {
    const [hostTrust, listingTrust] = await Promise.all([
      this.hostTrustByHost(rows.map((row) => row.hostUserId)),
      this.listingTrustByIds(rows.map((row) => row.id)),
    ]);
    return rows.map((row) => {
      const dto = toPublicListingDto(row);
      const host = hostTrust.get(row.hostUserId);
      const listing = listingTrust.get(row.id) || { trips: 0, reviews: [] };
      const listingReviews = this.presentReviews(listing.reviews);
      return {
        ...dto,
        hostTrips: host?.trips ?? 0,
        hostTrustRating: host ? honestHostRating(host.reviews) : 0,
        listingTrips: listing.trips,
        guestReviews: listingReviews,
        hostRating: honestHostRating(listingReviews),
      };
    });
  }

  /**
   * Completed trips and guest-review ratings for a host. The listing columns
   * stay at their defaults, so "new host" has to come from finished bookings.
   */
  private async hostTrustByHost(hostIds: string[]): Promise<Map<string, { trips: number; reviews: unknown[] }>> {
    const unique = [...new Set(hostIds.filter(Boolean))];
    const out = new Map<string, { trips: number; reviews: unknown[] }>();
    if (!unique.length) return out;
    const raw = (await this.bookings.query(
      `SELECT b.host_user_id,
              COUNT(*) FILTER (WHERE b.status = 'completed')::int AS trips,
              jsonb_agg(jsonb_build_object(
                'rating', b.lifecycle->'guestReview'->>'rating',
                'publicText', COALESCE(b.lifecycle->'guestReview'->>'text', b.lifecycle->'guestReview'->>'publicText', ''),
                'guestName', COALESCE(NULLIF(g.first_name, ''), 'Guest'),
                'guestUserId', g.id::text,
                'bookingId', b.id::text
              )) FILTER (
                WHERE jsonb_typeof(b.lifecycle->'guestReview') = 'object'
                  AND (b.lifecycle->'guestReview'->>'rating') IS NOT NULL
              ) AS reviews
       FROM bookings b
       LEFT JOIN users g ON g.id = b.guest_user_id
       WHERE b.host_user_id = ANY($1::uuid[])
       GROUP BY b.host_user_id`,
      [unique],
    )) as Array<{ host_user_id: string; trips: number; reviews: unknown[] | null }>;
    for (const row of raw) {
      out.set(row.host_user_id, {
        trips: Number(row.trips) || 0,
        reviews: Array.isArray(row.reviews) ? row.reviews.filter(Boolean) : [],
      });
    }
    return out;
  }

  private presentReviews(reviews: unknown[] | null | undefined): unknown[] {
    if (!Array.isArray(reviews)) return [];
    return reviews.map((raw) => {
      const row = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
      const rating = Number(row.rating);
      const text = String(row.publicText || row.text || '').trim();
      const name = String(row.guestName || row.reviewerName || 'Guest').trim().split(/\s+/)[0] || 'Guest';
      const guestUserId = String(row.guestUserId || '').trim() || undefined;
      return {
        ...row,
        rating: Number.isFinite(rating) ? rating : 0,
        publicText: text,
        text,
        guestName: name,
        guestUserId,
      };
    });
  }

  /** Batch listing-scoped trips/reviews (title line + Manage stats). */
  private async listingTrustByIds(
    listingIds: string[],
  ): Promise<Map<string, { trips: number; reviews: unknown[] }>> {
    const unique = [...new Set(listingIds.filter(Boolean))];
    const out = new Map<string, { trips: number; reviews: unknown[] }>();
    if (!unique.length) return out;
    const raw = (await this.bookings.query(
      `SELECT b.listing_id::text AS listing_id,
              COUNT(*) FILTER (WHERE b.status = 'completed')::int AS trips,
              jsonb_agg(jsonb_build_object(
                'rating', b.lifecycle->'guestReview'->>'rating',
                'publicText', COALESCE(b.lifecycle->'guestReview'->>'text', b.lifecycle->'guestReview'->>'publicText', ''),
                'guestName', COALESCE(NULLIF(g.first_name, ''), 'Guest'),
                'guestUserId', g.id::text,
                'bookingId', b.id::text
              )) FILTER (
                WHERE jsonb_typeof(b.lifecycle->'guestReview') = 'object'
                  AND (b.lifecycle->'guestReview'->>'rating') IS NOT NULL
              ) AS reviews
       FROM bookings b
       LEFT JOIN users g ON g.id = b.guest_user_id
       WHERE b.listing_id = ANY($1::uuid[])
       GROUP BY b.listing_id`,
      [unique],
    )) as Array<{ listing_id: string; trips: number; reviews: unknown[] | null }>;
    for (const row of raw) {
      out.set(row.listing_id, {
        trips: Number(row.trips) || 0,
        reviews: this.presentReviews(Array.isArray(row.reviews) ? row.reviews.filter(Boolean) : []),
      });
    }
    for (const id of unique) {
      if (!out.has(id)) out.set(id, { trips: 0, reviews: [] });
    }
    return out;
  }

  /**
   * Host list: listing-scoped reviews/rating for Manage stats; hostTrips stay host-wide
   * for any host-level UI. listingTrips is this ride’s completed trips.
   */
  async hostCards(rows: ListingEntity[]) {
    const [hostTrust, listingTrust] = await Promise.all([
      this.hostTrustByHost(rows.map((row) => row.hostUserId)),
      this.listingTrustByIds(rows.map((row) => row.id)),
    ]);
    return rows.map((row) => {
      const dto = row.toHostDto();
      const host = hostTrust.get(row.hostUserId);
      const listing = listingTrust.get(row.id) || { trips: 0, reviews: [] };
      const listingReviews = listing.reviews;
      return {
        ...dto,
        hostTrips: host?.trips ?? 0,
        hostTrustRating: host ? honestHostRating(host.reviews) : 0,
        listingTrips: listing.trips,
        guestReviews: listingReviews,
        hostRating: honestHostRating(listingReviews),
      };
    });
  }

  /**
   * Public listing detail: title + reviews are listing-scoped; Hosted by uses host totals.
   */
  async toPublicDetailDto(listing: ListingEntity) {
    const [hostTrustMap, listingTrustMap, blockedRanges] = await Promise.all([
      this.hostTrustByHost([listing.hostUserId]),
      this.listingTrustByIds([listing.id]),
      this.getBlockedRanges(listing.id, listing),
    ]);
    const host = hostTrustMap.get(listing.hostUserId);
    const listingOnly = listingTrustMap.get(listing.id) || { trips: 0, reviews: [] };
    const base = toPublicListingDto(listing);
    return {
      ...base,
      guestReviews: listingOnly.reviews,
      hostRating: honestHostRating(listingOnly.reviews),
      listingTrips: listingOnly.trips,
      hostTrips: host?.trips ?? 0,
      hostTrustRating: host ? honestHostRating(host.reviews) : 0,
      blockedRanges,
      calendarData: {
        blockedRanges: blockedRanges.map((r) => ({
          start: Date.parse(r.start),
          end: Date.parse(r.end),
        })),
      },
    };
  }

  /** Completed trips + guest reviews for one listing. */
  async listingTrust(listingId: string): Promise<{ trips: number; reviews: unknown[] }> {
    const map = await this.listingTrustByIds([listingId]);
    return map.get(listingId) || { trips: 0, reviews: [] };
  }

  /** Host preview: public detail + wizard fields + smartPricing for You’re live chips. */
  async toHostPreviewDto(listing: ListingEntity) {
    const detail = await this.toPublicDetailDto(listing);
    return {
      ...detail,
      draftStep: listing.draftStep ?? null,
      published: listing.published,
      active: listing.active,
      vin: listing.vin ?? undefined,
      snoozedUntil: listing.snoozedUntil
        ? new Date(listing.snoozedUntil).toISOString()
        : null,
      status: listingStatus(listing),
      smartPricing: listing.smartPricing ?? null,
      dailyPrices: listing.dailyPrices ?? null,
      pickupAddress: listing.pickupAddress,
    };
  }

  async findForHost(hostUserId: string, id: string): Promise<ListingEntity> {
    const listing = await this.repo.findOne({
      where: { id, hostUserId },
      relations: ['host'],
    });
    if (!listing) throw new NotFoundException('Listing not found');
    return listing;
  }

  async hostList(hostUserId: string): Promise<ListingEntity[]> {
    const rows = await this.repo.find({
      where: { hostUserId },
      relations: ['host'],
      order: { createdAt: 'DESC' },
    });
    return rows.filter((row) => !isListingRemoved(row));
  }

  async vinTaken(vin: string): Promise<boolean> {
    const normalized = vin.trim().toUpperCase();
    if (!normalized) return false;
    const found = await this.repo
      .createQueryBuilder('listing')
      .where('listing.vin = :vin', { vin: normalized })
      .andWhere('(listing.active = TRUE OR listing.published = TRUE)')
      .getOne();
    return !!found;
  }

  /** Prefer body.vin; fall back to vehicleData.vin so unique index can block duplicates. */
  private resolveVin(
    body: Partial<ListingEntity> & { vehicleData?: Record<string, unknown> | null },
  ): string | null {
    const direct = typeof body.vin === 'string' ? body.vin.trim() : '';
    if (direct) return direct.toUpperCase();
    const vd = body.vehicleData;
    const nested =
      vd && typeof vd === 'object' && typeof vd.vin === 'string' ? vd.vin.trim() : '';
    return nested ? nested.toUpperCase() : null;
  }

  async create(hostUserId: string, body: HostListingWrite): Promise<ListingEntity> {
    const host = await this.requireVerifiedHost(hostUserId);
    this.assertHostProfilePhoto(host);
    const vin = this.resolveVin(body as Partial<ListingEntity> & { vehicleData?: Record<string, unknown> | null });
    const listing = this.repo.create({
      hostUserId,
      city: body.city || 'Winnipeg',
      title: body.title || 'My vehicle',
      description: body.description ?? '',
      vehicleType: body.vehicleType || 'SEDAN',
      photos: replaceListingPhotos(body.photos ?? []),
      pricePerDay: String(body.pricePerDay ?? '40'),
      weeklyDiscount: body.weeklyDiscount ?? null,
      monthlyDiscount: body.monthlyDiscount ?? null,
      deliveryPrice: body.deliveryPrice != null ? String(body.deliveryPrice) : null,
      dailyKm: body.dailyKm ?? null,
      instantBooking: body.instantBooking ?? false,
      latitude: body.latitude ?? null,
      longitude: body.longitude ?? null,
      pickupAddress: body.pickupAddress || '',
      active: body.active !== false,
      published: body.published ?? false,
      vin,
      carFeatures: body.carFeatures ?? [],
      extras: body.extras ?? {},
      availability: this.assertBlockedDayRanges(body.availability),
      licensePlate: body.licensePlate ?? null,
      licenseProvince: body.licenseProvince ?? null,
      vehicleData: body.vehicleData ?? null,
      smartPricing: body.smartPricing ?? null,
      hours: body.hours ?? null,
      noticeMinutes: body.noticeMinutes ?? null,
      turnoverMinutes: body.turnoverMinutes ?? null,
      minTripDays: body.minTripDays ?? null,
      maxTripDays: body.maxTripDays ?? null,
      deliveryRadiusKm: body.deliveryRadiusKm ?? null,
      deliveryEnabled: body.deliveryEnabled ?? null,
      checkInInstructions: body.checkInInstructions ?? null,
      checkOutInstructions: body.checkOutInstructions ?? null,
      video: this.savedVideo(body.video),
      snoozedUntil: body.snoozedUntil ? new Date(body.snoozedUntil) : null,
      draftStep: body.draftStep ?? null,
    });
    if (body.draftStep != null || body.applyHostingDefaults) {
      this.fillHostingDefaults(listing, body);
    }
    applyInstantBookTerms(listing, body, false);
    await this.refreshSmartPrices(listing);
    if (listing.snoozedUntil) listing.active = false;
    try {
      const saved = await this.repo.save(listing);
      this.notifications.newListingCreated(saved.id);
      return saved;
    } catch (err) {
      this.mapPersistenceError(err);
    }
  }

  async update(hostUserId: string, id: string, patch: HostListingWrite) {
    const listing = await this.findForHost(hostUserId, id);
    // Host PATCH must not change verification — use publish()/unpublish()/softDelete().
    // Matches legacy UpdateRideDTO (no isVerified field).
    const wasInstant = listing.instantBooking === true;
    const previousExtras = { ...(listing.extras || {}) };
    const {
      published: _published,
      applyHostingDefaults: _defaults,
      photos: incomingPhotos,
      dailyPrices: _dailyPrices,
      availability: incomingAvailability,
      ...safePatch
    } = patch;
    Object.assign(listing, safePatch);
    if (incomingAvailability !== undefined) {
      // Blocked-day ranges only — never hours / notice / turnover objects.
      listing.availability = this.assertBlockedDayRanges(incomingAvailability);
    }
    if (Array.isArray(incomingPhotos)) {
      listing.photos = replaceListingPhotos(incomingPhotos);
    }
    if (patch.extras && typeof patch.extras === 'object') {
      listing.extras = { ...previousExtras, ...patch.extras };
    }
    if (patch.video) listing.video = this.savedVideo(patch.video);
    if (patch.draftStep === 4 || patch.draftStep === 6 || patch.applyHostingDefaults) {
      this.fillHostingDefaults(listing, patch);
    }
    applyInstantBookTerms(listing, patch, wasInstant);
    if (patch.smartPricing || patch.pricePerDay != null || patch.draftStep === 4) {
      await this.refreshSmartPrices(listing);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'snoozedUntil')) {
      listing.snoozedUntil = patch.snoozedUntil ? new Date(patch.snoozedUntil) : null;
      listing.active = !listing.snoozedUntil;
    }
    const resolvedVin = this.resolveVin(
      patch as Partial<ListingEntity> & { vehicleData?: Record<string, unknown> | null },
    );
    if (patch.vin !== undefined || (resolvedVin && !listing.vin)) {
      listing.vin = resolvedVin ?? (patch.vin === null || patch.vin === '' ? null : listing.vin);
    }
    if (typeof listing.pricePerDay === 'number') {
      listing.pricePerDay = String(listing.pricePerDay);
    }
    if (
      listing.deliveryPrice != null &&
      typeof listing.deliveryPrice === 'number'
    ) {
      listing.deliveryPrice = String(listing.deliveryPrice);
    }
    try {
      return await this.repo.save(listing);
    } catch (err) {
      this.mapPersistenceError(err);
    }
  }

  async softDelete(hostUserId: string, id: string) {
    const listing = await this.findForHost(hostUserId, id);
    const upcoming = await this.bookings.count({
      where: { listingId: id, status: In(DATE_BLOCKING_BOOKING_STATUSES) },
    });
    if (upcoming > 0) {
      throw new BadRequestException('This ride has upcoming trips. Remove it after they finish.');
    }
    listing.active = false;
    listing.published = false;
    listing.extras = {
      ...(listing.extras && typeof listing.extras === 'object' ? listing.extras : {}),
      deletedAt: new Date().toISOString(),
    };
    // The VIN unique index blocks the same car from being listed again.
    listing.vin = null;
    if (listing.vehicleData && typeof listing.vehicleData === 'object') {
      const { vin: _removed, ...rest } = listing.vehicleData;
      listing.vehicleData = rest;
    }
    await this.repo.save(listing);
    return { ok: true };
  }

  async publish(hostUserId: string, id: string, published: boolean) {
    if (published) {
      const host = await this.requireVerifiedHost(hostUserId);
      this.assertHostProfilePhoto(host);
    }
    const listing = await this.findForHost(hostUserId, id);
    if (published && replaceListingPhotos(listing.photos).length === 0) {
      throw new BadRequestException('Add a photo of the ride before you publish it.');
    }
    listing.published = published;
    if (published) {
      listing.active = true;
      listing.draftStep = null;
      listing.snoozedUntil = null;
    } else {
      listing.active = false;
    }
    await this.repo.save(listing);
    if (published) {
      try {
        await this.payouts.refreshBusinessUrl(hostUserId);
      } catch {
        /* Publishing still succeeds if Stripe cannot take the new URL yet. */
      }
    }
    return listing;
  }

  /** A listing stores the uploaded URL only. A phone path is rejected. */
  private savedVideo(video: { uri?: string; durationSec?: number | null; muted?: boolean } | null | undefined) {
    if (!video) return null;
    const uri = typeof video.uri === 'string' ? video.uri.trim() : '';
    if (!uri) return null;
    if (isLocalMediaUri(uri)) {
      throw new BadRequestException('Upload the video before saving it.');
    }
    return { uri, durationSec: video.durationSec ?? null, muted: true as const };
  }

  async ensureHost(user: UserEntity) {
    // Admins can also host; never demote them to host (breaks admin login).
    if (user.role === 'admin' || user.role === 'host') {
      return;
    }
    user.role = 'host';
    await this.repo.manager.getRepository(UserEntity).save(user);
  }

  async appendPhoto(
    hostUserId: string,
    listingId: string,
    uri: string,
    meta?: { type?: 'image' | 'video'; durationSec?: number | null; slot?: string; order?: number },
  ) {
    const listing = await this.findForHost(hostUserId, listingId);
    const photos = [...(listing.photos || [])];
    const entry: { uri: string; type?: string; slot?: string; order?: number } = { uri };
    if (meta?.type === 'video' || meta?.type === 'image') {
      entry.type = meta.type;
    }
    if (meta?.slot) entry.slot = meta.slot;
    if (meta?.order != null) entry.order = meta.order;
    photos.push(entry);
    listing.photos = photos;
    if (meta?.type === 'video') {
      listing.video = {
        uri,
        durationSec: meta.durationSec ?? null,
        muted: true,
      };
    }
    await this.repo.save(listing);
    return listing;
  }

  async calendar(hostUserId: string, id: string, month: string) {
    if (!/^\d{4}-\d{2}$/.test(month || '')) {
      throw new BadRequestException('month must be YYYY-MM');
    }
    const listing = await this.findForHost(hostUserId, id);
    const trips = await this.occupiedTrips(listing.id);
    const tz = listingZone(listing);
    return {
      month,
      days: calendarMonth({
        listing,
        month,
        todayYmd: ymdInZone(Date.now(), tz),
        price: Number(listing.pricePerDay) || null,
        dailyPrices: this.normalizeSmartPricing(listing)?.enabled ? listing.dailyPrices : null,
        trips,
      }),
    };
  }

  async setBlockedDays(hostUserId: string, id: string, add: string[] = [], remove: string[] = []) {
    const listing = await this.findForHost(hostUserId, id);
    const tz = listingZone(listing);
    const days = new Set(blockedYmdsFromAvailability(listing.availability, tz));
    const booked = new Set<string>();
    for (const trip of await this.occupiedTrips(listing.id)) {
      const start = ymdInZone(trip.startMs, tz);
      const end = ymdInZone(trip.endMs, tz);
      let cursor = start;
      let guard = 0;
      while (cursor <= end && guard < 4000) {
        booked.add(cursor);
        const [year, month, day] = cursor.split('-').map(Number);
        cursor = new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
        guard += 1;
      }
    }
    for (const day of add) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
        throw new BadRequestException('Blocked days use YYYY-MM-DD');
      }
      if (booked.has(day)) {
        throw new ConflictException('A trip already covers that day');
      }
      days.add(day);
    }
    for (const day of remove) days.delete(day);
    listing.availability = ymdsToAvailabilityRanges([...days], tz);
    await this.repo.save(listing);
    return { availability: listing.availability, blockedDays: [...days].sort() };
  }

  /** Public listing detail. The host looking at their own ride is not counted. */
  async recordView(listing: ListingEntity, viewerId?: string | null) {
    if (viewerId && viewerId === listing.hostUserId) return;
    const day = ymdInZone(Date.now(), listingTimeZone(listing));
    await this.views.query(
      `INSERT INTO listing_views (id, listing_id, day, count)
       VALUES (gen_random_uuid(), $1, $2, 1)
       ON CONFLICT (listing_id, day) DO UPDATE SET count = listing_views.count + 1`,
      [listing.id, day],
    );
  }

  async viewsThisWeek(listing: ListingEntity): Promise<number> {
    const tz = listingTimeZone(listing);
    const today = ymdInZone(Date.now(), tz);
    const [year, month, day] = today.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, day - 6)).toISOString().slice(0, 10);
    const rows = await this.views.query(
      `SELECT COALESCE(SUM(count), 0)::int AS views
       FROM listing_views
       WHERE listing_id = $1 AND day >= $2 AND day <= $3`,
      [listing.id, start, today],
    ) as Array<{ views: number }>;
    return Number(rows[0]?.views) || 0;
  }

  async unsnoozeDue(now: Date): Promise<number> {
    const due = await this.repo.find({
      where: { snoozedUntil: LessThanOrEqual(now) },
    });
    for (const listing of due) {
      listing.snoozedUntil = null;
      listing.active = true;
      await this.repo.save(listing);
      const host = await this.users.findOne({ where: { id: listing.hostUserId } });
      if (host) this.notifications.listingUnsnoozed(host, listing.id);
    }
    return due.length;
  }

  async suggestSmartPrice(city: string, vehicleType: string, year: number | null, hostPrice: number) {
    const prices = await this.comparablePrices(city, vehicleType, year, null);
    return suggestionFromPrices(prices, hostPrice > 0 ? hostPrice : 40);
  }

  async refreshDueSmartPrices(now = new Date()): Promise<number> {
    const rows = await this.repo.find();
    let count = 0;
    for (const listing of rows) {
      if (!listing.smartPricing?.enabled) continue;
      const hour = Number(new Intl.DateTimeFormat('en-CA', {
        timeZone: listingTimeZone(listing),
        hour: 'numeric',
        hourCycle: 'h23',
      }).format(now));
      if (hour !== 4) continue;
      await this.refreshSmartPrices(listing);
      await this.repo.save(listing);
      count += 1;
    }
    return count;
  }

  private async comparablePrices(city: string, vehicleType: string, year: number | null, exceptId: string | null) {
    const rows = await this.repo.find({ where: { published: true, active: true } });
    return rows.filter((row) => {
      if (exceptId && row.id === exceptId) return false;
      if ((row.city || '').trim().toLowerCase() !== city.trim().toLowerCase()) return false;
      if ((row.vehicleType || '').toUpperCase() !== vehicleType.toUpperCase()) return false;
      if (year != null) {
        const rowYear = Number((row.vehicleData as { year?: unknown } | null)?.year);
        if (!Number.isFinite(rowYear) || Math.abs(rowYear - year) > 3) return false;
      }
      return Number(row.pricePerDay) > 0;
    }).map((row) => Number(row.pricePerDay));
  }

  private normalizeSmartPricing(listing: ListingEntity) {
    const raw = listing.smartPricing as unknown;
    if (raw == null) return null;
    if (raw === true) {
      listing.smartPricing = { enabled: true, belowPct: 10, minDaily: null, maxDaily: null };
      return listing.smartPricing;
    }
    if (raw === false) {
      listing.smartPricing = { enabled: false, belowPct: 10, minDaily: null, maxDaily: null };
      return listing.smartPricing;
    }
    if (typeof raw === 'object' && raw && typeof (raw as { enabled?: unknown }).enabled === 'boolean') {
      return listing.smartPricing;
    }
    listing.smartPricing = { enabled: true, belowPct: 10, minDaily: null, maxDaily: null };
    return listing.smartPricing;
  }

  private async refreshSmartPrices(listing: ListingEntity) {
    const smart = this.normalizeSmartPricing(listing);
    if (!smart?.enabled) {
      listing.dailyPrices = null;
      return;
    }
    const hostPrice = Number(listing.pricePerDay) || 40;
    const year = Number((listing.vehicleData as { year?: unknown } | null)?.year);
    const prices = await this.comparablePrices(
      listing.city || 'Winnipeg',
      listing.vehicleType || 'SEDAN',
      Number.isFinite(year) ? year : null,
      listing.id,
    );
    const suggestion = suggestionFromPrices(prices, hostPrice);
    const below = smart.belowPct === 5 || smart.belowPct === 15 ? smart.belowPct : 10;
    const minDaily = smart.minDaily ?? Math.round(hostPrice * 0.75);
    const maxDaily = smart.maxDaily ?? Math.round(hostPrice * 1.5);
    const today = ymdInZone(Date.now(), listingTimeZone(listing));
    // Guest-facing day prices use the host's saved pricePerDay as the counter base.
    listing.dailyPrices = dailyPriceMap({
      dates: nextDates(today, 60),
      rateBase: hostPrice,
      applyBelow: suggestion.applyBelow,
      belowPct: below,
      minDaily,
      maxDaily,
      province: provinceCode(listing.pickupAddress, listing.city),
    });
    const discounts = discountsFor({
      hostWeekly: Number(listing.weeklyDiscount),
      hostMonthly: Number(listing.monthlyDiscount),
      belowPct: below,
      providerWeekly: suggestion.providerWeekly,
      providerMonthly: suggestion.providerMonthly,
    });
    listing.weeklyDiscount = String(discounts.weekly);
    listing.monthlyDiscount = String(discounts.monthly);
  }

  private fillHostingDefaults(listing: ListingEntity, patch: HostListingWrite) {
    const sent = (key: string) => Object.prototype.hasOwnProperty.call(patch, key);
    const defaults = NEW_LISTING_HOSTING_DEFAULTS;
    if (listing.hours == null && !sent('hours')) listing.hours = defaults.hours;
    if (listing.noticeMinutes == null && !sent('noticeMinutes')) listing.noticeMinutes = defaults.noticeMinutes;
    if (listing.turnoverMinutes == null && !sent('turnoverMinutes')) listing.turnoverMinutes = defaults.turnoverMinutes;
    if (listing.minTripDays == null && !sent('minTripDays')) listing.minTripDays = defaults.minTripDays;
    if (listing.maxTripDays == null && !sent('maxTripDays')) listing.maxTripDays = defaults.maxTripDays;
    if (listing.deliveryRadiusKm == null && !sent('deliveryRadiusKm')) listing.deliveryRadiusKm = defaults.deliveryRadiusKm;
    if (listing.smartPricing == null && !sent('smartPricing')) listing.smartPricing = defaults.smartPricing;
  }

  /** Blocked-day ranges only. Hours / notice / turnover belong on their own columns. */
  private assertBlockedDayRanges(
    value: unknown,
  ): Array<{ start: string; end: string }> {
    if (value == null) return [];
    if (!Array.isArray(value)) {
      throw new BadRequestException(
        'availability must be an array of blocked-day ranges with start and end',
      );
    }
    for (const range of value) {
      if (
        !range
        || typeof range !== 'object'
        || typeof (range as { start?: unknown }).start !== 'string'
        || typeof (range as { end?: unknown }).end !== 'string'
        || !(range as { start: string }).start
        || !(range as { end: string }).end
      ) {
        throw new BadRequestException(
          'availability must be an array of blocked-day ranges with start and end',
        );
      }
    }
    return value as Array<{ start: string; end: string }>;
  }

}
