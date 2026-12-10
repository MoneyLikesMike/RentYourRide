import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { sanitizeHostBioForDisplay } from '../common/host-bio-display';
import { honestHostRating } from '../common/listing-rating';
import { UserEntity } from './user.entity';
import { listingTimeZone } from '../bookings/booking-time';
import { listingDisplayTitle } from '../listings/listing-display-title';
import { orderPhotosForGuests } from '../listings/listing-photos';
import { listingStatus, normalizeSmartPricingDto } from '../listings/listing-status';
import { hostCalendarData } from '../listings/host-calendar-data';

@Entity('listings')
export class ListingEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'host_user_id', type: 'uuid' })
  hostUserId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'host_user_id' })
  host: UserEntity;

  @Column({ type: 'varchar', length: 180 })
  city: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'vehicle_type', type: 'varchar', length: 64, default: 'SEDAN' })
  vehicleType: string;

  @Column({ type: 'jsonb', default: [] })
  photos: Array<{ uri?: string; type?: string; slot?: string | null; order?: number; cover?: boolean }>;

  @Column({ name: 'price_per_day', type: 'decimal', precision: 12, scale: 2 })
  pricePerDay: string;

  @Column({ name: 'weekly_discount', type: 'varchar', length: 32, nullable: true })
  weeklyDiscount: string | null;

  @Column({ name: 'monthly_discount', type: 'varchar', length: 32, nullable: true })
  monthlyDiscount: string | null;

  @Column({ name: 'delivery_price', type: 'decimal', precision: 12, scale: 2, nullable: true })
  deliveryPrice: string | null;

  @Column({ name: 'daily_km', type: 'varchar', length: 64, nullable: true })
  dailyKm: string | null;

  @Column({ name: 'instant_booking', type: 'boolean', default: false })
  instantBooking: boolean;

  @Column({ type: 'double precision', nullable: true })
  latitude: number | null;

  @Column({ type: 'double precision', nullable: true })
  longitude: number | null;

  @Column({ name: 'pickup_address', type: 'varchar', length: 512 })
  pickupAddress: string;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @Column({ type: 'boolean', default: false })
  published: boolean;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64, nullable: true })
  vin: string | null;

  @Column({ name: 'car_features', type: 'jsonb', nullable: true })
  carFeatures: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  extras: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  availability: Array<{ start: string; end: string }> | null;

  @Column({ name: 'host_trips', type: 'int', default: 0 })
  hostTrips: number;

  @Column({ name: 'host_rating', type: 'decimal', precision: 3, scale: 2, default: '0' })
  hostRating: string;

  @Column({ name: 'guest_reviews', type: 'jsonb', nullable: true })
  guestReviews: unknown[] | null;

  @Column({ name: 'license_plate', type: 'varchar', length: 32, nullable: true })
  licensePlate: string | null;

  @Column({ name: 'license_province', type: 'varchar', length: 32, nullable: true })
  licenseProvince: string | null;

  @Column({ type: 'jsonb', nullable: true })
  vehicleData: Record<string, unknown> | null;

  /** Null means today's behaviour. Defaults are applied only for the new hosting flow. */
  @Column({ name: 'smart_pricing', type: 'jsonb', nullable: true })
  smartPricing: {
    enabled: boolean;
    belowPct: 5 | 10 | 15;
    minDaily: number | null;
    maxDaily: number | null;
  } | null;

  /** Per-day smart prices, keyed by YYYY-MM-DD in the listing's time zone. */
  @Column({ name: 'daily_prices', type: 'jsonb', nullable: true })
  dailyPrices: Record<string, number> | null;

  @Column({ type: 'jsonb', nullable: true })
  hours: {
    mode: '24h' | 'same' | 'byDay';
    pickup?: { from: string; until: string };
    return?: { from: string; until: string };
    byDay?: Record<string, { from: string; until: string } | null>;
  } | null;

  @Column({ name: 'notice_minutes', type: 'int', nullable: true })
  noticeMinutes: number | null;

  @Column({ name: 'turnover_minutes', type: 'int', nullable: true })
  turnoverMinutes: number | null;

  @Column({ name: 'min_trip_days', type: 'int', nullable: true })
  minTripDays: number | null;

  @Column({ name: 'max_trip_days', type: 'int', nullable: true })
  maxTripDays: number | null;

  @Column({ name: 'delivery_radius_km', type: 'int', nullable: true })
  deliveryRadiusKm: number | null;

  /** Null means delivery is on when deliveryPrice is above 0. */
  @Column({ name: 'delivery_enabled', type: 'boolean', nullable: true })
  deliveryEnabled: boolean | null;

  @Column({ name: 'check_in_instructions', type: 'text', nullable: true })
  checkInInstructions: string | null;

  @Column({ name: 'check_out_instructions', type: 'text', nullable: true })
  checkOutInstructions: string | null;

  @Column({ type: 'jsonb', nullable: true })
  video: { uri: string; durationSec: number | null; muted: true } | null;

  @Column({ name: 'snoozed_until', type: 'timestamptz', nullable: true })
  snoozedUntil: Date | null;

  @Column({ name: 'draft_step', type: 'int', nullable: true })
  draftStep: number | null;

  @Column({ name: 'instant_book_terms_accepted_at', type: 'timestamptz', nullable: true })
  instantBookTermsAcceptedAt: Date | null;

  @Column({ name: 'instant_book_terms_version', type: 'varchar', length: 32, nullable: true })
  instantBookTermsVersion: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  toDetailDto(host?: UserEntity) {
    const h = host ?? this.host;
    const hostFullName = h ? [h.firstName, h.lastName].filter(Boolean).join(' ').trim() : '';
    return {
      id: this.id,
      city: this.city,
      timeZone: listingTimeZone(this),
      title: listingDisplayTitle(this.title, this.vehicleData),
      description: this.description ?? '',
      vehicleType: this.vehicleType,
      // Same ordered cover-first list guests see (normalizes bare string URIs too).
      photos: orderPhotosForGuests(this.photos ?? []),
      pricePerDay: Number(this.pricePerDay),
      weeklyDiscount: this.weeklyDiscount ?? '',
      monthlyDiscount: this.monthlyDiscount ?? '',
      deliveryPrice: this.deliveryPrice != null ? Number(this.deliveryPrice) : 0,
      dailyKm: this.dailyKm ?? '200 km/day',
      instantBooking: this.instantBooking,
      latitude: this.latitude ?? undefined,
      longitude: this.longitude ?? undefined,
      pickupAddress: this.pickupAddress,
      active: this.active,
      published: this.published,
      vin: this.vin ?? undefined,
      carFeatures: this.carFeatures ?? [],
      extras: this.extras ?? {},
      availability: this.availability ?? [],
      hostName: hostFullName || 'Host',
      hostTrips: this.hostTrips,
      // Never project the legacy DB default of 5 when there are no reviews.
      hostRating: honestHostRating(this.guestReviews),
      guestReviews: this.guestReviews ?? [],
      hostPhotoUri: h?.avatarUrl ?? undefined,
      hostJoinedYear: h?.createdAt ? h.createdAt.getFullYear() : undefined,
      hostBio: sanitizeHostBioForDisplay(h?.aboutBio),
      hostEmail: h?.email,
      hostPhone: h?.phone ?? undefined,
      licensePlate: this.licensePlate ?? undefined,
      licenseProvince: this.licenseProvince ?? undefined,
      vehicleData: this.vehicleData ?? undefined,
      hostUserId: this.hostUserId,
      smartPricing: normalizeSmartPricingDto(this.smartPricing),
      dailyPrices: this.dailyPrices ?? null,
      status: listingStatus(this),
      hours: this.hours ?? null,
      noticeMinutes: this.noticeMinutes ?? null,
      turnoverMinutes: this.turnoverMinutes ?? null,
      minTripDays: this.minTripDays ?? null,
      maxTripDays: this.maxTripDays ?? null,
      deliveryRadiusKm: this.deliveryRadiusKm ?? null,
      deliveryEnabled: this.deliveryEnabled ?? null,
      checkInInstructions: this.checkInInstructions ?? '',
      checkOutInstructions: this.checkOutInstructions ?? '',
      video: this.video ?? null,
      snoozedUntil: this.snoozedUntil ? new Date(this.snoozedUntil).toISOString() : null,
      draftStep: this.draftStep ?? null,
      instantBookTermsAcceptedAt: this.instantBookTermsAcceptedAt
        ? new Date(this.instantBookTermsAcceptedAt).toISOString()
        : null,
      instantBookTermsVersion: this.instantBookTermsVersion ?? null,
    };
  }

  /**
   * Host-owned listing response. Same as toDetailDto plus `calendarData`: the
   * host's manual blocks only (never bookings), always present, never null.
   * The app replaces its cached listing with this, so a stale local calendar
   * cannot re-send blocks the host removed.
   */
  toHostDto(host?: UserEntity) {
    return {
      ...this.toDetailDto(host),
      calendarData: hostCalendarData(this.availability),
    };
  }
}
