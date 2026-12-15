import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, LessThan, Repository } from 'typeorm';
import { BookingEntity, BookingStatus } from '../entities/booking.entity';
import { BookingChargeAttemptEntity } from '../entities/booking-charge-attempt.entity';
import { hostEarningParts, type HostEarningPart } from './host-earning-parts';
import { extensionOutcome } from './extension-outcome';
import { hostGuestStats } from './host-guest-stats';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { ListingEntity } from '../entities/listing.entity';
import { UserEntity } from '../entities/user.entity';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { isConfirmedTripStatus } from '../notifications/host-cancel-notify';
import { cancelEmailMoney } from '../notifications/email-vars-booking';
import { PaymentsService } from '../payments/payments.service';
import { PaymentAuthenticationRequiredException } from '../payments/authentication-required';
import { assertIdentityVerified } from '../common/user-verification';
import { devShortcutsEnabled, tripCompletionRulesEnabled } from '../common/runtime-env';
import {
  hostMayCloseStatus,
  payoutHeldUntilEnd,
  payoutMayRelease,
  sanitizeLifecyclePatch,
  transitionVerdict,
} from './trip-completion';
import { hostReplyClock, savedRequestGate } from './saved-request';
import { bookingTripNumber, mergedViewOf } from './merged-booking';
import { qaAccountEmail, qaToolsAllowed } from '../auth/qa-account';
import {
  bookingUnderNewTerms,
  lateExtensionApplies,
} from '../policy/late-policy';
import {
  RENTAL_TERMS_VERSION,
  normalizeFuel,
  photoListKey,
  readingsKey,
  readingsLocked,
  termsOnAccept,
  termsOnCreate,
  wordCount,
  type ReadingPhase,
  type TripPerson,
} from './agreement-record';
import {
  formatRentalStripeDescription,
  formatRentalStripeDescriptionFromBooking,
  formatTripOutcomeStripeDescription,
} from './booking-stripe-description';
import {
  chargeWindowStartMs,
  previewCharges,
  quoteCharges,
  quoteSelection,
  type ChargeFacts,
  type ChargeSelection,
} from './after-trip-charges';
import { applyPayoutAttempt, payoutRetryDue, type PayoutState } from './after-trip-payout';
import {
  bookedTripDays,
  BREAKDOWN_HOLD_MS,
  breakdownHoldOpen,
  dueHostPayoutParts,
  freshBreakdownHold,
  hostPayoutScheduleForBooking,
  hostShareOfRefundedDailyRate,
  payoutFigures,
  TRIP_IN_PROGRESS_STATUSES,
  type BreakdownHold,
  type BreakdownRefundRecord,
  type PlannedHostPayoutPart,
  type StoredHostPayoutPart,
} from './host-payout-schedule';
import {
  DATE_BLOCKING_BOOKING_STATUSES,
  bookingDatesToDayRange,
  dayRangesOverlap,
  manualAvailabilityToDayRanges,
  toDayRangeMs,
} from './booking-date-ranges';
import {
  bookingSnapshotAccess,
  redactListingSnapshotForViewer,
  redactTripAddressForGuest,
} from './booking-snapshot-access';
import { resolveCreateBooking } from './booking-create-mode';
import { alignPricingToSpan, getTripBillingDays, pricingBillingDays, warnSavedTripDays } from './trip-billing-days';
import { nextDates, stayBase } from '../listings/smart-price';
import {
  blockedYmdsFromAvailability,
  extensionCap,
  extensionEndAllowed,
  listingZone,
  tripLengthRejection,
  tripRejection,
  usesNewAvailability,
} from './listing-availability';
import {
  AUTO_EXTEND_STATUSES,
  autoExtendBlockedMessage,
  autoExtendCopy,
  autoExtendEndLabel,
  decideAutoExtend,
  type AutoExtendVerdict,
} from './auto-extend';
import {
  extensionDayCounts,
  extensionHoldIdempotencyKey,
  mergeExtensionIntoTrip,
  quoteExtensionStay,
  type ExtensionObstacle,
} from './extension-quote';
import {
  formatZonedClock,
  formatZonedDateShort,
  isTripEndOnOrBeforeStart,
  isTripStartInPast,
  listingTimeZone,
  normalizeBookingDates,
  ymdInZone,
} from './booking-time';
import {
  hostEarningsForPricing,
  hostEarningsPricingFields,
  hostNetCentsForPricing,
  lateCancellationKeep,
  planExtensionHostPayout,
  resolveServiceFeeRate,
} from './host-earnings';
import {
  hostCannotCancelTrip,
  previewCancelRefund,
  shouldRefundTravelCredit,
  type CancelRefundPreview,
} from './cancellation-policy';
import { UsersService } from '../users/users.service';
import { maxTravelCreditFromPlatformFee } from '../users/referral-credits';
import { SupportService } from '../support/support.service';

export { getTripBillingDays } from './trip-billing-days';

const MS_PER_HOUR = 60 * 60 * 1000;
const AUTO_EXTEND_CHANGED_MESSAGE =
  "Your trip changed while you were booking, so we couldn't extend it. Please check the details and try again.";
const AUTO_EXTEND_FAILED_MESSAGE =
  "We couldn't extend your trip with these dates. We'll book them as a new trip.";
const NEVER_STARTED = ['confirmed', 'checkin_pending', 'no_show'];

type TripPayoutLife = {
  hostTransferId?: string;
  hostTransferredAt?: number;
  hostTransferAmountCents?: number;
  hostPayoutStatus?: 'paid' | 'pending' | 'support' | 'held' | null;
  hostPayoutPendingSince?: number | null;
  hostNextPayoutRetryAt?: number | null;
  hostPayoutSupportFlaggedAt?: number | null;
  hostPayoutNotifiedAt?: number | null;
  hostPayoutParts?: StoredHostPayoutPart[];
  stripeChargeId?: string;
  hostCheckoutTripEndedAt?: number;
  lateCancel?: { hostCents?: number; stripeChargeId?: string };
  noShow?: { hostCents?: number; stripeChargeId?: string };
  breakdownRefund?: BreakdownRefundRecord;
  breakdownHold?: BreakdownHold;
};

function statusLabel(status: BookingStatus): string | null {
  switch (status) {
    case 'checkin_pending':
      return 'Check-in started.';
    case 'active':
      return 'Trip is now in progress.';
    case 'checkout_pending':
      return 'Check-out started.';
    case 'completed':
      return 'Trip completed. Please leave a review.';
    default:
      return null;
  }
}

/** Present a booking to an API viewer with listingSnapshot redacted as needed. */
/** What a guest or host sees about a daily booking folded into an extension (no internal fields). */
function guestFacingMergedView(lifecycle: Record<string, unknown> | null | undefined) {
  const view = mergedViewOf(lifecycle);
  if (!view) return null;
  const { mergedBy: _mergedBy, ...rest } = view;
  return rest;
}

function presentBooking(booking: BookingEntity, viewerUserId: string) {
  const base = booking.toMobileDto();
  const snap = {
    ...((base.listingSnapshot as Record<string, unknown>) || {}),
  };
  const stored = typeof snap.hostName === 'string' ? snap.hostName.trim() : '';
  const first = booking.host?.firstName?.trim();
  if (first && (!stored || /^host$/i.test(stored))) {
    snap.hostName = [first, booking.host?.lastName?.trim()].filter(Boolean).join(' ');
  }
  base.listingSnapshot = snap;
  const viewerIsHost = booking.hostUserId === viewerUserId;
  const startMs = Number(
    (booking.bookingDates as { start?: number } | null)?.start,
  );
  const access = bookingSnapshotAccess({
    viewerIsHost,
    status: booking.status,
    tripStartMs: Number.isFinite(startMs) ? startMs : null,
  });
  const pricedSpan = pricingBillingDays(booking.bookingDates as Record<string, unknown>);
  const endMs = pricedSpan.endMs;
  const life = (booking.lifecycle ?? {}) as TripPayoutLife;
  warnSavedTripDays(
    booking.id,
    booking.pricing as { tripDays?: number },
    pricedSpan.startMs,
    pricedSpan.endMs,
  );
  const figures = payoutFigures(booking.pricing as Record<string, unknown>);
  const tripDays = bookedTripDays(
    booking.pricing as { tripDays?: number },
    Number.isFinite(startMs) ? startMs : 0,
    Number.isFinite(endMs) ? endMs : 0,
  );
  return redactTripAddressForGuest(
    {
      ...base,
      listingSnapshot: redactListingSnapshotForViewer(
        base.listingSnapshot as Record<string, unknown>,
        access,
      ),
      hostPayoutSchedule: hostPayoutScheduleForBooking({
        status: booking.status,
        startMs: Number.isFinite(startMs) ? startMs : 0,
        endMs: Number.isFinite(endMs) ? endMs : 0,
        actualEndMs: life.hostCheckoutTripEndedAt ?? null,
        tripDays,
        ...figures,
        breakdownHostShareCents: Math.max(0, Math.round(Number(life.breakdownRefund?.hostShareCents) || 0)),
        breakdownHold: life.breakdownHold ?? null,
        parts: Array.isArray(life.hostPayoutParts) ? life.hostPayoutParts : [],
        hostTransferId: life.hostTransferId ?? null,
        hostTransferredAt: life.hostTransferredAt ?? null,
        holdUntilEndMs: booking.status === 'completed' ? payoutHeldUntilEnd(booking, Date.now()) : null,
        nowMs: Date.now(),
      }),
      mergedInto: guestFacingMergedView(booking.lifecycle),
    },
    booking.status,
    viewerIsHost,
  );
}

function parsePercent(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return 0;
  const numeric = Number(value.replace('%', '').trim());
  return Number.isFinite(numeric) ? numeric : 0;
}

export interface QuoteInput {
  listingId: string;
  bookingDates: {
    start?: number;
    end?: number;
    startTime?: string;
    endTime?: string;
    startDate?: string;
    endDate?: string;
  };
  extraUnlimitedKm?: boolean;
  extraPrepaidFuel?: boolean;
  extraPrepaidClean?: boolean;
  deliveryEnabled?: boolean;
  /** Platform fee rate to snapshot. Resolved from the host account when omitted. */
  serviceFeeRate?: number | null;
}

@Injectable()
export class BookingsService {
  private readonly log = new Logger(BookingsService.name);

  constructor(
    @InjectRepository(BookingEntity)
    private readonly bookingsRepo: Repository<BookingEntity>,
    @InjectRepository(BookingChargeAttemptEntity)
    private readonly chargeAttemptsRepo: Repository<BookingChargeAttemptEntity>,
    @InjectRepository(BookingExtensionEntity)
    private readonly extensionsRepo: Repository<BookingExtensionEntity>,
    @InjectRepository(ListingEntity)
    private readonly listingsRepo: Repository<ListingEntity>,
    @InjectRepository(UserEntity)
    private readonly usersRepo: Repository<UserEntity>,
    private readonly dataSource: DataSource,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly payments: PaymentsService,
    private readonly usersService: UsersService,
    private readonly support: SupportService,
  ) {}

  private async afterTripMarkedCompleted(booking: BookingEntity): Promise<void> {
    try {
      await this.usersService.onGuestTripCompleted(booking);
    } catch (err) {
      this.log.warn(
        'Referral trip-complete credit failed',
        err instanceof Error ? err.message : err,
      );
    }
  }

  quote(listing: ListingEntity, input: QuoteInput) {
    const bookingDates = normalizeBookingDates(
      input.bookingDates as Record<string, unknown>,
      listingTimeZone(listing),
    );
    const start = bookingDates?.start;
    const end = bookingDates?.end;
    if (start == null || end == null) {
      throw new BadRequestException('bookingDates.start and end required');
    }
    if (isTripStartInPast(start)) {
      throw new BadRequestException('Trip start must be in the future');
    }
    if (isTripEndOnOrBeforeStart(end, start)) {
      throw new BadRequestException('Trip end must be after start');
    }
    const pricePerDay = Number(listing.pricePerDay) || 40;
    const deliveryFee = Number(listing.deliveryPrice ?? 0) || 0;
    const kmRaw = listing.dailyKm || '200 km/day';
    const kmPerDayNumber =
      Number(String(kmRaw).replace(/[^\d]/g, '')) || 200;

    const tripDays = getTripBillingDays(start, end);
    const dayPrices = nextDates(ymdInZone(start, listingTimeZone(listing)), tripDays)
      .map((day) => listing.dailyPrices?.[day]);
    const baseTripSubtotal = stayBase({
      smart: listing.smartPricing?.enabled === true,
      pricePerDay,
      days: tripDays,
      dayPrices,
    });
    const weeklyDiscountPct = parsePercent(listing.weeklyDiscount);
    const monthlyDiscountPct = parsePercent(listing.monthlyDiscount);
    const appliesMonthlyDiscount = tripDays >= 30 && monthlyDiscountPct > 0;
    const appliesWeeklyDiscount =
      tripDays >= 7 && weeklyDiscountPct > 0 && !appliesMonthlyDiscount;
    const discountMultiplier = appliesMonthlyDiscount
      ? 1 - monthlyDiscountPct / 100
      : appliesWeeklyDiscount
        ? 1 - weeklyDiscountPct / 100
        : 1;
    const discountedTripSubtotal = Math.max(0, baseTripSubtotal * discountMultiplier);
    const tripDiscountSavings = Math.max(0, baseTripSubtotal - discountedTripSubtotal);

    const unlimitedKmFee = input.extraUnlimitedKm ? 150 : 0;
    const prepaidFuelFee = input.extraPrepaidFuel ? 80 : 0;
    const prepaidCleanFee = input.extraPrepaidClean ? 50 : 0;
    const canDeliver = deliveryFee > 0;
    const selectedDeliveryFee =
      input.deliveryEnabled && canDeliver ? deliveryFee : 0;
    const extrasSubtotal =
      unlimitedKmFee + prepaidFuelFee + prepaidCleanFee + selectedDeliveryFee;
    const subtotal = discountedTripSubtotal + extrasSubtotal;
    const tripFee = discountedTripSubtotal * 0.1;
    const grandTotal = subtotal + tripFee;
    const hostEarnings = hostEarningsPricingFields(
      {
        baseTripSubtotal,
        discountedTripSubtotal,
        unlimitedKmFee,
        prepaidFuelFee,
        prepaidCleanFee,
        selectedDeliveryFee,
        subtotal,
      },
      { rate: resolveServiceFeeRate(input.serviceFeeRate) },
    );

    const selectedExtras = [
      input.extraPrepaidClean
        ? { key: 'clean', label: 'Pre paid clean', amount: prepaidCleanFee }
        : null,
      input.extraUnlimitedKm
        ? { key: 'kms', label: 'Unlimited kms', amount: unlimitedKmFee }
        : null,
      input.extraPrepaidFuel
        ? { key: 'fuel', label: 'Pre paid fuel', amount: prepaidFuelFee }
        : null,
      selectedDeliveryFee > 0
        ? {
            key: 'delivery',
            label: 'Delivery',
            amount: selectedDeliveryFee,
          }
        : null,
    ].filter(Boolean);

    return {
      tripDays,
      pricePerDay,
      baseTripSubtotal,
      discountedTripSubtotal,
      tripDiscountSavings,
      appliesWeeklyDiscount,
      appliesMonthlyDiscount,
      weeklyDiscountPct,
      monthlyDiscountPct,
      unlimitedKmFee,
      prepaidFuelFee,
      prepaidCleanFee,
      selectedDeliveryFee,
      subtotal,
      tripFee,
      grandTotal,
      ...hostEarnings,
      travelCreditCap: maxTravelCreditFromPlatformFee({
        subtotal,
        tripFee,
        hostReceiveTotal: hostEarnings.hostReceiveTotal,
      }),
      kmIncludedLabel: input.extraUnlimitedKm
        ? 'Unlimited kms'
        : `${Math.round(kmPerDayNumber * tripDays)} km`,
      // The daily allowance, kept so an extension or a merge can recompute the trip's total.
      kmPerDay: input.extraUnlimitedKm ? null : kmPerDayNumber,
      selectedExtras,
      canDeliver,
    };
  }

  private dollarsToCents(dollars: number): number {
    return Math.round(Number(dollars) * 100);
  }

  private paymentMethodIdFromBooking(b: BookingEntity): string | null {
    const pm = b.selectedPaymentMethod as { id?: string } | null;
    const id = pm?.id;
    if (typeof id === 'string' && id.startsWith('pm_')) return id;
    return null;
  }

  private hostReceiveCents(b: BookingEntity): number {
    return hostNetCentsForPricing(b.pricing as Record<string, unknown>);
  }

  private guestPayCents(b: BookingEntity): number {
    const p = (b.pricing || {}) as Record<string, unknown>;
    return this.dollarsToCents(Number(p.grandTotal ?? 0));
  }

  async createBooking(guestId: string, body: Record<string, unknown>, idempotencyKey?: string) {
    const guest = await this.usersRepo.findOne({ where: { id: guestId } });
    if (!guest) throw new NotFoundException('User not found');
    const gate = savedRequestGate(guest);
    if (gate === 'blocked') assertIdentityVerified(guest);
    const holdForLicence = gate === 'awaiting';

    const snap = body.listingSnapshot as Record<string, unknown> | undefined;
    const listingId =
      (body.listingId as string) ||
      (snap?.id != null ? String(snap.id) : '');
    if (!listingId) {
      throw new BadRequestException('listingId required');
    }
    const listing = await this.listingsRepo.findOne({
      where: { id: listingId },
      relations: ['host'],
    });
    if (!listing?.published || !listing.active) {
      throw new NotFoundException('Listing not available');
    }
    if (listing.hostUserId === guestId) {
      throw new BadRequestException('Cannot book your own listing');
    }
    await this.messaging.assertUsersNotBlocked(listing.hostUserId, guestId);

    const key = idempotencyKey?.trim() || null;
    const clientDates = body.bookingDates as Record<string, unknown>;
    const bookingDates = normalizeBookingDates(clientDates, listingTimeZone(listing));
    if (!bookingDates) {
      throw new BadRequestException('bookingDates.start and end required');
    }
    if (isTripStartInPast(bookingDates.start)) {
      throw new BadRequestException('Trip start must be in the future');
    }
    if (isTripEndOnOrBeforeStart(bookingDates.end, bookingDates.start)) {
      throw new BadRequestException('Trip end must be after start');
    }
    const startMs = bookingDates.start;
    const endMs = bookingDates.end;

    // The client agreed to extend the trip it still has instead of booking again (see previewAutoExtend).
    const autoExtendTripId =
      typeof (body.autoExtend as { tripId?: unknown } | undefined)?.tripId === 'string'
        ? String((body.autoExtend as { tripId: string }).tripId)
        : '';
    if (autoExtendTripId) {
      return this.createViaAutoExtend(guestId, listing, autoExtendTripId, startMs, endMs, body, key);
    }

    // Serialize all create attempts for this listing so overlapping trips
    // cannot charge twice under a race.
    const tripLockKey = `book:listing:${listing.id}`;

    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1::text))', [
        tripLockKey,
      ]);

      if (key) {
        const existingByKey = await manager.findOne(BookingEntity, {
          where: { idempotencyKey: key },
        });
        if (existingByKey) {
          return { kind: 'existing' as const, dto: presentBooking(existingByKey, guestId) };
        }
      }

      const openRows = await manager.find(BookingEntity, {
        where: {
          listingId: listing.id,
          status: In(DATE_BLOCKING_BOOKING_STATUSES),
        },
      });

      // Same guest + exact dates → return existing booking (idempotent retry).
      const exactDuplicate = openRows.find(
        (row) =>
          row.guestUserId === guestId &&
          Number(row.bookingDates?.start) === startMs &&
          Number(row.bookingDates?.end) === endMs,
      );
      if (exactDuplicate) {
        return { kind: 'existing' as const, dto: presentBooking(exactDuplicate, guestId) };
      }

      if (usesNewAvailability(listing)) {
        const trips = openRows.map((row) => ({
          id: row.id,
          startMs: Number((row.bookingDates as { start?: number })?.start),
          endMs: Number((row.bookingDates as { end?: number })?.end),
        })).filter((trip) => Number.isFinite(trip.startMs) && Number.isFinite(trip.endMs));
        const reason = tripRejection(
          listing,
          startMs,
          endMs,
          Date.now(),
          trips,
          blockedYmdsFromAvailability(listing.availability, listingZone(listing)),
        );
        if (reason) throw new ConflictException(reason);
      } else {
        const requestedRange = toDayRangeMs(startMs, endMs);
        if (!requestedRange) {
          throw new BadRequestException('Invalid booking date range');
        }
        if (requestedRange.end < requestedRange.start) {
          throw new BadRequestException('End date must be on or after start date');
        }
        const bookingConflict = openRows.find((row) => {
          const existing = bookingDatesToDayRange(
            row.bookingDates as Record<string, unknown>,
          );
          return existing ? dayRangesOverlap(existing, requestedRange) : false;
        });
        if (bookingConflict) {
          throw new ConflictException(
            'Those dates are no longer available for this vehicle',
          );
        }
        const hostBlocks = manualAvailabilityToDayRanges(listing.availability);
        if (hostBlocks.some((block) => dayRangesOverlap(block, requestedRange))) {
          throw new ConflictException(
            'Those dates are blocked by the host for this vehicle',
          );
        }
        const lengthError = tripLengthRejection(listing, getTripBillingDays(startMs, endMs));
        if (lengthError) throw new ConflictException(lengthError);
      }

      const { instantBooking, status } = resolveCreateBooking({
        listingInstantBooking: listing.instantBooking,
        bodyInstantBooking: body.instantBooking,
        holdForLicence,
      });

      const pricingIn = (body.pricing as Record<string, unknown>) || {};
      const extrasRaw = body.extras as { key?: string }[] | Record<string, unknown> | undefined;
      const extras = Array.isArray(extrasRaw) ? extrasRaw : [];
      const hostAccount = await manager.findOne(UserEntity, {
        where: { id: listing.hostUserId },
        select: ['id', 'hostServiceFeeRate'],
      });
      const serviceFeeRate = resolveServiceFeeRate(hostAccount?.hostServiceFeeRate);
      const serverQuote = this.quote(listing, {
        listingId: listing.id,
        bookingDates,
        extraUnlimitedKm:
          extras.some((e) => e?.key === 'kms') || Number(pricingIn.unlimitedKmFee) > 0,
        extraPrepaidFuel:
          extras.some((e) => e?.key === 'fuel') || Number(pricingIn.prepaidFuelFee) > 0,
        extraPrepaidClean:
          extras.some((e) => e?.key === 'clean') || Number(pricingIn.prepaidCleanFee) > 0,
        deliveryEnabled: Boolean(body.deliveryEnabled),
        serviceFeeRate,
      });
      let pricing: Record<string, unknown> = {
        ...pricingIn,
        ...serverQuote,
        hostReceiveTotal: serverQuote.hostReceiveTotal,
        serviceFee: serverQuote.serviceFee,
        serviceFeeRate: serverQuote.serviceFeeRate,
        serviceFeeBase: serverQuote.serviceFeeBase,
        grandTotal: serverQuote.grandTotal,
        tripFee: serverQuote.tripFee,
        subtotal: serverQuote.subtotal,
      };
      const guestForCredit = await manager.findOne(UserEntity, {
        where: { id: guestId },
      });
      if (!guestForCredit) throw new NotFoundException('User not found');
      pricing = this.usersService.applyTravelCreditToPricing(
        guestForCredit,
        pricing,
        body,
      );
      const grandTotal = Number(pricing.grandTotal ?? 0);
      const fullAmountCents = this.dollarsToCents(grandTotal);
      const selectedFromClient =
        (body.selectedPaymentMethod as Record<string, unknown>) ?? null;
      const paymentMethodId =
        typeof selectedFromClient?.id === 'string'
          ? String(selectedFromClient.id)
          : '';
      // Server snapshot so walletType (Apple Pay / Google Pay) is always stored.
      let selectedPaymentMethod: Record<string, unknown> | null = selectedFromClient;
      if (paymentMethodId.startsWith('pm_') && this.payments.isConfigured()) {
        try {
          selectedPaymentMethod = await this.payments.paymentMethodSnapshot(
            guestId,
            paymentMethodId,
          );
        } catch {
          selectedPaymentMethod = selectedFromClient;
        }
      }

      const rentalDescription = formatRentalStripeDescription({
        host: listing.host,
        listing,
        bookingDates,
        tz: bookingDates.timeZone,
      });

      let stripePaymentIntentId: string | null = null;
      let lifecycle: Record<string, unknown> = {};
      const providedPiId =
        typeof body.stripePaymentIntentId === 'string'
          ? body.stripePaymentIntentId.trim()
          : '';

      let authorizedPreauth: Awaited<
        ReturnType<PaymentsService['verifyAuthorizedPreauth']>
      > | null = null;
      if (!holdForLicence && providedPiId && this.payments.isConfigured()) {
        // After a bank verification the retry carries the hold the guest just authorised.
        const known = await this.payments.retrievePaymentIntent(providedPiId);
        if (known.metadata?.purpose === 'booking_preauth') {
          authorizedPreauth = await this.payments.verifyAuthorizedPreauth(
            providedPiId,
            guestId,
            fullAmountCents,
          );
        }
      }

      if (holdForLicence) {
        lifecycle = { awaitingVerificationSince: Date.now() };
      } else if (authorizedPreauth) {
        stripePaymentIntentId = authorizedPreauth.paymentIntentId;
        lifecycle = {
          stripeChargeId: authorizedPreauth.chargeId,
          paymentFunding: authorizedPreauth.funding,
          preauthAmountCents: authorizedPreauth.amountCents,
        };
        if (instantBooking) {
          const captured = await this.payments.captureOrChargeBooking({
            paymentIntentId: authorizedPreauth.paymentIntentId,
            fullAmountCents,
            description: rentalDescription,
            paymentMethodId,
          });
          stripePaymentIntentId = captured.paymentIntentId;
          lifecycle = {
            ...lifecycle,
            stripeChargeId: captured.chargeId,
            paymentCapturedAt: Date.now(),
          };
        }
      } else if (providedPiId) {
        const existingByPi = await manager.findOne(BookingEntity, {
          where: { stripePaymentIntentId: providedPiId },
        });
        if (existingByPi) {
          return { kind: 'existing' as const, dto: presentBooking(existingByPi, guestId) };
        }
        // Apple Pay / client-confirmed PI (full amount already captured).
        stripePaymentIntentId = await this.assertSucceededPaymentIntent(
          providedPiId,
          guestId,
          grandTotal,
        );
        await this.payments.updatePaymentIntentDescription(
          stripePaymentIntentId,
          rentalDescription,
        );
        const pi = await this.payments.retrievePaymentIntent(stripePaymentIntentId);
        const chargeId =
          typeof pi.latest_charge === 'string'
            ? pi.latest_charge
            : pi.latest_charge?.id ?? null;
        lifecycle = {
          stripeChargeId: chargeId,
          paymentCapturedAt: Date.now(),
          paymentFunding: 'client_pi',
        };
      } else if (fullAmountCents < 1 && Number(pricing.travelCreditApplied) > 0) {
        stripePaymentIntentId = null;
        lifecycle = {
          ...lifecycle,
          paymentFunding: 'travel_credit',
          travelCreditOnlyAt: Date.now(),
        };
      } else if (this.payments.isConfigured()) {
        if (!paymentMethodId.startsWith('pm_')) {
          throw new BadRequestException('A valid card payment method is required');
        }
        const preauth = await this.payments.createBookingPreauth({
          guestUserId: guestId,
          paymentMethodId,
          fullAmountCents,
          description: rentalDescription,
          metadata: { listingId: listing.id },
          supportsAuthentication: body.supportsAuthentication === true,
        });
        stripePaymentIntentId = preauth.paymentIntentId;
        lifecycle = {
          stripeChargeId: preauth.chargeId,
          paymentFunding: preauth.funding,
          preauthAmountCents: preauth.amountCents,
        };

        if (instantBooking && !holdForLicence) {
          const captured = await this.payments.captureOrChargeBooking({
            paymentIntentId: preauth.paymentIntentId,
            fullAmountCents,
            description: rentalDescription,
            paymentMethodId,
          });
          stripePaymentIntentId = captured.paymentIntentId;
          lifecycle = {
            ...lifecycle,
            stripeChargeId: captured.chargeId,
            paymentCapturedAt: Date.now(),
          };
        }
      } else {
        throw new BadRequestException('Payments are not configured on this server');
      }

      const bookedAt = Date.now();
      lifecycle = {
        ...lifecycle,
        ...termsOnCreate(bookedAt, instantBooking && !holdForLicence, {
          acceptedAt: listing.instantBookTermsAcceptedAt,
          version: listing.instantBookTermsVersion,
        }),
      };
      let replyDeadline: Date | null = null;
      if (status === 'pending_host') {
        const clock = this.replyClock(bookedAt, bookingDates, body as Record<string, unknown>);
        lifecycle = { ...lifecycle, ...clock };
        replyDeadline = new Date(clock.hostReplyDeadline);
      }

      const row = manager.create(BookingEntity, {
        guestUserId: guestId,
        hostUserId: listing.hostUserId,
        listingId: listing.id,
        status,
        idempotencyKey: key,
        stripePaymentIntentId,
        instantBooking,
        listingSnapshot: {
          // Always server-built so clients cannot inject PII they no longer receive publicly.
          ...listing.toDetailDto(listing.host),
          // Preserve any non-sensitive client display fields the app already sent.
          ...(body.listingSnapshot && typeof body.listingSnapshot === 'object'
            ? {
                photos: (body.listingSnapshot as Record<string, unknown>).photos,
              }
            : {}),
        },
        bookingDates: { ...bookingDates },
        // Exact listing pickup. The public listing only has the city label, so the
        // client's address must not overwrite the street stored on the booking.
        pickupAddress: listing.pickupAddress,
        dropoffAddress: body.deliveryEnabled
          ? ((body.dropoffAddress as string) || null)
          : null,
        deliveryEnabled: Boolean(body.deliveryEnabled),
        extras: (body.extras as unknown[]) ?? [],
        introMessage: (body.introMessage as string) ?? '',
        pricing,
        selectedPaymentMethod,
        lifecycle,
        replyDeadline,
      });

      await manager.save(row);
      await this.usersService.deductTravelCreditForBooking(
        manager,
        guestId,
        row.id,
        pricing,
      );

      // Notify + seed chat AFTER this transaction commits. Firing inside the
      // transaction races: notification/messaging repos use other connections and
      // often cannot see the uncommitted booking (silent no-op → no emails/SMS).
      return { kind: 'created' as const, row, status };
    }).then(async (result) => {
      if (result.kind === 'existing') return result.dto;
      if (result.status === 'awaiting_verification') {
        return presentBooking(result.row, guestId);
      }
      try {
        await this.messaging.findOrCreateForBooking(guestId, result.row.id);
      } catch {
        // Never fail the booking on messaging setup issues.
      }
      if (result.status === 'confirmed') {
        this.notifications.bookingApproved(result.row.id);
        void this.messaging.trySendAutoMessage(result.row.id, 'booked');
      } else {
        this.notifications.bookingCreated(result.row.id);
      }
      return presentBooking(result.row, guestId);
    });
  }

  /** Trips of this guest on this ride that the new dates could extend, with the verdict for each. */
  private async autoExtendTarget(
    guestId: string,
    listing: ListingEntity,
    startMs: number,
    endMs: number,
    onlyTripId?: string,
  ): Promise<{ trip: BookingEntity; verdict: Extract<AutoExtendVerdict, { applies: true }> } | { trip: BookingEntity | null; verdict: Extract<AutoExtendVerdict, { applies: false }> }> {
    const rows = await this.bookingsRepo.find({
      where: {
        guestUserId: guestId,
        listingId: listing.id,
        status: In([...AUTO_EXTEND_STATUSES]),
        ...(onlyTripId ? { id: onlyTripId } : {}),
      },
    });
    if (!rows.length) {
      return { trip: null, verdict: { applies: false, silent: true, reason: 'no_trip', message: null } };
    }
    const pendingByTrip = new Set(
      (await this.extensionsRepo.find({ where: { bookingId: In(rows.map((r) => r.id)), status: 'pending' } })).map(
        (e) => e.bookingId,
      ),
    );
    let best: { trip: BookingEntity; verdict: AutoExtendVerdict } | null = null;
    for (const trip of rows.sort((a, b) => this.bookingEndMs(b) - this.bookingEndMs(a))) {
      const verdict = decideAutoExtend({
        trip: {
          id: trip.id,
          status: trip.status,
          guestUserId: trip.guestUserId,
          listingId: trip.listingId,
          bookingDates: (trip.bookingDates ?? null) as Record<string, unknown> | null,
          lifecycle: (trip.lifecycle ?? null) as Record<string, unknown> | null,
          pendingExtension: pendingByTrip.has(trip.id),
        },
        guestId,
        listingId: listing.id,
        newStartMs: startMs,
        newEndMs: endMs,
        instantBooking: listing.instantBooking === true,
      });
      if (verdict.applies) return { trip, verdict };
      // Keep the most informative "no": one that has a message for the guest.
      if (!best || (best.verdict.applies === false && best.verdict.silent && !verdict.silent)) best = { trip, verdict };
    }
    return best
      ? { trip: best.trip, verdict: best.verdict as Extract<AutoExtendVerdict, { applies: false }> }
      : { trip: null, verdict: { applies: false, silent: true, reason: 'no_trip', message: null } };
  }

  /**
   * Checkout preview: would these dates extend a trip the guest still has? Nothing is charged or saved.
   * `applies: false` with a `message` means we tried and could not, and the dates will be booked as a new trip.
   */
  async previewAutoExtend(guestId: string, body: Record<string, unknown>) {
    const listingId = typeof body.listingId === 'string' ? body.listingId : '';
    if (!listingId) throw new BadRequestException('listingId required');
    const listing = await this.listingsRepo.findOne({ where: { id: listingId } });
    if (!listing?.published || !listing.active) throw new NotFoundException('Listing not available');
    const dates = normalizeBookingDates(body.bookingDates as Record<string, unknown>, listingTimeZone(listing));
    if (!dates) throw new BadRequestException('bookingDates.start and end required');

    const target = await this.autoExtendTarget(guestId, listing, dates.start, dates.end);
    if (!target.verdict.applies || !target.trip) {
      const message = target.verdict.applies ? null : target.verdict.message;
      return { applies: false as const, message };
    }
    const { trip, verdict } = target;
    let quote: Record<string, any>;
    try {
      quote = (await this.priceExtension(trip, dates.end)) as Record<string, any>;
    } catch {
      return { applies: false as const, message: AUTO_EXTEND_FAILED_MESSAGE };
    }
    if (quote.available === false) {
      return { applies: false as const, message: autoExtendBlockedMessage(quote.limitLabel) };
    }
    const days = Number(quote.tripDays) || 1;
    const total = Number(quote.grandTotal) || 0;
    const needsHost = !(listing.instantBooking === true);
    const tripNumber = bookingTripNumber(trip.id);
    const tz = listingTimeZone(listing);
    return {
      applies: true as const,
      tripId: trip.id,
      tripNumber,
      mode: verdict.mode,
      previousEndMs: verdict.previousEndMs,
      newEndMs: dates.end,
      days,
      total,
      needsHost,
      instant: !needsHost,
      lateExtensionApplies: quote.lateExtensionApplies === true,
      message: autoExtendCopy({
        mode: verdict.mode,
        tripNumber,
        newEndLabel: autoExtendEndLabel(dates.end, tz),
        days,
        totalDollars: total,
        needsHost,
        lateFeeDollars: Number(quote.lateExtensionTotal) || 0,
      }),
    };
  }

  /**
   * Book-through-extension: the guest agreed (autoExtend.tripId). Extends that trip to the new end through the
   * normal extension flow (one hold, captured on approval). Instant-book rides approve right away; otherwise the host answers.
   */
  private async createViaAutoExtend(
    guestId: string,
    listing: ListingEntity,
    tripId: string,
    startMs: number,
    endMs: number,
    body: Record<string, unknown>,
    key: string | null,
  ) {
    const changed = (message = AUTO_EXTEND_CHANGED_MESSAGE) =>
      new ConflictException({ code: 'AUTO_EXTEND_CHANGED', message });

    // A retry of the same request returns the same extension.
    if (key) {
      const earlier = await this.extensionsRepo.find({
        where: { bookingId: tripId },
        order: { createdAt: 'DESC' },
        take: 20,
      });
      const same = earlier.find((e) => e.pricing?.requestKey === key);
      if (same) {
        const trip = await this.bookingsRepo.findOne({ where: { id: tripId } });
        if (trip && trip.guestUserId === guestId) return this.autoExtendResult(trip, same, guestId);
      }
    }

    const target = await this.autoExtendTarget(guestId, listing, startMs, endMs, tripId);
    if (!target.verdict.applies || !target.trip) throw changed(target.verdict.applies ? undefined : target.verdict.message ?? undefined);
    const { trip, verdict } = target;
    const instant = listing.instantBooking === true;

    const pm = body.selectedPaymentMethod as { id?: string } | null | undefined;
    // A 3D Secure retry brings back the extension hold it just authenticated; the extension flow verifies it.
    const providedPi = typeof body.stripePaymentIntentId === 'string' ? body.stripePaymentIntentId.trim() : '';

    let result: { ext: BookingExtensionEntity; booking: BookingEntity };
    try {
      const { ext, booking } = await this.requestExtensionCore(
        guestId,
        trip.id,
        {
          newEndMs: endMs,
          stripePaymentIntentId: providedPi || undefined,
          supportsAuthentication: body.supportsAuthentication === true,
          guestMessage: typeof body.introMessage === 'string' ? body.introMessage : undefined,
        },
        key ?? undefined,
        {
          auto: true,
          paymentMethodId: pm?.id ?? null,
          // Instant book approves in the same breath, so the trip never sits in extension_pending.
          keepStatus: verdict.mode === 'upcoming' || instant,
          quiet: instant,
        },
      );
      result = { ext, booking };
    } catch (err) {
      // Bad dates / no room are for the guest to read; payment errors keep their own handling (card declined, 3DS).
      if (err instanceof BadRequestException && !(err instanceof PaymentAuthenticationRequiredException)) {
        const text = err.message && err.message !== 'Bad Request' ? err.message : '';
        if (/card|payment/i.test(text)) throw err;
        throw changed(text ? `We couldn't extend your trip: ${text}. We'll book these dates as a new trip.` : AUTO_EXTEND_FAILED_MESSAGE);
      }
      throw err;
    }

    if (instant) {
      try {
        await this.approveExtensionCore(result.booking, result.ext, {
          markExtended: verdict.mode === 'live',
          instant: true,
          systemMessage: 'Booked while still on their trip, so we added it as an extension.',
        });
      } catch (err) {
        // Release the hold and leave the trip exactly as it was.
        result.ext.status = 'declined';
        if (result.ext.stripePaymentIntentId && this.payments.isConfigured()) {
          try {
            await this.payments.refundBookingPayment(result.ext.stripePaymentIntentId, 'Trip extension not completed');
          } catch {
            // The hold expires on its own if this fails.
          }
        }
        await this.extensionsRepo.save(result.ext);
        throw err;
      }
    }
    return this.autoExtendResult(result.booking, result.ext, guestId);
  }

  private async autoExtendResult(trip: BookingEntity, ext: BookingExtensionEntity, guestId: string) {
    const fresh = (await this.bookingsRepo.findOne({ where: { id: trip.id } })) ?? trip;
    const pricing = (ext.pricing ?? {}) as Record<string, unknown>;
    return {
      ...presentBooking(fresh, guestId),
      autoExtended: {
        tripId: fresh.id,
        tripNumber: bookingTripNumber(fresh.id),
        extensionId: ext.id,
        outcome: ext.status === 'approved' ? ('approved' as const) : ('requested' as const),
        previousEndMs: Number(ext.previousEndMs),
        newEndMs: Number(ext.newEndMs),
        days: Number(pricing.tripDays) || 1,
        amount: Number(pricing.grandTotal) || 0,
      },
    };
  }

  async listForUser(userId: string, role: 'guest' | 'host', status?: string) {
    const qb = this.bookingsRepo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.guest', 'guest')
      .leftJoinAndSelect('b.host', 'host')
      .leftJoinAndSelect('b.listing', 'listing');

    if (role === 'guest') {
      qb.where('b.guest_user_id = :userId', { userId });
    } else {
      qb.where('b.host_user_id = :userId', { userId });
      qb.andWhere('b.status != :hiddenFromHost', { hiddenFromHost: 'awaiting_verification' });
    }

    if (status?.trim()) {
      qb.andWhere('b.status = :status', { status: status.trim() });
    }

    qb.orderBy('b.created_at', 'DESC');
    const rows = await qb.getMany();
    const pendingIds = rows.filter((row) => row.status === 'extension_pending').map((row) => row.id);
    const extensions = pendingIds.length
      ? await this.extensionsRepo.find({ where: { bookingId: In(pendingIds), status: 'pending' } })
      : [];
    const extensionByBooking = new Map(extensions.map((ext) => [ext.bookingId, ext]));
    return rows.map((row) => {
      const dto = presentBooking(row, userId);
      const ext = extensionByBooking.get(row.id);
      if (!ext) return dto;
      return {
        ...dto,
        extension: {
          status: ext.status,
          previousEndMs: Number(ext.previousEndMs),
          newEndMs: Number(ext.newEndMs),
          pricing: ext.pricing ?? {},
          autoExtended: ext.pricing?.autoExtended === true,
        },
      };
    });
  }

  async getOne(userId: string, id: string) {
    const b = await this.bookingsRepo.findOne({
      where: { id },
      relations: ['guest', 'host', 'listing'],
    });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const presented = presentBooking(b, userId);
    const allExts = await this.extensionsRepo.find({
      where: { bookingId: b.id },
      order: { createdAt: 'DESC' },
    });
    const ext = allExts[0] ?? null;
    // The host's earnings card lists the trip and each extension on its own.
    let earningParts: HostEarningPart[] | null = null;
    if (ext && b.hostUserId === userId) {
      const approved = await this.extensionsRepo.find({ where: { bookingId: b.id, status: 'approved' } });
      earningParts = hostEarningParts(b.pricing as Record<string, unknown> | null, approved);
    }
    let dto: Record<string, unknown> = earningParts ? { ...presented, earningParts } : { ...presented };
    if (b.hostUserId === userId) {
      const history = await this.bookingsRepo.find({
        where: { hostUserId: userId, guestUserId: b.guestUserId },
        select: ['id', 'status', 'lifecycle'],
      });
      dto = { ...dto, guestStats: hostGuestStats(b.id, history) };
    }
    if (!ext) return dto;
    let conflict = false;
    if (ext.status === 'pending') {
      const others = await this.bookingsRepo.find({
        where: { listingId: b.listingId, status: In(DATE_BLOCKING_BOOKING_STATUSES) },
      });
      const from = Number(ext.previousEndMs) || Number((b.bookingDates as { end?: number })?.end);
      const to = Number(ext.newEndMs);
      conflict = others.some((row) => {
        if (row.id === b.id) return false;
        const start = Number((row.bookingDates as { start?: number })?.start);
        const end = Number((row.bookingDates as { end?: number })?.end);
        return start && end && from < end && to > start;
      });
    }
    // A merge writes two rows (gap days, then the folded trip's days); to the guest they are one outcome.
    const outcome = extensionOutcome(ext, allExts);
    return {
      ...dto,
      extension: {
        status: ext.status,
        previousEndMs: outcome.previousEndMs || Number(ext.previousEndMs),
        newEndMs: outcome.newEndMs || Number(ext.newEndMs),
        days: outcome.days,
        merged: outcome.mergedTripNumber ? { tripNumber: outcome.mergedTripNumber } : null,
        guestMessage: ext.guestMessage ?? '',
        pricing: ext.pricing ?? {},
        autoExtended: ext.pricing?.autoExtended === true,
        conflict,
      },
    };
  }

  async cancelPreview(userId: string, id: string) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    if (['completed', 'cancelled', 'declined'].includes(b.status)) {
      throw new BadRequestException('Cannot cancel');
    }
    const cancelledBy = b.guestUserId === userId ? 'guest' : 'host';
    const preview = await this.buildCancelPreview(b, cancelledBy);
    return {
      ...preview,
      refundDollars: preview.refundCents / 100,
      keptGuestDollars: preview.keptGuestCents / 100,
      hostDollars: preview.hostCents / 100,
    };
  }

  private async buildCancelPreview(
    b: BookingEntity,
    cancelledBy: 'guest' | 'host',
  ): Promise<CancelRefundPreview> {
    let chargedCents = this.guestPayCents(b);
    if (b.stripePaymentIntentId && this.payments.isConfigured()) {
      try {
        const pi = await this.payments.retrievePaymentIntent(b.stripePaymentIntentId);
        const authorized = Number(pi.amount) || 0;
        const received = Number(pi.amount_received) || 0;
        chargedCents = Math.max(authorized, received, chargedCents);
      } catch {
        /* pricing fallback */
      }
    }
    const dates = (b.bookingDates || {}) as { start?: number };
    return previewCancelRefund({
      status: b.status,
      cancelledBy,
      nowMs: Date.now(),
      startMs: Number(dates.start) || 0,
      createdAtMs: b.createdAt ? new Date(b.createdAt).getTime() : Date.now(),
      pricing: (b.pricing || {}) as Record<string, unknown>,
      daySpan: this.tripDaySpan(b),
      chargedCents,
    });
  }

  /**
   * Apply free / late / during-trip / host-full money moves for a cancel.
   * Late: partial refund or partial capture; host gets hostCents. Never keep more than charged.
   */
  private async settleCancelPayment(
    b: BookingEntity,
    preview: CancelRefundPreview,
    cancelledBy: 'guest' | 'host',
  ): Promise<{
    stripeRefundId: string | null;
    chargeId: string | null;
    chargeFailed?: boolean;
    chargeError?: string;
  }> {
    const life = (b.lifecycle ?? {}) as TripPayoutLife;
    const lateNeedsCharge = preview.kind === 'late' && preview.keptGuestCents >= 50;
    if (!b.stripePaymentIntentId || !this.payments.isConfigured()) {
      if (lateNeedsCharge) {
        return {
          stripeRefundId: null,
          chargeId: null,
          chargeFailed: true,
          chargeError: b.stripePaymentIntentId ? 'payments_not_configured' : 'no_payment_intent',
        };
      }
      return { stripeRefundId: null, chargeId: life.stripeChargeId || null };
    }
    const description = formatTripOutcomeStripeDescription({
      outcome: 'Cancelled',
      by: cancelledBy,
      booking: b,
      host: b.host,
    });

    // Host already paid (check-in transfer) — don't claw the guest card here.
    if (preview.kind === 'during_trip' || life.hostTransferId) {
      return { stripeRefundId: null, chargeId: life.stripeChargeId || null };
    }

    if (preview.kind === 'free' || preview.kind === 'host_full') {
      const refund = await this.payments.refundBookingPayment(
        b.stripePaymentIntentId,
        description,
      );
      return { stripeRefundId: refund.refundId, chargeId: life.stripeChargeId || null };
    }

    // Late guest cancel: keep guestCents, refund the rest (or partial-capture the keep).
    const keepCents = preview.keptGuestCents;
    try {
      const pi = await this.payments.retrievePaymentIntent(b.stripePaymentIntentId);
      let chargeId = life.stripeChargeId || null;
      let stripeRefundId: string | null = null;

      if (pi.status === 'requires_capture') {
        if (keepCents < 50) {
          await this.payments.refundBookingPayment(b.stripePaymentIntentId, description);
        } else {
          const captured = await this.payments.capturePayment(
            b.stripePaymentIntentId,
            keepCents,
            description,
          );
          chargeId = captured.chargeId || chargeId;
        }
      } else if (pi.status === 'succeeded') {
        const received = pi.amount_received || 0;
        const toRefund = Math.max(0, received - keepCents);
        if (toRefund > 0) {
          const refund = await this.payments.refundBookingPayment(
            b.stripePaymentIntentId,
            description,
            toRefund,
          );
          stripeRefundId = refund.refundId;
        }
        chargeId =
          (typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id) ||
          chargeId;
      } else if (lateNeedsCharge) {
        return {
          stripeRefundId: null,
          chargeId: null,
          chargeFailed: true,
          chargeError: `payment_intent_${pi.status}`,
        };
      }

      if (lateNeedsCharge && !chargeId) {
        return {
          stripeRefundId,
          chargeId: null,
          chargeFailed: true,
          chargeError: 'capture_missing_charge',
        };
      }
      return { stripeRefundId, chargeId };
    } catch (err) {
      if (!lateNeedsCharge) throw err;
      const declined = (err as { cardDeclined?: boolean })?.cardDeclined === true;
      return {
        stripeRefundId: null,
        chargeId: null,
        chargeFailed: true,
        chargeError: declined ? 'card_declined' : (err instanceof Error ? err.message : 'charge_failed'),
      };
    }
  }

  async cancel(userId: string, id: string, cancelReason?: string) {
    const b = await this.bookingsRepo.findOne({
      where: { id },
      relations: ['host'],
    });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    if (['completed', 'cancelled', 'declined'].includes(b.status)) {
      throw new BadRequestException('Cannot cancel');
    }
    const previousStatus = b.status;
    const cancelledBy = b.guestUserId === userId ? 'guest' : 'host';
    const existingLife = (b.lifecycle ?? {}) as { hostTransferId?: string };
    if (
      cancelledBy === 'host' &&
      hostCannotCancelTrip(b.status, existingLife.hostTransferId)
    ) {
      throw new BadRequestException(
        'This trip has already started. Message us if you need to end it early.',
      );
    }
    const preview = await this.buildCancelPreview(b, cancelledBy);
    const settled = await this.settleCancelPayment(b, preview, cancelledBy);
    const now = Date.now();
    const reason = typeof cancelReason === 'string' ? cancelReason.trim() : '';
    const life: Record<string, unknown> = {
      ...(b.lifecycle ?? {}),
      cancelledBy,
      cancelledAt: now,
      ...(reason ? { cancelReason: reason } : {}),
      ...(settled.stripeRefundId ? { stripeRefundId: settled.stripeRefundId } : {}),
      ...(settled.chargeId ? { stripeChargeId: settled.chargeId } : {}),
    };
    if (preview.kind === 'late') {
      const chargeFailed = Boolean(settled.chargeFailed) || (preview.keptGuestCents >= 50 && !settled.chargeId);
      life.lateCancel = {
        guestCents: preview.keptGuestCents,
        hostCents: preview.hostCents,
        feeCents: preview.feeCents,
        deliveryCents: preview.deliveryCents,
        keptBaseCents: preview.keptBaseCents,
        days: preview.days,
        refundCents: chargeFailed ? 0 : preview.refundCents,
        chargedAt: now,
        stripeChargeId: settled.chargeId,
        paymentIntentId: b.stripePaymentIntentId,
        status: chargeFailed ? 'declined' : 'charged',
        declineAttempts: chargeFailed ? 1 : 0,
        nextRetryAt: chargeFailed ? now + 24 * 60 * 60 * 1000 : null,
        chargeError: chargeFailed ? (settled.chargeError || 'charge_failed') : null,
      };
      if (!chargeFailed && (preview.refundCents > 0 || preview.keptGuestCents === 0)) {
        life.paymentRefundedAt = now;
      }
      if (chargeFailed) {
        this.notifications.afterTripCharges(b.id, preview.keptGuestCents, true);
        await this.messaging.postBookingSystemMessage(
          b.id,
          'Late-cancellation keep could not be charged. The guest needs to update their card; we will retry.',
          { event: 'late_cancel_charge_declined', amountCents: preview.keptGuestCents },
        );
      }
    } else if (preview.kind !== 'during_trip') {
      life.paymentRefundedAt = now;
    } else {
      life.noRefundReason = 'during_trip';
    }
    b.status = 'cancelled';
    b.lifecycle = life;
    await this.bookingsRepo.save(b);
    if (shouldRefundTravelCredit(preview.kind)) {
      await this.usersService.refundTravelCreditForCancelledBooking(b, {
        outcome: preview.kind,
      });
    }

    if (preview.kind === 'late' && preview.hostCents > 0 && settled.chargeId) {
      try {
        await this.transferHostPayoutIfNeeded(b);
      } catch (err) {
        this.log.warn(
          `Late-cancel host transfer pending: ${err instanceof Error ? err.message : 'failed'}`,
        );
      }
    }

    await this.messaging.postBookingSystemMessage(
      b.id,
      cancelledBy === 'guest'
        ? 'Trip was cancelled by the guest.'
        : 'Trip was cancelled by the host.',
      { event: 'cancelled', by: cancelledBy, kind: preview.kind },
    );
    const lateChargeFailed =
      preview.kind === 'late' &&
      (Boolean(settled.chargeFailed) || (preview.keptGuestCents >= 50 && !settled.chargeId));
    const cancelMoney = cancelEmailMoney(preview, {
      refundCents: lateChargeFailed ? 0 : preview.refundCents,
      hostCents: lateChargeFailed ? 0 : preview.hostCents,
      chargeFailed: lateChargeFailed,
    });
    if (cancelledBy === 'host') this.notifications.bookingCancelledByHost(b.id, cancelMoney);
    if (cancelledBy === 'guest') {
      this.notifications.guestTripCancelled(b.id, preview.refundCents, cancelMoney);
    }
    if (isConfirmedTripStatus(previousStatus)) {
      try {
        await this.notifications.notifyHostConfirmedTripCancelled(b.id, {
          previousStatus,
          cancelledBy,
          stripeRefundId: settled.stripeRefundId,
          cancelMoney,
        });
      } catch (err) {
        this.log.error(
          'Host cancel notify failed',
          err instanceof Error ? err.message : err,
        );
      }
    } else if (cancelledBy === 'guest') {
      this.notifications.guestCancelledUnconfirmedHost(b.id, cancelMoney);
    }
    return presentBooking(b, userId);
  }

  async acceptHost(userId: string, id: string) {
    const b = await this.bookingsRepo.findOne({
      where: { id },
      relations: ['listing', 'host'],
    });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.hostUserId !== userId) throw new ForbiddenException();
    if (b.status !== 'pending_host') {
      throw new BadRequestException('Invalid status');
    }

    if (b.stripePaymentIntentId && this.payments.isConfigured()) {
      const captured = await this.payments.captureOrChargeBooking({
        paymentIntentId: b.stripePaymentIntentId,
        fullAmountCents: this.guestPayCents(b),
        description: formatRentalStripeDescriptionFromBooking(b, b.host),
        paymentMethodId: this.paymentMethodIdFromBooking(b),
      });
      b.stripePaymentIntentId = captured.paymentIntentId;
      b.lifecycle = {
        ...(b.lifecycle ?? {}),
        stripeChargeId: captured.chargeId,
        paymentCapturedAt: Date.now(),
        paymentFunding: captured.funding,
      };
    }

    b.status = 'confirmed';
    b.lifecycle = { ...(b.lifecycle ?? {}), acceptedAt: Date.now(), ...termsOnAccept(Date.now()) };
    await this.bookingsRepo.save(b);
    await this.messaging.postBookingSystemMessage(
      b.id,
      'Trip approved by the host. Coordinate pickup details below.',
      { event: 'accepted' },
    );
    this.notifications.bookingApproved(b.id);
    void this.messaging.trySendAutoMessage(b.id, 'booked');
    return presentBooking(b, userId);
  }

  private replyClock(
    nowMs: number,
    dates: { start?: unknown } | null | undefined,
    body?: Record<string, unknown>,
  ) {
    const pickup = Number(dates?.start);
    const exposed = devShortcutsEnabled();
    const minutes = Number(body?.devReplyMinutes);
    const windowMs = exposed && Number.isFinite(minutes) && minutes > 0 && minutes <= 180
      ? minutes * 60 * 1000
      : undefined;
    return hostReplyClock(nowMs, Number.isFinite(pickup) ? pickup : null, windowMs);
  }

  /** Pending requests past replyDeadline are cancelled and the authorisation is released. */
  async expireDueReplies(now = new Date(), onlyId?: string): Promise<number> {
    const due = await this.bookingsRepo.find({
      where: onlyId
        ? { id: onlyId, status: 'pending_host' }
        : { status: 'pending_host', replyDeadline: LessThan(now) },
      relations: ['host'],
    });
    let count = 0;
    for (const booking of due) {
      try {
        if (booking.stripePaymentIntentId) {
          await this.payments.refundBookingPayment(
            booking.stripePaymentIntentId,
            formatTripOutcomeStripeDescription({
              outcome: 'Cancelled',
              by: 'timeout',
              booking,
              host: booking.host,
            }),
          );
        }
        booking.status = 'cancelled';
        booking.lifecycle = {
          ...(booking.lifecycle ?? {}),
          cancelledAt: Date.now(),
          cancelReason: 'reply_timeout',
          paymentRefundedAt: Date.now(),
        };
        await this.bookingsRepo.save(booking);
        await this.usersService.refundTravelCreditForCancelledBooking(booking);
        await this.messaging.postBookingSystemMessage(
          booking.id,
          'This request expired before the host replied.',
          { event: 'reply_timeout' },
        );
        this.notifications.bookingRequestExpired(booking.id);
        count += 1;
      } catch (err) {
        this.log.warn(
          `Reply expiry failed id=${booking.id}`,
          err instanceof Error ? err.message : err,
        );
      }
    }
    return count;
  }

  async devFinish(userId: string, id: string) {
    if (!devShortcutsEnabled()) {
      throw new NotFoundException();
    }
    const booking = await this.bookingsRepo.findOne({ where: { id }, relations: ['guest'] });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.hostUserId !== userId && booking.guestUserId !== userId) throw new ForbiddenException();
    booking.status = 'completed';
    booking.lifecycle = { ...(booking.lifecycle ?? {}), completedAt: Date.now(), devFinished: true };
    await this.bookingsRepo.save(booking);
    await this.settleHostTripPayout(booking);
    await this.afterTripMarkedCompleted(booking);
    return presentBooking(booking, userId);
  }

  async declineHost(userId: string, id: string, reason?: string) {
    const b = await this.bookingsRepo.findOne({
      where: { id },
      relations: ['host'],
    });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.hostUserId !== userId) throw new ForbiddenException();
    if (b.status !== 'pending_host') {
      throw new BadRequestException('Invalid status');
    }
    if (b.stripePaymentIntentId) {
      await this.payments.refundBookingPayment(
        b.stripePaymentIntentId,
        formatTripOutcomeStripeDescription({
          outcome: 'Declined',
          by: 'host',
          booking: b,
          host: b.host,
        }),
      );
    }
    b.status = 'declined';
    const trimmed = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
    if (trimmed) b.declineReason = trimmed;
    b.lifecycle = { ...(b.lifecycle ?? {}), declinedAt: Date.now(), paymentRefundedAt: Date.now() };
    await this.bookingsRepo.save(b);
    await this.usersService.refundTravelCreditForCancelledBooking(b);
    await this.messaging.postBookingSystemMessage(
      b.id,
      'The host declined this trip request.',
      { event: 'declined' },
    );
    this.notifications.bookingDenied(b.id);
    return presentBooking(b, userId);
  }

  /** Didit approved: send each saved request into the normal flow. */
  async releaseAwaitingVerification(guestUserId: string): Promise<void> {
    const rows = await this.bookingsRepo.find({
      where: { guestUserId, status: 'awaiting_verification' },
      relations: ['listing', 'listing.host', 'host'],
    });
    for (const row of rows) {
      try {
        await this.releaseSavedRequest(row);
      } catch (err) {
        this.log.error(
          `Saved request release failed id=${row.id}`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  /** Didit declined: cancel saved requests. The host is not told. */
  async cancelAwaitingVerification(guestUserId: string): Promise<void> {
    const rows = await this.bookingsRepo.find({
      where: { guestUserId, status: 'awaiting_verification' },
    });
    for (const row of rows) {
      row.status = 'cancelled';
      row.lifecycle = {
        ...(row.lifecycle ?? {}),
        cancelledAt: Date.now(),
        cancelReason: 'license_declined',
      };
      await this.bookingsRepo.save(row);
      await this.usersService.refundTravelCreditForCancelledBooking(row);
      this.notifications.savedRequestCancelled(row.id, 'licence');
    }
  }

  private async releaseSavedRequest(row: BookingEntity): Promise<void> {
    const fresh = await this.bookingsRepo.findOne({ where: { id: row.id } });
    if (!fresh || fresh.status !== 'awaiting_verification') return;
    const listing = row.listing;
    const paymentMethodId = this.paymentMethodIdFromBooking(fresh) || '';
    const description = formatRentalStripeDescriptionFromBooking(fresh, listing?.host || row.host);
    const fullAmountCents = this.guestPayCents(fresh);
    let lifecycle = { ...(fresh.lifecycle ?? {}) } as Record<string, unknown>;
    let stripePaymentIntentId: string | null = null;

    try {
      if (!this.payments.isConfigured()) {
        throw new BadRequestException('Payments are not configured on this server');
      }
      if (!paymentMethodId.startsWith('pm_')) {
        throw new BadRequestException('A valid card payment method is required');
      }
      const preauth = await this.payments.createBookingPreauth({
        guestUserId: fresh.guestUserId,
        paymentMethodId,
        fullAmountCents,
        description,
        metadata: { listingId: fresh.listingId, bookingId: fresh.id },
      });
      stripePaymentIntentId = preauth.paymentIntentId;
      lifecycle = {
        ...lifecycle,
        stripeChargeId: preauth.chargeId,
        paymentFunding: preauth.funding,
        preauthAmountCents: preauth.amountCents,
      };
      if (fresh.instantBooking) {
        const captured = await this.payments.captureOrChargeBooking({
          paymentIntentId: preauth.paymentIntentId,
          fullAmountCents,
          description,
          paymentMethodId,
        });
        stripePaymentIntentId = captured.paymentIntentId;
        lifecycle = {
          ...lifecycle,
          stripeChargeId: captured.chargeId,
          paymentCapturedAt: Date.now(),
        };
      }
    } catch (err) {
      fresh.status = 'cancelled';
      fresh.lifecycle = { ...lifecycle, cancelledAt: Date.now(), cancelReason: 'payment_failed' };
      await this.bookingsRepo.save(fresh);
      await this.usersService.refundTravelCreditForCancelledBooking(fresh);
      this.notifications.savedRequestCancelled(fresh.id, 'payment');
      this.log.warn(
        `Saved request payment failed id=${fresh.id}`,
        err instanceof Error ? err.message : err,
      );
      return;
    }

    fresh.stripePaymentIntentId = stripePaymentIntentId;
    const releasedAt = Date.now();
    lifecycle = {
      ...lifecycle,
      ...termsOnCreate(Number(lifecycle.guestTermsAcceptedAt) || releasedAt, fresh.instantBooking, {
        acceptedAt: listing?.instantBookTermsAcceptedAt,
        version: listing?.instantBookTermsVersion,
      }),
    };
    if (fresh.instantBooking) {
      fresh.status = 'confirmed';
      fresh.lifecycle = lifecycle;
    } else {
      const clock = this.replyClock(releasedAt, fresh.bookingDates);
      fresh.status = 'pending_host';
      fresh.lifecycle = { ...lifecycle, ...clock };
      fresh.replyDeadline = new Date(clock.hostReplyDeadline);
    }
    await this.bookingsRepo.save(fresh);
    try {
      await this.messaging.findOrCreateForBooking(fresh.guestUserId, fresh.id);
    } catch {
      // The trip is saved. Chat can be opened from the trip.
    }
    if (fresh.instantBooking) {
      this.notifications.bookingApproved(fresh.id);
      void this.messaging.trySendAutoMessage(fresh.id, 'booked');
    } else this.notifications.bookingCreated(fresh.id);
  }

  async patchLifecycle(userId: string, id: string, patch: Record<string, unknown>) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const before = (b.lifecycle ?? {}) as Record<string, unknown>;
    const safePatch = sanitizeLifecyclePatch(patch, {
      role: b.hostUserId === userId ? 'host' : 'guest',
      booking: b,
      now: Date.now(),
    });
    const justCheckedIn = before.guestCheckedInAt == null && safePatch.guestCheckedInAt != null;
    const justCheckedOut = before.guestCheckedOutAt == null && safePatch.guestCheckedOutAt != null;
    b.lifecycle = { ...before, ...safePatch };
    await this.bookingsRepo.save(b);
    // Check-in/out emails follow the guest finishing their own flow, not the
    // status change that waits on the host.
    if (justCheckedIn) this.notifications.bookingCheckedIn(b.id);
    if (justCheckedOut) this.notifications.bookingCheckedOut(b.id);
    // The host closed the trip before the guest returned the ride: the guest checking
    // out lifts the payout hold, so release the host's trip payout now.
    if (justCheckedOut && b.status === 'completed' && tripCompletionRulesEnabled()) {
      await this.settleHostTripPayout(b).catch((err) => {
        this.log.warn(`Payout release after checkout failed id=${b.id}`, err instanceof Error ? err.message : err);
      });
    }
    return presentBooking(b, userId);
  }

  async transitionStatus(
    userId: string,
    id: string,
    next: BookingStatus,
    allowedFrom: BookingStatus[],
  ) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    if (!allowedFrom.includes(b.status)) {
      throw new BadRequestException('Invalid transition');
    }
    const verdict = transitionVerdict(next, b.hostUserId === userId ? 'host' : 'guest', b, Date.now());
    if (!verdict.ok) throw new BadRequestException(verdict.message);
    const prev = b.status;
    if (next === 'checkout_pending' && prev === 'extension_pending') {
      const pending = await this.extensionsRepo.find({
        where: { bookingId: b.id, status: 'pending' },
      });
      for (const ext of pending) {
        if (ext.stripePaymentIntentId && this.payments.isConfigured()) {
          try {
            await this.payments.refundBookingPayment(
              ext.stripePaymentIntentId,
              'Extension request withdrawn',
            );
          } catch {
            // Releasing the hold should not block the guest from ending the trip.
          }
        }
      }
      await this.extensionsRepo.update(
        { bookingId: b.id, status: 'pending' },
        { status: 'withdrawn' },
      );
      const guest = await this.usersRepo.findOne({ where: { id: b.guestUserId } });
      const guestName = guest?.firstName?.trim() || 'The guest';
      await this.messaging.postBookingSystemMessage(
        b.id,
        `${guestName} ended the trip, so the extension request was withdrawn.`,
        { event: 'extension_withdrawn' },
      );
    }
    b.status = next;
    await this.bookingsRepo.save(b);
    const label = statusLabel(next);
    if (label) {
      await this.messaging.postBookingSystemMessage(b.id, label, {
        event: 'status',
        status: next,
      });
    }
    if (next === 'completed' && prev === 'checkout_pending') {
      this.notifications.reviewReminder(b.id);
    }
    if (next === 'completed' && prev !== 'completed') {
      await this.settleHostTripPayout(b);
      await this.afterTripMarkedCompleted(b);
    }
    return presentBooking(b, userId);
  }

  /**
   * Pay a trip under the current rule. Short trips pay once, when they are
   * completed. Longer trips pay each finished week, then the remainder at the end.
   * A transfer already on the booking is left alone.
   */
  async settleHostTripPayout(b: BookingEntity, now = Date.now()): Promise<void> {
    let life = (b.lifecycle ?? {}) as TripPayoutLife;
    if (life.hostTransferId) return;
    if (b.status === 'no_show' || (b.status === 'cancelled' && Number(life.lateCancel?.hostCents) > 0)) {
      await this.transferHostPayoutIfNeeded(b);
      return;
    }
    const payable = ['active', 'extended', 'extension_declined', 'checkout_pending', 'completed'];
    if (!payable.includes(b.status)) return;
    // A trip the host closed early pays once the guest has returned the ride or the
    // booked end has passed. The hourly retry releases it then.
    if (!payoutMayRelease(b, now)) {
      this.log.debug(`Payout held for booking ${b.id} until the guest returns the ride or the booked end`);
      return;
    }
    await this.noteBreakdownHold(b, now);
    life = (b.lifecycle ?? {}) as TripPayoutLife;
    if (!this.payments.isConfigured()) return;

    const dates = (b.bookingDates || {}) as { start?: number; end?: number };
    const startMs = Number(dates.start);
    const endMs = Number(dates.end);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return;
    const completed = b.status === 'completed';
    const due = dueHostPayoutParts({
      ...this.payoutPlan(b, now, completed),
    });
    for (const part of due) {
      await this.sendHostPayoutPart(b, part, now);
    }
    await this.markHostPayoutSettled(b, now);
  }

  private async sendHostPayoutPart(
    b: BookingEntity,
    part: PlannedHostPayoutPart,
    now: number,
  ): Promise<void> {
    const life = (b.lifecycle ?? {}) as TripPayoutLife;
    const chargeId = life.stripeChargeId || null;
    if (!chargeId || part.amountCents < 1) return;
    const parts = Array.isArray(life.hostPayoutParts) ? [...life.hostPayoutParts] : [];
    const previous = parts.find((row) => row.n === part.n);
    const host = await this.usersRepo.findOne({ where: { id: b.hostUserId } });
    const connectId = host?.stripeConnectAccountId?.trim() || '';
    let transferId: string | null = null;
    if (connectId) {
      try {
        const transfer = await this.payments.transferToHost({
          amountCents: part.amountCents,
          connectAccountId: connectId,
          sourceChargeId: chargeId,
          description: `RentYourRide host payout · booking ${b.id} · part ${part.n}`,
          bookingId: b.id,
          idempotencyKey: `${b.id}_part_${part.n}`,
          metadata: { part: String(part.n), kind: part.kind },
        });
        transferId = transfer?.id ?? null;
      } catch (err) {
        this.log.warn(`Trip host transfer pending: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
    const outcome = applyPayoutAttempt(previous, now, transferId);
    const stored: StoredHostPayoutPart = {
      ...part,
      transferId: outcome.transferId,
      sentAt: transferId ? now : null,
      payoutPendingSince: outcome.payoutPendingSince,
      nextPayoutRetryAt: outcome.nextPayoutRetryAt,
    };
    const nextParts = parts.filter((row) => row.n !== part.n);
    nextParts.push(stored);
    nextParts.sort((a, row) => a.n - row.n);
    const next: TripPayoutLife = {
      ...life,
      hostPayoutParts: nextParts,
      hostPayoutStatus: transferId ? (life.hostPayoutStatus === 'paid' ? 'paid' : null) : outcome.payoutStatus,
      hostPayoutPendingSince: transferId ? life.hostPayoutPendingSince ?? null : outcome.payoutPendingSince,
      hostNextPayoutRetryAt: transferId ? null : outcome.nextPayoutRetryAt,
      hostPayoutSupportFlaggedAt: outcome.supportFlaggedAt,
    };
    if ((outcome.payoutStatus === 'pending' || outcome.payoutStatus === 'support') && !life.hostPayoutNotifiedAt && !transferId) {
      this.notifications.payoutSetupNeeded(b.id, part.amountCents);
      next.hostPayoutNotifiedAt = now;
    }
    b.lifecycle = { ...(b.lifecycle ?? {}), ...next };
    await this.bookingsRepo.save(b);
    if (outcome.flaggedSupport) {
      await this.messaging.postBookingSystemMessage(
        b.id,
        'Trip payout is still pending after 7 days. Support has been flagged.',
        { event: 'trip_payout_support' },
      );
    }
  }

  /** The final part (or a short trip's only part) closes the booking. Earlier parts stay. */
  private async markHostPayoutSettled(b: BookingEntity, now: number): Promise<void> {
    const life = (b.lifecycle ?? {}) as TripPayoutLife;
    if (life.hostTransferId || b.status !== 'completed') return;
    if (breakdownHoldOpen(life.breakdownHold, now)) return;
    const parts = Array.isArray(life.hostPayoutParts) ? life.hostPayoutParts : [];
    const stillDue = dueHostPayoutParts(this.payoutPlan(b, now, true));
    const unpaid = parts.filter((part) => !part.transferId);
    if (stillDue.length || unpaid.length) return;
    const paid = parts.filter((part) => part.transferId);
    if (!paid.length) return;
    const last = paid[paid.length - 1];
    b.lifecycle = {
      ...(b.lifecycle ?? {}),
      hostTransferId: last.transferId,
      hostTransferredAt: last.sentAt || now,
      hostTransferAmountCents: paid.reduce((sum, part) => sum + part.amountCents, 0),
      hostPayoutStatus: 'paid',
      hostNextPayoutRetryAt: null,
    };
    await this.bookingsRepo.save(b);
  }

  /** One immediate transfer for a late cancel or a no-show. Trip earnings use settleHostTripPayout. */
  private async transferHostPayoutIfNeeded(b: BookingEntity): Promise<void> {
    const life = (b.lifecycle ?? {}) as TripPayoutLife;
    if (life.hostTransferId || life.hostPayoutStatus === 'paid') return;
    if (!this.payments.isConfigured()) return;

    const { amountCents, chargeId } = this.tripPayoutTarget(b);
    if (amountCents < 1 || !chargeId) return;

    const host = await this.usersRepo.findOne({ where: { id: b.hostUserId } });
    const connectId = host?.stripeConnectAccountId?.trim() || '';
    let transferId: string | null = null;
    if (connectId) {
      try {
        const transfer = await this.payments.transferToHost({
          amountCents,
          connectAccountId: connectId,
          sourceChargeId: chargeId,
          description: `RentYourRide host payout · booking ${b.id}`,
          bookingId: b.id,
        });
        transferId = transfer?.id ?? null;
      } catch (err) {
        this.log.warn(`Trip host transfer pending: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
    const now = Date.now();
    const outcome = applyPayoutAttempt(this.tripPayoutState(life), now, transferId);
    const next: TripPayoutLife = {
      ...life,
      hostPayoutStatus: outcome.payoutStatus,
      hostPayoutPendingSince: outcome.payoutPendingSince,
      hostNextPayoutRetryAt: outcome.nextPayoutRetryAt,
      hostPayoutSupportFlaggedAt: outcome.supportFlaggedAt,
    };
    if (transferId) {
      next.hostTransferId = transferId;
      next.hostTransferredAt = now;
      next.hostTransferAmountCents = amountCents;
    }
    if ((outcome.payoutStatus === 'pending' || outcome.payoutStatus === 'support') && !life.hostPayoutNotifiedAt) {
      this.notifications.payoutSetupNeeded(b.id, amountCents);
      next.hostPayoutNotifiedAt = now;
    }
    b.lifecycle = { ...(b.lifecycle ?? {}), ...next };
    await this.bookingsRepo.save(b);
    if (outcome.flaggedSupport) {
      await this.messaging.postBookingSystemMessage(
        b.id,
        'Trip payout is still pending after 7 days. Support has been flagged.',
        { event: 'trip_payout_support' },
      );
    }
  }

  private tripPayoutTarget(b: BookingEntity): { amountCents: number; chargeId: string | null } {
    const life = (b.lifecycle ?? {}) as TripPayoutLife & {
      noShow?: { hostCents?: number; stripeChargeId?: string };
      lateCancel?: { hostCents?: number; stripeChargeId?: string };
    };
    if (b.status === 'no_show' && Number(life.noShow?.hostCents) > 0) {
      return {
        amountCents: Number(life.noShow?.hostCents),
        chargeId: life.noShow?.stripeChargeId || life.stripeChargeId || null,
      };
    }
    if (b.status === 'cancelled' && Number(life.lateCancel?.hostCents) > 0) {
      return {
        amountCents: Number(life.lateCancel?.hostCents),
        chargeId: life.lateCancel?.stripeChargeId || life.stripeChargeId || null,
      };
    }
    return { amountCents: this.hostReceiveCents(b), chargeId: life.stripeChargeId || null };
  }

  private tripPayoutState(life: TripPayoutLife): Partial<PayoutState> {
    return {
      payoutStatus: life.hostPayoutStatus ?? null,
      payoutPendingSince: life.hostPayoutPendingSince ?? null,
      nextPayoutRetryAt: life.hostNextPayoutRetryAt ?? null,
      supportFlaggedAt: life.hostPayoutSupportFlaggedAt ?? null,
      transferId: life.hostTransferId ?? null,
    };
  }

  async retryPendingTripPayouts(): Promise<number> {
    const rows = await this.bookingsRepo
      .createQueryBuilder('booking')
      .where(`booking.status IN (:...states)`, {
        states: [
          'active',
          'extended',
          'extension_declined',
          'checkout_pending',
          'completed',
          'no_show',
          'cancelled',
        ],
      })
      .andWhere(`coalesce(booking.lifecycle->>'hostTransferId', '') = ''`)
      .andWhere(`(
        coalesce(booking.lifecycle->>'hostPayoutStatus', '') = ''
        OR booking.lifecycle->>'hostPayoutStatus' IN ('pending', 'support')
      )`)
      .andWhere(`(
        coalesce(booking.lifecycle->>'stripeChargeId', '') <> ''
        OR coalesce(booking.lifecycle->'noShow'->>'stripeChargeId', '') <> ''
        OR coalesce(booking.lifecycle->'lateCancel'->>'stripeChargeId', '') <> ''
      )`)
      .getMany();
    let tried = 0;
    for (const booking of rows) {
      const life = (booking.lifecycle ?? {}) as TripPayoutLife;
      const waitingOnThisPart = life.hostPayoutStatus
        && !payoutRetryDue(this.tripPayoutState(life), Date.now())
        && !this.weekIsDue(booking, Date.now());
      if (waitingOnThisPart) continue;
      tried += 1;
      await this.settleHostTripPayout(booking);
    }
    return tried;
  }

  /** A finished week can be paid even while an earlier failed part is waiting to retry. */
  private weekIsDue(booking: BookingEntity, now: number): boolean {
    const dates = (booking.bookingDates || {}) as { start?: number; end?: number };
    const startMs = Number(dates.start);
    const endMs = Number(dates.end);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return false;
    return dueHostPayoutParts(this.payoutPlan(booking, now, booking.status === 'completed')).length > 0;
  }

  private payoutPlan(b: BookingEntity, now: number, completed: boolean) {
    const life = (b.lifecycle ?? {}) as TripPayoutLife;
    const dates = (b.bookingDates || {}) as { start?: number; end?: number };
    const startMs = Number(dates.start);
    const endMs = Number(dates.end);
    return {
      tripDays: bookedTripDays(b.pricing as { tripDays?: number }, startMs, endMs),
      startMs,
      endMs,
      actualEndMs: life.hostCheckoutTripEndedAt ?? (completed ? now : null),
      completed,
      nowMs: now,
      ...payoutFigures(b.pricing as Record<string, unknown>),
      breakdownHostShareCents: this.breakdownHostShare(life),
      holdFinal: breakdownHoldOpen(life.breakdownHold, now),
      sent: Array.isArray(life.hostPayoutParts) ? life.hostPayoutParts : [],
    };
  }

  private breakdownHostShare(life: TripPayoutLife): number {
    return Math.max(0, Math.round(Number(life.breakdownRefund?.hostShareCents) || 0));
  }

  /** Start the 72-hour clock at completion, and release the hold once it runs out. */
  private async noteBreakdownHold(b: BookingEntity, now: number): Promise<void> {
    const life = (b.lifecycle ?? {}) as TripPayoutLife;
    const hold = life.breakdownHold;
    if (!hold?.reportedAt || hold.decision || b.status !== 'completed') return;
    const completedAt = Number(hold.completedAt) || Number(life.hostCheckoutTripEndedAt) || now;
    const expired = now >= completedAt + BREAKDOWN_HOLD_MS;
    if (Number(hold.completedAt) === completedAt && !expired) return;
    const next: BreakdownHold = {
      ...hold,
      completedAt,
      ...(expired ? { decision: 'timeout' as const, decidedAt: now } : {}),
    };
    b.lifecycle = { ...(b.lifecycle ?? {}), breakdownHold: next };
    await this.bookingsRepo.save(b);
    if (expired) {
      this.log.log(`Breakdown hold on booking ${b.id} released after 72 hours. The final payout is sent in full.`);
      this.notifications.breakdownPayoutReleased(b.id);
    }
  }

  /**
   * A guest reported a breakdown during the trip. The final payout waits
   * until support decides, or 72 hours after the trip ends.
   */
  async reportBreakdown(userId: string, bookingId: string, caseId?: string | null): Promise<BreakdownHold> {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== userId) throw new ForbiddenException();
    if (!TRIP_IN_PROGRESS_STATUSES.includes(booking.status)) {
      throw new BadRequestException('You can report a breakdown during the trip');
    }
    const hold = await this.openBreakdownHold(booking, caseId ?? null);
    if (!hold) throw new BadRequestException('You can report a breakdown during the trip');
    return hold;
  }

  async openBreakdownHold(booking: BookingEntity, caseId: string | null): Promise<BreakdownHold | null> {
    const life = (booking.lifecycle ?? {}) as TripPayoutLife;
    if (life.breakdownHold?.reportedAt) return life.breakdownHold;
    if (!TRIP_IN_PROGRESS_STATUSES.includes(booking.status)) return null;
    const hold = freshBreakdownHold(Date.now(), caseId);
    booking.lifecycle = { ...(booking.lifecycle ?? {}), breakdownHold: hold };
    await this.bookingsRepo.save(booking);
    this.notifications.breakdownPayoutHeld(booking.id);
    return hold;
  }

  /** Support looked at the breakdown and is not refunding unused days. */
  async declineBreakdownRefund(bookingId: string): Promise<{ ok: true; decision: string }> {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    const life = (booking.lifecycle ?? {}) as TripPayoutLife;
    const hold = life.breakdownHold;
    if (!hold?.reportedAt) throw new BadRequestException('No breakdown report is holding this payout');
    if (hold.decision) return { ok: true, decision: hold.decision };
    booking.lifecycle = {
      ...(booking.lifecycle ?? {}),
      breakdownHold: { ...hold, decision: 'declined', decidedAt: Date.now() },
    };
    await this.bookingsRepo.save(booking);
    this.log.log(`Breakdown hold on booking ${booking.id} closed with no refund. The final payout is sent in full.`);
    this.notifications.breakdownPayoutReleased(booking.id);
    await this.settleHostTripPayout(booking);
    return { ok: true, decision: 'declined' };
  }

  async signAgreement(userId: string, id: string, payload: { name?: string; signature?: string }) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const person: TripPerson = b.guestUserId === userId ? 'guest' : 'host';
    const name = String(payload.name ?? payload.signature ?? '').trim();
    if (payload.name != null && wordCount(name) < 2) {
      throw new BadRequestException('Type your full name, first and last');
    }
    if (!name) throw new BadRequestException('Type your full name');
    const signedKey = person === 'guest' ? 'guestAgreementSignedAt' : 'hostAgreementSignedAt';
    const nameKey = person === 'guest' ? 'guestAgreementSignerName' : 'hostAgreementSignerName';
    const life = (b.lifecycle ?? {}) as Record<string, unknown>;
    if (life[signedKey] != null) return presentBooking(b, userId);
    const now = Date.now();
    const legacySigned = person === 'guest' ? 'guestRentalAgreementSignedAt' : 'hostRentalAgreementSignedAt';
    const legacyName = person === 'guest' ? 'guestRentalAgreementSignerName' : 'hostRentalAgreementSignerName';
    b.lifecycle = {
      ...life,
      [signedKey]: now,
      [nameKey]: name,
      [`${person}AgreementTermsVersion`]: RENTAL_TERMS_VERSION,
      rentalTermsVersion: RENTAL_TERMS_VERSION,
      [legacySigned]: now,
      [legacyName]: name,
      agreementSignedAt: now,
      agreementSignerRole: person,
      agreementSignature: name,
    };
    await this.bookingsRepo.save(b);
    return presentBooking(b, userId);
  }

  async saveReadings(
    userId: string,
    id: string,
    body: { phase?: string; odometerKm?: number; fuel?: string; photoCount?: number },
  ) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const person: TripPerson = b.guestUserId === userId ? 'guest' : 'host';
    const phase: ReadingPhase = body.phase === 'return' ? 'return' : 'check-in';
    const life = (b.lifecycle ?? {}) as Record<string, unknown>;
    if (readingsLocked(life, person, phase, b.status)) {
      throw new BadRequestException('These readings are already locked');
    }
    const fuel = normalizeFuel(body.fuel);
    const km = Number(body.odometerKm);
    if (!fuel || !Number.isFinite(km) || km < 0) {
      throw new BadRequestException('Fuel level and odometer are required');
    }
    const key = readingsKey(person, phase);
    b.lifecycle = {
      ...life,
      [key]: {
        odometerKm: Math.round(km),
        fuel,
        photoCount: Number(body.photoCount) || 0,
        at: Date.now(),
      },
    };
    await this.bookingsRepo.save(b);
    return presentBooking(b, userId);
  }

  async addConditionPhotos(userId: string, id: string, phase: string, uris: string[]) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (b.guestUserId !== userId && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const person: TripPerson = b.guestUserId === userId ? 'guest' : 'host';
    const photoPhase = phase === 'post' ? 'post' : 'pre';
    const readingPhase: ReadingPhase = photoPhase === 'post' ? 'return' : 'check-in';
    const life = (b.lifecycle ?? {}) as Record<string, unknown>;
    if (readingsLocked(life, person, readingPhase, b.status)) {
      throw new BadRequestException('These photos are already locked');
    }
    const sharedKey = photoPhase === 'post' ? 'conditionPhotosPost' : 'conditionPhotosPre';
    const personKey = photoListKey(person, photoPhase);
    const add = (current: unknown) => [...((current as string[]) ?? []), ...uris];
    b.lifecycle = {
      ...life,
      [sharedKey]: add(life[sharedKey]),
      [personKey]: add(life[personKey]),
    };
    await this.bookingsRepo.save(b);
    return presentBooking(b, userId);
  }

  async submitReview(
    userId: string,
    id: string,
    body: { rating: number; text?: string; role: 'guest' | 'host'; compliments?: string[]; privateNote?: string },
  ) {
    const b = await this.bookingsRepo.findOne({ where: { id } });
    if (!b) throw new NotFoundException('Booking not found');
    if (body.role === 'guest' && b.guestUserId !== userId) {
      throw new ForbiddenException();
    }
    if (body.role === 'host' && b.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const rk =
      body.role === 'guest' ? 'guestReviewSubmittedAt' : 'hostReviewSubmittedAt';
    b.lifecycle = {
      ...(b.lifecycle ?? {}),
      [rk]: Date.now(),
      [`${body.role}Review`]: {
        rating: body.rating,
        text: body.text ?? '',
        compliments: Array.isArray(body.compliments) ? body.compliments.map((item) => String(item)).slice(0, 8) : [],
        privateNote: String(body.privateNote || '').slice(0, 2000),
      },
    };
    await this.bookingsRepo.save(b);
    if (body.role === 'guest') {
      this.notifications.reviewByGuest(b.id);
    } else {
      this.notifications.reviewByHost(b.id);
    }
    return presentBooking(b, userId);
  }

  private async assertSucceededPaymentIntent(
    paymentIntentId: string,
    guestId: string,
    grandTotal: number,
  ): Promise<string> {
    if (!this.payments.isConfigured()) {
      throw new BadRequestException('Payments not configured');
    }
    const pi = await this.payments.retrievePaymentIntent(paymentIntentId);
    if (pi.status !== 'succeeded') {
      throw new BadRequestException('Payment not completed');
    }
    const expected = Math.round(grandTotal * 100);
    if (pi.amount !== expected) {
      throw new BadRequestException('Payment amount mismatch');
    }
    if (pi.metadata?.guestId && pi.metadata.guestId !== guestId) {
      throw new BadRequestException('Invalid payment');
    }
    return pi.id;
  }

  private extensionEligibleStatuses: BookingStatus[] = [
    'active',
    'extended',
    'extension_declined',
  ];

  private bookingEndMs(booking: BookingEntity): number {
    const dates = booking.bookingDates as { end?: number };
    return Number(dates.end ?? 0);
  }

  private setBookingEnd(booking: BookingEntity, endMs: number) {
    const dates = { ...(booking.bookingDates ?? {}) } as { timeZone?: string; end?: number; endDate?: string };
    const tz = typeof dates.timeZone === 'string' && dates.timeZone.trim() ? dates.timeZone : 'America/Winnipeg';
    dates.end = endMs;
    dates.endDate = ymdInZone(endMs, tz);
    booking.bookingDates = dates;
  }

  async quoteExtension(guestId: string, bookingId: string, newEndMs: number) {
    if (!Number.isFinite(newEndMs)) {
      throw new BadRequestException('newEndMs is required');
    }
    const booking = await this.requireBookingForExtension(guestId, bookingId, newEndMs, false);
    return this.priceExtension(booking, newEndMs);
  }

  async requestExtension(
    guestId: string,
    bookingId: string,
    body: {
      newEndMs?: number;
      newEnd?: number;
      stripePaymentIntentId?: string;
      guestMessage?: string;
      supportsAuthentication?: boolean;
    },
    idempotencyKey?: string,
  ) {
    const { dto } = await this.requestExtensionCore(guestId, bookingId, body, idempotencyKey);
    return dto;
  }

  /**
   * The extension request. `opts` are for auto-extend only:
   *  - auto: the car may be past its end, and a trip not started yet can be extended
   *  - paymentMethodId: charge the card chosen at checkout
   *  - keepStatus: leave the trip's status alone (a trip not started yet never becomes extension_pending)
   *  - quiet: no "approval required" chat message or host notification (the extension is approved right away)
   */
  private async requestExtensionCore(
    guestId: string,
    bookingId: string,
    body: {
      newEndMs?: number;
      newEnd?: number;
      stripePaymentIntentId?: string;
      guestMessage?: string;
      supportsAuthentication?: boolean;
    },
    idempotencyKey?: string,
    opts: { auto?: boolean; paymentMethodId?: string | null; keepStatus?: boolean; quiet?: boolean } = {},
  ): Promise<{ dto: ReturnType<typeof presentBooking>; ext: BookingExtensionEntity; booking: BookingEntity }> {
    const newEndMs = Number(body.newEndMs ?? body.newEnd);
    if (!Number.isFinite(newEndMs)) {
      throw new BadRequestException('newEndMs is required');
    }
    const requestKey = idempotencyKey?.trim() || null;
    const pending = await this.extensionsRepo.findOne({
      where: { bookingId, status: 'pending' },
    });
    if (pending && requestKey && pending.pricing?.requestKey === requestKey) {
      const existing = await this.bookingsRepo.findOne({ where: { id: bookingId } });
      if (existing && existing.guestUserId === guestId) {
        return { dto: presentBooking(existing, guestId), ext: pending, booking: existing };
      }
    }
    const booking = await this.requireBookingForExtension(guestId, bookingId, newEndMs, true, opts.auto === true);
    if (pending) {
      throw new BadRequestException('An extension request is already pending');
    }

    const quote = await this.priceExtension(booking, newEndMs);
    const currentEnd = this.bookingEndMs(booking);
    const holdCents = Math.round(Number(quote.grandTotal) * 100);
    const providedPiId =
      typeof body.stripePaymentIntentId === 'string' ? body.stripePaymentIntentId.trim() : '';

    let stripePaymentIntentId: string | null = null;
    if (Number(quote.grandTotal) >= 0.5 && providedPiId) {
      if (!this.payments.isConfigured()) {
        throw new BadRequestException('Payment required for extension');
      }
      const verified = await this.payments.verifyAuthorizedExtensionHold(
        providedPiId,
        guestId,
        booking.id,
        holdCents,
      );
      stripePaymentIntentId = verified.paymentIntentId;
    } else if (Number(quote.grandTotal) >= 0.5) {
      if (!this.payments.isConfigured()) {
        throw new BadRequestException('Payment required for extension');
      }
      const chosen = typeof opts.paymentMethodId === 'string' && opts.paymentMethodId.startsWith('pm_')
        ? opts.paymentMethodId
        : null;
      let paymentMethodId = chosen ?? this.paymentMethodIdFromBooking(booking);
      let usedFallback = false;
      if (!paymentMethodId) {
        const guest = await this.usersRepo.findOne({ where: { id: guestId } });
        paymentMethodId = guest?.stripeCustomerId
          ? await this.payments.defaultCardId(guest.stripeCustomerId)
          : null;
        usedFallback = !!paymentMethodId;
      }
      if (!paymentMethodId) {
        throw new BadRequestException('Add a card to request an extension');
      }
      const earlierRequests = await this.extensionsRepo.count({ where: { bookingId: booking.id } });
      const extHoldKey = (pmId: string) =>
        extensionHoldIdempotencyKey(booking.id, earlierRequests, newEndMs, pmId);
      const supportsAuthentication = body.supportsAuthentication === true;
      try {
        const hold = await this.payments.createExtensionHold({
          guestUserId: guestId,
          paymentMethodId,
          amountCents: holdCents,
          description: 'Trip extension',
          metadata: { bookingId: booking.id, purpose: 'extension_hold' },
          idempotencyKey: extHoldKey(paymentMethodId),
          supportsAuthentication,
        });
        stripePaymentIntentId = hold.paymentIntentId;
      } catch (err) {
        if (err instanceof PaymentAuthenticationRequiredException) throw err;
        const guest = await this.usersRepo.findOne({ where: { id: guestId } });
        const fallback = guest?.stripeCustomerId
          ? await this.payments.defaultCardId(guest.stripeCustomerId)
          : null;
        if (!fallback || fallback === paymentMethodId) throw err;
        const hold = await this.payments.createExtensionHold({
          guestUserId: guestId,
          paymentMethodId: fallback,
          amountCents: holdCents,
          description: 'Trip extension',
          metadata: { bookingId: booking.id, purpose: 'extension_hold' },
          idempotencyKey: extHoldKey(fallback),
          supportsAuthentication,
        });
        stripePaymentIntentId = hold.paymentIntentId;
        usedFallback = true;
        paymentMethodId = fallback;
      }
      if (usedFallback && paymentMethodId) {
        try {
          const snap = await this.payments.paymentMethodSnapshot(guestId, paymentMethodId);
          this.notifications.paymentFallbackUsed(guestId, {
            brand: String(snap.brand || 'Card'),
            last4: String(snap.last4 || ''),
          });
        } catch {
          this.notifications.paymentFallbackUsed(guestId);
        }
      }
    }

    const ext = this.extensionsRepo.create({
      bookingId: booking.id,
      previousEndMs: String(currentEnd),
      newEndMs: String(newEndMs),
      status: 'pending',
      pricing: {
        ...quote,
        ...(requestKey ? { requestKey } : {}),
        // Booked while still on the trip: shown to the host as "added it as an extension".
        ...(opts.auto ? { autoExtended: true } : {}),
      },
      stripePaymentIntentId,
      guestMessage: body.guestMessage?.trim() || null,
    });
    const savedExt = await this.extensionsRepo.save(ext);

    if (!opts.keepStatus) {
      booking.status = 'extension_pending';
      await this.bookingsRepo.save(booking);
    }

    if (!opts.quiet) {
      await this.messaging.postBookingSystemMessage(
        booking.id,
        opts.auto
          ? 'Booked while still on their trip, so we added it as an extension. Host approval is required.'
          : 'Guest requested a trip extension. Host approval is required.',
        { event: 'extension_requested', extensionId: savedExt.id, newEndMs },
      );
      this.notifications.extensionCreated(savedExt.id);
    }
    return { dto: presentBooking(booking, guestId), ext: savedExt, booking };
  }

  async respondExtension(hostId: string, bookingId: string, approved: boolean) {
    const booking = await this.bookingsRepo.findOne({
      where: { id: bookingId },
      relations: ['host'],
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.hostUserId !== hostId) throw new ForbiddenException();
    if (booking.status !== 'extension_pending') {
      throw new BadRequestException('No pending extension');
    }

    const ext = await this.extensionsRepo.findOne({
      where: { bookingId, status: 'pending' },
      order: { createdAt: 'DESC' },
    });
    if (!ext) throw new NotFoundException('Extension not found');

    if (approved) {
      await this.approveExtensionCore(booking, ext, { markExtended: true });
    } else {
      ext.status = 'declined';
      this.setBookingEnd(booking, Number(ext.previousEndMs));
      booking.status = 'extension_declined';
      if (ext.stripePaymentIntentId && this.payments.isConfigured()) {
        try {
          await this.payments.refundBookingPayment(
            ext.stripePaymentIntentId,
            formatTripOutcomeStripeDescription({
              outcome: 'Declined',
              by: 'host',
              booking,
              host: booking.host,
            }).replace('Trip Declined', 'Trip Extension Declined'),
          );
        } catch {
          // Refund failure should not block decline
        }
      }
      await this.extensionsRepo.save(ext);
      await this.bookingsRepo.save(booking);
      await this.messaging.postBookingSystemMessage(
        booking.id,
        'Host declined the trip extension.',
        { event: 'extension_declined', extensionId: ext.id },
      );
      this.notifications.extensionDenied(ext.id);
    }

    return presentBooking(booking, hostId);
  }

  /**
   * Approve a pending extension: clash check, capture the hold, move the trip's end and pricing,
   * schedule the host payout once. Used by the host's approval and by instant-book auto-extend.
   */
  private async approveExtensionCore(
    booking: BookingEntity,
    ext: BookingExtensionEntity,
    opts: { markExtended: boolean; systemMessage?: string; instant?: boolean },
  ): Promise<void> {
    const others = await this.bookingsRepo.find({
      where: { listingId: booking.listingId, status: In(DATE_BLOCKING_BOOKING_STATUSES) },
    });
    const from = Number(ext.previousEndMs) || Number((booking.bookingDates as { end?: number })?.end);
    const to = Number(ext.newEndMs);
    const clash = others.find((row) => {
      if (row.id === booking.id) return false;
      const start = Number((row.bookingDates as { start?: number })?.start);
      const end = Number((row.bookingDates as { end?: number })?.end);
      return start && end && from < end && to > start;
    });
    if (clash) {
      throw new ConflictException('You can\'t approve this extension. It overlaps another trip.');
    }
    ext.status = 'approved';
    if (opts.markExtended) booking.status = 'extended';
    this.setBookingEnd(booking, Number(ext.newEndMs));
    if (ext.stripePaymentIntentId && this.payments.isConfigured()) {
      const captured = await this.payments.captureManualHold(
        ext.stripePaymentIntentId,
        'Trip extension',
      );
      ext.stripePaymentIntentId = captured.paymentIntentId;
      if (captured.chargeId) ext.stripeChargeId = captured.chargeId;
    }
    booking.pricing = mergeExtensionIntoTrip(
      booking.pricing as Record<string, unknown>,
      (ext.pricing ?? {}) as Record<string, unknown>,
    );
    ext.stripeChargeId = await this.extensionChargeId(ext);
    const payout = planExtensionHostPayout({
      approved: true,
      pricing: ext.pricing,
      sourceChargeId: ext.stripeChargeId,
      existingPayoutStatus: ext.hostPayoutStatus,
    });
    if (payout) {
      // TODO(RYRA-457): the payout scheduler transfers scheduled extension
      // payouts with source_transaction = stripeChargeId, then sets
      // hostTransferId and hostPayoutStatus = 'paid'. No transfer happens here.
      ext.hostPayoutStatus = payout.status;
      ext.hostPayoutCents = payout.amountCents;
      ext.hostPayoutScheduledAt = new Date();
    }
    await this.extensionsRepo.save(ext);
    await this.bookingsRepo.save(booking);
    await this.messaging.postBookingSystemMessage(
      booking.id,
      opts.systemMessage ?? 'Host approved the trip extension.',
      { event: 'extension_approved', extensionId: ext.id },
    );
    this.notifications.extensionApproved(ext.id, { instant: opts.instant === true });
  }

  private async extensionChargeId(ext: BookingExtensionEntity): Promise<string | null> {
    if (ext.stripeChargeId) return ext.stripeChargeId;
    if (!ext.stripePaymentIntentId || !this.payments.isConfigured()) return null;
    try {
      return await this.payments.chargeIdForPaymentIntent(ext.stripePaymentIntentId);
    } catch (err) {
      this.log.warn(
        `Extension ${ext.id}: could not read charge for ${ext.stripePaymentIntentId}: ${
          err instanceof Error ? err.message : err
        }`,
      );
      return null;
    }
  }

  private async requireBookingForExtension(
    guestId: string,
    bookingId: string,
    newEndMs: number,
    enforceLimit = true,
    /** Auto-extend: the guest still has the car, so a trip past its end (not returned) or not started yet qualifies. */
    auto = false,
  ): Promise<BookingEntity> {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== guestId) throw new ForbiddenException();
    const eligible: readonly string[] = auto
      ? (AUTO_EXTEND_STATUSES as readonly string[])
      : this.extensionEligibleStatuses;
    if (!eligible.includes(booking.status)) {
      throw new BadRequestException('Trip cannot be extended in its current status');
    }
    const currentEnd = this.bookingEndMs(booking);
    if (!currentEnd || newEndMs <= currentEnd) {
      throw new BadRequestException('New end date must be after the current trip end');
    }
    if (!auto) {
      const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
      if (bookingUnderNewTerms(life)) {
        // New Terms: a guest can extend until they return the ride, even after the return time.
        if (life.guestCheckedOutAt != null) {
          throw new BadRequestException('This ride has already been returned, so the trip can\'t be extended.');
        }
        if (newEndMs <= Date.now()) {
          throw new BadRequestException('Pick a return time that hasn\'t passed yet.');
        }
      } else if (currentEnd - Date.now() < MS_PER_HOUR) {
        throw new BadRequestException('Extensions must be requested at least 1 hour before trip end');
      }
    }
    if (enforceLimit) await this.assertWithinExtensionLimit(booking, newEndMs);
    return booking;
  }

  private async priceExtension(booking: BookingEntity, newEndMs: number) {
    const listing = await this.listingsRepo.findOne({ where: { id: booking.listingId } });
    if (!listing) throw new NotFoundException('Listing not found');
    const currentEnd = this.bookingEndMs(booking);
    const start = Number((booking.bookingDates as { start?: number })?.start);
    const { originalDays, extraDays } = extensionDayCounts(start, currentEnd, newEndMs);
    const bounds = await this.extensionBounds(booking, listing, currentEnd, originalDays);
    if (!extensionEndAllowed(bounds, extraDays, newEndMs)) {
      return { available: false, ...bounds, tripDays: 0, grandTotal: 0 };
    }
    const extras = (Array.isArray(booking.extras) ? booking.extras : []) as Array<{ key?: string; name?: string }>;
    const unlimitedKm = extras.some((extra) => /unlimited|kms?/i.test(String(extra?.key || extra?.name || '')));
    const pricePerDay = Number(listing.pricePerDay) || 40;
    const smart = listing.smartPricing?.enabled === true;
    const extraDayPrices = nextDates(ymdInZone(currentEnd, listingTimeZone(listing)), extraDays)
      .map((day) => listing.dailyPrices?.[day]);
    const savedRate = Number((booking.pricing as { serviceFeeRate?: number } | null)?.serviceFeeRate);
    const quote = quoteExtensionStay({
      pricePerDay,
      extraDays,
      totalDays: originalDays + extraDays,
      weeklyDiscount: listing.weeklyDiscount,
      monthlyDiscount: listing.monthlyDiscount,
      dailyKm: listing.dailyKm,
      unlimitedKm,
      baseAmount: smart ? stayBase({ smart: true, pricePerDay, days: extraDays, dayPrices: extraDayPrices }) : null,
      lateExtension: lateExtensionApplies({
        lifecycle: booking.lifecycle as Record<string, unknown> | null,
        returnMs: currentEnd,
        nowMs: Date.now(),
      }),
      serviceFeeRate: Number.isFinite(savedRate) ? savedRate : undefined,
    });
    return { ...quote, ...bounds, currentEndMs: currentEnd, newEndMs };
  }

  private async assertWithinExtensionLimit(booking: BookingEntity, newEndMs: number) {
    const listing = await this.listingsRepo.findOne({ where: { id: booking.listingId } });
    if (!listing) throw new NotFoundException('Listing not found');
    const currentEnd = this.bookingEndMs(booking);
    const start = Number((booking.bookingDates as { start?: number })?.start);
    const { originalDays, extraDays } = extensionDayCounts(start, currentEnd, newEndMs);
    const bounds = await this.extensionBounds(booking, listing, currentEnd, originalDays);
    if (!extensionEndAllowed(bounds, extraDays, newEndMs)) {
      throw new BadRequestException(bounds.limitLabel || 'That return date is not available');
    }
  }

  private async extensionBounds(
    booking: BookingEntity,
    listing: ListingEntity,
    currentEnd: number,
    originalDays: number,
  ) {
    const rows = await this.bookingsRepo.find({
      where: {
        listingId: booking.listingId,
        status: In(DATE_BLOCKING_BOOKING_STATUSES),
      },
    });
    const obstacles: ExtensionObstacle[] = [];
    for (const row of rows) {
      if (row.id === booking.id) continue;
      const startMs = Number((row.bookingDates as { start?: number })?.start);
      if (Number.isFinite(startMs)) obstacles.push({ startMs, kind: 'booking' });
    }
    const availability = Array.isArray(listing.availability) ? listing.availability : [];
    for (const block of availability) {
      const startMs = Date.parse(block?.start || '');
      if (Number.isFinite(startMs)) obstacles.push({ startMs, kind: 'blocked' });
    }
    const extras = (listing.extras || {}) as { longestTrip?: unknown };
    const start = Number((booking.bookingDates as { start?: number })?.start);
    const trips = rows
      .filter((row) => row.id !== booking.id)
      .map((row) => ({
        id: row.id,
        startMs: Number((row.bookingDates as { start?: number })?.start),
        endMs: Number((row.bookingDates as { end?: number })?.end),
      }))
      .filter((trip) => Number.isFinite(trip.startMs) && Number.isFinite(trip.endMs));
    const tz = listingZone(listing);
    const blockedYmds = availability.flatMap((block) => {
      const startMs = Date.parse(block?.start || '');
      const endMs = Date.parse(block?.end || '');
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return [];
      return blockedYmdsFromAvailability([{ start: block.start, end: block.end }], tz);
    });
    return extensionCap({
      listing: { ...listing, extras },
      currentEndMs: currentEnd,
      originalDays,
      originalStartMs: start,
      obstacles,
      trips,
      blockedYmds: [...new Set(blockedYmds)],
    });
  }

  async previewAfterTripCharges(hostId: string, bookingId: string) {
    const { booking, facts } = await this.chargeContext(hostId, bookingId);
    const quote = previewCharges(facts);
    const sent = (booking.lifecycle?.afterTripCharges || null) as { status?: string } | null;
    return { bookingId: booking.id, ...quote, sent };
  }

  async quoteAfterTripCharges(hostId: string, bookingId: string, items: ChargeSelection[]) {
    const { booking, facts } = await this.chargeContext(hostId, bookingId);
    return {
      bookingId: booking.id,
      ...quoteSelection(facts, Array.isArray(items) ? items : []),
    };
  }

  async submitAfterTripCharges(hostId: string, bookingId: string, items: ChargeSelection[]) {
    if (!items.length) {
      const closed = await this.closeOverdueTripWithNoCharges(hostId, bookingId);
      if (closed) return closed;
    }
    const { booking, facts } = await this.chargeContext(hostId, bookingId);
    if (booking.stripePaymentIntentId) {
      const siblings = await this.bookingsRepo.find({
        where: { stripePaymentIntentId: booking.stripePaymentIntentId },
      });
      const olderOwner = siblings
        .filter((row) => row.id !== booking.id)
        .sort((a, b) => {
          const aKey = a.idempotencyKey ? 0 : 1;
          const bKey = b.idempotencyKey ? 0 : 1;
          if (aKey !== bKey) return aKey - bKey;
          return String(a.createdAt) < String(b.createdAt) ? -1 : 1;
        })[0];
      if (olderOwner) {
        throw new BadRequestException(
          'This trip charge already belongs to another booking. Use that trip for after-trip charges.',
        );
      }
    }
    const existing = (booking.lifecycle?.afterTripCharges || null) as { status?: string } | null;
    const already = existing?.status === 'none'
      || existing?.status === 'charged'
      || existing?.status === 'declined'
      || existing?.status === 'support'
      || existing?.status === 'refunded'
      || existing?.status === 'partially_refunded';
    if (already) return { ...existing, alreadySent: true };
    const quote = quoteCharges(facts, items);
    if (!quote.windowOpen) throw new BadRequestException('The 24-hour charge window has closed');
    if (!items.length) {
      const now = Date.now();
      const life = { ...(booking.lifecycle ?? {}) } as Record<string, unknown>;
      if (booking.status !== 'completed') {
        booking.status = 'completed';
        if (life.hostCheckoutTripEndedAt == null) life.hostCheckoutTripEndedAt = now;
      }
      const record = {
        items: [],
        status: 'none' as const,
        closedAt: now,
        hostCents: 0,
        guestCents: 0,
        processingCents: 0,
        tripFeeCents: 0,
      };
      booking.lifecycle = { ...life, afterTripCharges: record };
      await this.bookingsRepo.save(booking);
      await this.settleHostTripPayout(booking);
      await this.afterTripMarkedCompleted(booking);
      return record;
    }
    if (!quote.items.length || quote.guestCents < 1) {
      throw new BadRequestException('Choose at least one charge');
    }
    const record = await this.collectAfterTripCharge(booking, quote);
    if (booking.status !== 'completed') {
      booking.status = 'completed';
      const life = { ...(booking.lifecycle ?? {}) } as Record<string, unknown>;
      if (life.hostCheckoutTripEndedAt == null) life.hostCheckoutTripEndedAt = Date.now();
      booking.lifecycle = life;
    }
    booking.lifecycle = { ...(booking.lifecycle ?? {}), afterTripCharges: record };
    await this.bookingsRepo.save(booking);
    if (booking.status === 'completed') {
      await this.settleHostTripPayout(booking);
      await this.afterTripMarkedCompleted(booking);
    }
    return record;
  }

  async requestAfterTripHelp(userId: string, bookingId: string) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== userId && booking.hostUserId !== userId) throw new ForbiddenException();
    const charges = (booking.lifecycle?.afterTripCharges || null) as { chargedAt?: number; status?: string } | null;
    if (!charges?.chargedAt) throw new BadRequestException('No after-trip charge to ask about');
    if (Date.now() > Number(charges.chargedAt) + 48 * 60 * 60 * 1000) {
      throw new BadRequestException('The 48-hour help window has closed');
    }
    const helpRequestedAt = Date.now();
    booking.lifecycle = {
      ...(booking.lifecycle ?? {}),
      afterTripCharges: { ...charges, helpRequestedAt },
    };
    await this.bookingsRepo.save(booking);
    await this.messaging.postBookingSystemMessage(
      booking.id,
      'The guest asked for help with the after-trip charges.',
      { event: 'after_trip_charges_help', charges },
    );
    const guest =
      (await this.usersRepo.findOne({ where: { id: booking.guestUserId } })) || null;
    if (guest) {
      await this.support
        .createAfterTripHelp({ guest, bookingId: booking.id })
        .catch(() => undefined);
    }
    return { ok: true, helpRequestedAt };
  }

  async submitReport(
    userId: string,
    bookingId: string,
    body: { issues?: string[]; note?: string; photoUris?: string[] },
  ) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== userId && booking.hostUserId !== userId) throw new ForbiddenException();
    const issues = (body.issues || []).map((issue) => String(issue).trim()).filter(Boolean);
    const note = String(body.note || '').trim();
    if (!issues.length && !note) throw new BadRequestException('Tell us what happened');
    const report = {
      id: `${Date.now()}`,
      issues,
      note,
      photoUris: Array.isArray(body.photoUris) ? body.photoUris.filter(Boolean) : [],
      createdAt: Date.now(),
      userId,
    };
    const existing = Array.isArray(booking.lifecycle?.reports) ? booking.lifecycle.reports : [];
    booking.lifecycle = { ...(booking.lifecycle ?? {}), reports: [...existing, report] };
    await this.bookingsRepo.save(booking);
    await this.messaging.postBookingSystemMessage(
      booking.id,
      'A trip issue was reported.',
      { event: 'trip_report', report },
    );
    return report;
  }

  /**
   * Support refunds unused daily-rate days after a breakdown or an unsafe car.
   * Ordinary early returns are not refunded. The host's 75% of this refund
   * comes off the final payout part. Parts already sent are not reversed.
   */
  async refundUnusedDaysForBreakdown(
    bookingId: string,
    reason: 'breakdown' | 'unsafe',
  ): Promise<BreakdownRefundRecord & { hostShareRecovered: number }> {
    if (reason !== 'breakdown' && reason !== 'unsafe') {
      throw new BadRequestException('Say whether the car broke down or was unsafe');
    }
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    const life = (booking.lifecycle ?? {}) as TripPayoutLife;
    if (life.breakdownRefund?.refundedAt) {
      return {
        ...life.breakdownRefund,
        hostShareRecovered: Number(life.breakdownRefund.hostShareRecovered) || 0,
      };
    }
    if (booking.status !== 'completed') {
      throw new BadRequestException('End the trip before refunding unused days');
    }
    const dates = (booking.bookingDates || {}) as { start?: number; end?: number };
    const startMs = Number(dates.start);
    const endMs = Number(dates.end);
    const actualEnd = Number(life.hostCheckoutTripEndedAt);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || !Number.isFinite(actualEnd)) {
      throw new BadRequestException('This trip has no return time');
    }
    if (actualEnd >= endMs) throw new BadRequestException('This trip did not end early');
    const bookedDays = bookedTripDays(booking.pricing as { tripDays?: number }, startMs, endMs);
    const usedDays = Math.min(bookedDays, Math.max(1, getTripBillingDays(startMs, actualEnd)));
    const unusedDays = bookedDays - usedDays;
    if (unusedDays < 1) throw new BadRequestException('No unused days to refund');
    const dailyRateCents = hostEarningsForPricing(booking.pricing as Record<string, unknown>).dailyRateTotalCents;
    const refundCents = Math.round((dailyRateCents * unusedDays) / bookedDays);
    if (refundCents < 1 || !booking.stripePaymentIntentId) {
      throw new BadRequestException('Nothing to refund');
    }
    const refund = await this.payments.refundBookingPayment(
      booking.stripePaymentIntentId,
      reason === 'unsafe' ? 'Unused days · unsafe car' : 'Unused days · breakdown',
      refundCents,
    );
    const earnings = hostEarningsForPricing(booking.pricing as Record<string, unknown>);
    const hostShareCents = hostShareOfRefundedDailyRate(
      refundCents,
      1 - earnings.serviceFeeRate,
    );
    const finalAlreadySent = Boolean(life.hostTransferId)
      || (life.hostPayoutParts || []).some((part) => part.kind === 'final' && part.transferId);
    const hostShareRecovered = finalAlreadySent ? 0 : hostShareCents;
    const now = Date.now();
    const record: BreakdownRefundRecord = {
      reason,
      dailyRateCents: refundCents,
      hostShareCents,
      hostShareRecovered,
      unusedDays,
      refundedAt: now,
      stripeRefundId: refund.refundId,
    };
    const hold = life.breakdownHold?.reportedAt && !life.breakdownHold.decision
      ? { ...life.breakdownHold, decision: 'refund' as const, decidedAt: now }
      : life.breakdownHold;
    booking.lifecycle = { ...(booking.lifecycle ?? {}), breakdownRefund: record, breakdownHold: hold };
    await this.bookingsRepo.save(booking);
    if (finalAlreadySent) {
      this.log.warn(`Breakdown refund on booking ${booking.id} did not reduce the host payout. The final part was already sent.`);
      return { ...record, hostShareRecovered: 0 };
    }
    if (life.breakdownHold?.reportedAt) this.notifications.breakdownPayoutReleased(booking.id);
    await this.settleHostTripPayout(booking);
    return { ...record, hostShareRecovered };
  }

  async refundAfterTripCharges(bookingId: string, itemType?: string) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    const charges = (booking.lifecycle?.afterTripCharges || null) as {
      status?: string;
      paymentIntentId?: string;
      transferId?: string;
      items?: Array<{ type: string; guestCents: number; hostCents: number }>;
      guestCents?: number;
      hostCents?: number;
    } | null;
    if (!charges?.paymentIntentId) throw new BadRequestException('Nothing to refund');
    const item = itemType ? charges.items?.find((row) => row.type === itemType) : null;
    if (itemType && !item) throw new BadRequestException('That charge is not on this trip');
    const guestCents = item ? item.guestCents : Number(charges.guestCents);
    const hostCents = item ? item.hostCents : Number(charges.hostCents);
    const refund = await this.payments.refundBookingPayment(
      charges.paymentIntentId,
      'After-trip charge refund',
      item ? guestCents : undefined,
    );
    if (charges.transferId && hostCents > 0) {
      await this.payments.reverseTransfer(charges.transferId, hostCents);
    }
    booking.lifecycle = {
      ...(booking.lifecycle ?? {}),
      afterTripCharges: { ...charges, status: itemType ? 'partially_refunded' : 'refunded', refundedAt: Date.now(), refundId: refund.refundId },
    };
    await this.bookingsRepo.save(booking);
    return { ok: true, refundedCents: guestCents, refundId: refund.refundId };
  }

  async retryDeclinedAfterTripCharges(): Promise<number> {
    const rows = await this.bookingsRepo
      .createQueryBuilder('booking')
      .where(`booking.lifecycle->'afterTripCharges'->>'status' = :status`, { status: 'declined' })
      .getMany();
    let tried = 0;
    for (const booking of rows) {
      const charges = booking.lifecycle?.afterTripCharges as { nextRetryAt?: number; declineAttempts?: number };
      if (Number(charges?.nextRetryAt) > Date.now()) continue;
      tried += 1;
      await this.collectAfterTripCharge(booking, charges as never, true);
      await this.bookingsRepo.save(booking);
    }
    return tried;
  }

  /** Retry a late-cancellation keep that failed silently or was declined. */
  async retryDeclinedLateCancelCharges(): Promise<number> {
    const rows = await this.bookingsRepo
      .createQueryBuilder('booking')
      .where(`booking.status = :status`, { status: 'cancelled' })
      .andWhere(`booking.lifecycle->'lateCancel'->>'status' = :lateStatus`, { lateStatus: 'declined' })
      .getMany();
    let tried = 0;
    for (const booking of rows) {
      const late = (booking.lifecycle?.lateCancel || null) as {
        nextRetryAt?: number;
        declineAttempts?: number;
        guestCents?: number;
        hostCents?: number;
        feeCents?: number;
        deliveryCents?: number;
        keptBaseCents?: number;
        days?: number;
        paymentIntentId?: string | null;
      } | null;
      if (!late || Number(late.nextRetryAt) > Date.now()) continue;
      const guestCents = Math.round(Number(late.guestCents) || 0);
      if (guestCents < 50) continue;
      tried += 1;
      const attempts = Math.max(1, Math.round(Number(late.declineAttempts) || 1)) + 1;
      try {
        const chargeKey = 'late_cancel:keep';
        await this.lockChargeAttempt({
          bookingId: booking.id,
          chargeKey,
          amountCents: guestCents,
          attemptCount: attempts,
        });
        const { charged } = await this.chargeWithBookingCardOrDefault({
          booking,
          amountCents: guestCents,
          description: 'Late cancellation',
          purpose: 'late_cancel',
          chargeKey,
          attemptCount: attempts,
        });
        await this.chargeAttemptsRepo.update(
          { bookingId: booking.id, chargeKey },
          {
            status: 'charged',
            paymentIntentId: charged.paymentIntentId,
            stripeChargeId: charged.chargeId,
            attemptCount: attempts,
          },
        );
        booking.lifecycle = {
          ...(booking.lifecycle ?? {}),
          lateCancel: {
            ...late,
            status: 'charged',
            chargedAt: Date.now(),
            stripeChargeId: charged.chargeId,
            paymentIntentId: charged.paymentIntentId || late.paymentIntentId || booking.stripePaymentIntentId,
            declineAttempts: attempts - 1,
            nextRetryAt: null,
            chargeError: null,
            chargeKey,
          },
          ...(charged.chargeId ? { stripeChargeId: charged.chargeId } : {}),
        };
        await this.bookingsRepo.save(booking);
        if (Math.round(Number(late.hostCents) || 0) > 0) {
          try {
            await this.transferHostPayoutIfNeeded(booking);
          } catch (err) {
            this.log.warn(
              `Late-cancel host transfer pending after retry: ${err instanceof Error ? err.message : 'failed'}`,
            );
          }
        }
        this.notifications.afterTripCharges(booking.id, guestCents, false);
      } catch (err) {
        const declined = (err as { cardDeclined?: boolean })?.cardDeclined === true;
        if (!declined) {
          this.log.warn(
            `Late-cancel retry failed for ${booking.id}: ${err instanceof Error ? err.message : 'failed'}`,
          );
        }
        const giveUp = attempts >= 4;
        booking.lifecycle = {
          ...(booking.lifecycle ?? {}),
          lateCancel: {
            ...late,
            status: giveUp ? 'support' : 'declined',
            declineAttempts: attempts,
            nextRetryAt: giveUp ? null : Date.now() + 24 * 60 * 60 * 1000,
            supportFlaggedAt: giveUp ? Date.now() : null,
            chargeError: declined ? 'card_declined' : (err instanceof Error ? err.message : 'charge_failed'),
          },
        };
        await this.bookingsRepo.save(booking);
        this.notifications.afterTripCharges(booking.id, guestCents, true);
        if (giveUp) {
          await this.messaging.postBookingSystemMessage(
            booking.id,
            'Late-cancellation keep was declined 3 days in a row. Support has been flagged.',
            { event: 'late_cancel_charge_support' },
          );
        }
      }
    }
    return tried;
  }

  async retryPendingAfterTripPayouts(): Promise<number> {
    const rows = await this.bookingsRepo
      .createQueryBuilder('booking')
      .where(`booking.lifecycle->'afterTripCharges'->>'payoutStatus' IN (:...states)`, { states: ['pending', 'support', 'held'] })
      .getMany();
    let tried = 0;
    for (const booking of rows) {
      const charges = (booking.lifecycle?.afterTripCharges || null) as (PayoutState & {
        hostCents?: number;
        stripeChargeId?: string | null;
      }) | null;
      if (!charges || !payoutRetryDue(charges, Date.now())) continue;
      const payout = await this.settleHostPayout(booking, Number(charges.hostCents) || 0, charges.stripeChargeId || null);
      if (payout.payoutStatus === 'held' && charges.payoutStatus === 'held') continue;
      tried += 1;
      booking.lifecycle = {
        ...(booking.lifecycle ?? {}),
        afterTripCharges: {
          ...charges,
          transferId: payout.transferId,
          payoutStatus: payout.payoutStatus,
          payoutPendingSince: payout.payoutPendingSince,
          nextPayoutRetryAt: payout.nextPayoutRetryAt,
          supportFlaggedAt: payout.supportFlaggedAt,
        },
      };
      await this.bookingsRepo.save(booking);
    }
    return tried;
  }

  private async settleHostPayout(booking: BookingEntity, hostCents: number, chargeId: string | null) {
    const previous = (booking.lifecycle?.afterTripCharges || null) as Partial<PayoutState> | null;
    if (!(hostCents > 0)) {
      return {
        payoutStatus: 'paid' as const,
        payoutPendingSince: null,
        nextPayoutRetryAt: null,
        supportFlaggedAt: null,
        transferId: null,
        flaggedSupport: false,
      };
    }
    // Closed before the guest returned the ride or the booked end: keep the host's
    // share until then. The hourly retry sends it once the hold lifts.
    if (payoutHeldUntilEnd(booking, Date.now()) != null) {
      return {
        payoutStatus: 'held' as const,
        payoutPendingSince: null,
        nextPayoutRetryAt: null,
        supportFlaggedAt: null,
        transferId: null,
        flaggedSupport: false,
      };
    }
    let transferId: string | null = null;
    const host = await this.usersRepo.findOne({ where: { id: booking.hostUserId } });
    if (chargeId && host?.stripeConnectAccountId) {
      try {
        const transfer = await this.payments.transferToHost({
          amountCents: hostCents,
          connectAccountId: host.stripeConnectAccountId,
          sourceChargeId: chargeId,
          description: `After-trip charges · booking ${booking.id}`,
          bookingId: booking.id,
        });
        transferId = transfer?.id ?? null;
      } catch (err) {
        this.log.warn(`After-trip host transfer pending: ${err instanceof Error ? err.message : 'failed'}`);
      }
    }
    const outcome = applyPayoutAttempt(previous, Date.now(), transferId);
    if (outcome.payoutStatus === 'pending' && !previous?.payoutPendingSince) {
      this.notifications.payoutSetupNeeded(booking.id, hostCents);
    }
    if (outcome.flaggedSupport) {
      await this.messaging.postBookingSystemMessage(
        booking.id,
        'After-trip payout is still pending after 7 days. Support has been flagged.',
        { event: 'after_trip_payout_support' },
      );
    }
    return outcome;
  }

  private tripDaySpan(booking: BookingEntity): number {
    const dates = (booking.bookingDates || {}) as { start?: number; end?: number };
    const days = getTripBillingDays(Number(dates.start), Number(dates.end));
    return days > 0 ? days : 1;
  }

  /** Keep the late-cancellation amount from the trip charge, or charge the saved card. */
  private async chargeNoShow(booking: BookingEntity, guestCents: number) {
    const description = 'Late cancellation · guest did not show up';
    if (booking.stripePaymentIntentId && this.payments.isConfigured()) {
      const pi = await this.payments.retrievePaymentIntent(booking.stripePaymentIntentId);
      const received = pi.amount_received || 0;
      if (pi.status === 'requires_capture') {
        return this.payments.capturePayment(booking.stripePaymentIntentId, guestCents, description);
      }
      if (pi.status === 'succeeded' && received >= guestCents) {
        const refundCents = received - guestCents;
        if (refundCents > 0) {
          await this.payments.refundBookingPayment(booking.stripePaymentIntentId, description, refundCents);
        }
        const chargeId = typeof pi.latest_charge === 'string' ? pi.latest_charge : pi.latest_charge?.id ?? null;
        return { paymentIntentId: pi.id, chargeId, amountCents: guestCents, funding: null };
      }
    }
    let paymentMethodId = this.paymentMethodIdFromBooking(booking);
    if (!paymentMethodId) {
      const guest = await this.usersRepo.findOne({ where: { id: booking.guestUserId } });
      paymentMethodId = guest?.stripeCustomerId
        ? await this.payments.defaultCardId(guest.stripeCustomerId)
        : null;
    }
    if (!paymentMethodId) throw new BadRequestException('A saved card is required to charge the guest');
    return this.payments.chargeOffSession({
      guestUserId: booking.guestUserId,
      paymentMethodId,
      amountCents: guestCents,
      description,
      metadata: { bookingId: booking.id, purpose: 'no_show' },
    });
  }

  /**
   * Host marks a trip that never started, from one hour after pickup.
   * The guest pays the late-cancellation amount, the host is paid now, and the dates reopen.
   */
  async markGuestNoShow(hostId: string, bookingId: string) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.hostUserId !== hostId) throw new ForbiddenException();
    if (!['confirmed', 'checkin_pending'].includes(booking.status)) {
      throw new BadRequestException('This trip has already started.');
    }
    const photos = (booking.lifecycle as { hostCheckInPhotos?: unknown[] } | null)?.hostCheckInPhotos;
    if (Array.isArray(photos) && photos.length > 0) {
      throw new BadRequestException('Check-in already started.');
    }
    const start = Number((booking.bookingDates as { start?: number } | null)?.start);
    if (!Number.isFinite(start) || Date.now() < start + 60 * 60 * 1000) {
      throw new BadRequestException('You can mark a no-show from one hour after pickup.');
    }
    await this.recordNoShow(booking);
    return presentBooking(booking, hostId);
  }

  /** A confirmed trip that never started is a no-show. The host keeps the late-cancellation share. */
  private async recordNoShow(booking: BookingEntity) {
    const existing = (booking.lifecycle?.noShow || null) as { chargedAt?: number } | null;
    if (Number(existing?.chargedAt) > 0) return { ...existing, alreadySent: true };
    const keep = lateCancellationKeep(booking.pricing as Record<string, unknown>, this.tripDaySpan(booking));
    if (keep.guestCents < 50) throw new BadRequestException('Nothing to charge for this no-show');
    const charged = await this.chargeNoShow(booking, keep.guestCents);
    const now = Date.now();
    const life = { ...(booking.lifecycle ?? {}) } as Record<string, unknown>;
    delete life.afterTripCharges;
    life.noShow = {
      ...keep,
      chargedAt: now,
      stripeChargeId: charged.chargeId,
      paymentIntentId: charged.paymentIntentId,
    };
    if (charged.chargeId && life.stripeChargeId == null) life.stripeChargeId = charged.chargeId;
    booking.status = 'no_show';
    booking.lifecycle = life;
    await this.bookingsRepo.save(booking);
    await this.transferHostPayoutIfNeeded(booking);
    this.notifications.guestDidNotShow(booking.id, keep.guestCents);
    await this.messaging.postBookingSystemMessage(
      booking.id,
      "Guest didn't show up. They were charged the late cancellation amount.",
      { event: 'no_show' },
    );
    return life.noShow;
  }

  /**
   * A trip whose return day has passed can be closed with no charges even when
   * it never reached checkout and the 24-hour charge window has shut.
   */
  private async closeOverdueTripWithNoCharges(hostId: string, bookingId: string) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.hostUserId !== hostId) throw new ForbiddenException();
    const existing = (booking.lifecycle?.afterTripCharges || null) as { status?: string } | null;
    const already = existing?.status === 'none'
      || existing?.status === 'charged'
      || existing?.status === 'declined'
      || existing?.status === 'support'
      || existing?.status === 'refunded'
      || existing?.status === 'partially_refunded';
    if (already) return { ...existing, alreadySent: true };
    const closable = ['confirmed', 'checkin_pending', 'active', 'extended', 'extension_declined', 'checkout_pending', 'no_show'];
    const due = Number((booking.bookingDates as { end?: number })?.end);
    const overdue = closable.includes(booking.status) && Number.isFinite(due) && due > 0 && due < Date.now();
    if (!overdue) return null;
    if (NEVER_STARTED.includes(booking.status)) return this.recordNoShow(booking);
    const now = Date.now();
    const life = { ...(booking.lifecycle ?? {}) } as Record<string, unknown>;
    booking.status = 'completed';
    if (life.hostCheckoutTripEndedAt == null) life.hostCheckoutTripEndedAt = now;
    const record = {
      items: [],
      status: 'none' as const,
      closedAt: now,
      hostCents: 0,
      guestCents: 0,
      processingCents: 0,
      tripFeeCents: 0,
    };
    booking.lifecycle = { ...life, afterTripCharges: record };
    await this.bookingsRepo.save(booking);
    await this.settleHostTripPayout(booking);
    await this.afterTripMarkedCompleted(booking);
    return record;
  }

  private async chargeContext(hostId: string, bookingId: string) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.hostUserId !== hostId) throw new ForbiddenException();
    if (
      booking.status !== 'completed'
      && booking.status !== 'checkout_pending'
      // With the trip rules on, the host may close a started trip early; the payout waits.
      && !hostMayCloseStatus(booking.status)
    ) {
      throw new BadRequestException('Charges are available after the trip ends');
    }
    const listing = await this.listingsRepo.findOne({ where: { id: booking.listingId } });
    return { booking, facts: this.chargeFacts(booking, listing) };
  }

  private chargeFacts(booking: BookingEntity, listing: ListingEntity | null): ChargeFacts {
    const life = (booking.lifecycle ?? {}) as Record<string, { at?: number; odometerKm?: number; fuel?: string } | number>;
    const guestIn = (life.guestCheckInReadings || life.hostCheckInReadings || {}) as { odometerKm?: number; fuel?: string; at?: number };
    const guestOut = (life.guestReturnReadings || life.hostReturnReadings || {}) as { odometerKm?: number; fuel?: string; at?: number };
    const hostReturnAt = Number(life.hostCheckoutTripEndedAt);
    const guestEnd = Number(life.guestCheckedOutAt);
    const due = Number((booking.bookingDates as { end?: number })?.end);
    const pricing = (booking.pricing || {}) as { tripDays?: number; pricePerDay?: number; discountedTripSubtotal?: number; prepaidFuelFee?: number };
    const days = Number(pricing.tripDays) || 1;
    const extras = (Array.isArray(booking.extras) ? booking.extras : []) as Array<{ key?: string }>;
    const unlimited = extras.some((extra) => String(extra?.key) === 'kms') || /unlimited/i.test(String(listing?.dailyKm || ''));
    const dailyMatch = String(listing?.dailyKm || '').match(/(\d+)/);
    const listingExtras = (listing?.extras || {}) as { kmOverageFee?: unknown; prepaidFuelPrice?: unknown };
    const overage = Number(String(listingExtras.kmOverageFee ?? '').replace(/[^0-9.]/g, ''));
    const priceRaw = listingExtras.prepaidFuelPrice;
    const prepaidPrice = priceRaw === 0 || priceRaw === '0' || priceRaw === 'none'
      ? null
      : Number(priceRaw) > 0
        ? Math.round(Number(priceRaw) * 100)
        : Number(pricing.prepaidFuelFee) > 0
          ? Math.round(Number(pricing.prepaidFuelFee) * 100)
          : 8000;
    const discounted = Number(pricing.discountedTripSubtotal);
    return {
      now: Date.now(),
      windowStartMs: chargeWindowStartMs({
        hostReturnEndedAt: hostReturnAt,
        guestEndedAt: guestEnd,
        bookedReturnMs: due,
      }),
      returnDueMs: due,
      guestEndedAt: Number.isFinite(guestEnd) && guestEnd > 0 ? guestEnd : null,
      pickupKm: Number(guestIn.odometerKm),
      returnKm: Number(guestOut.odometerKm),
      pickupFuel: guestIn.fuel || null,
      returnFuel: guestOut.fuel || null,
      includedKm: unlimited || !dailyMatch ? null : Number(dailyMatch[1]) * days,
      kmOverageFeeCents: overage > 0 ? Math.round(overage * (overage < 5 ? 100 : 1)) : 25,
      prepaidFuelPriceCents: prepaidPrice,
      prepaidFuelBought: extras.some((extra) => String(extra?.key) === 'fuel'),
      prepaidCleanBought: extras.some((extra) => String(extra?.key) === 'clean'),
      dailyRateCents: discounted > 0 ? Math.round((discounted * 100) / days) : Math.round(Number(pricing.pricePerDay || listing?.pricePerDay || 0) * 100),
      hostFeeRate: Number.isFinite(Number((booking.pricing as { serviceFeeRate?: number } | null)?.serviceFeeRate))
        ? Number((booking.pricing as { serviceFeeRate?: number }).serviceFeeRate)
        : undefined,
    };
  }

  /**
   * Prefer the card on the booking; if missing or charge fails, try the guest's
   * real Stripe default (only when it is a different card) and notify them.
   * Never charge the same card twice.
   */
  private afterTripChargeKey(items: Array<{ type?: string } | string>): string {
    const types = items
      .map((item) => (typeof item === 'string' ? item : String(item?.type || '').trim()))
      .filter(Boolean)
      .sort();
    return `after_trip:${types.join('+') || 'none'}`;
  }

  private async lockChargeAttempt(opts: {
    bookingId: string;
    chargeKey: string;
    amountCents: number;
    attemptCount: number;
  }) {
    let row = await this.chargeAttemptsRepo.findOne({
      where: { bookingId: opts.bookingId, chargeKey: opts.chargeKey },
    });
    if (row?.status === 'charged') {
      throw new BadRequestException('Those charges were already collected for this trip');
    }
    if (!row) {
      row = this.chargeAttemptsRepo.create({
        bookingId: opts.bookingId,
        chargeKey: opts.chargeKey,
        status: 'pending',
        amountCents: opts.amountCents,
        attemptCount: opts.attemptCount,
        paymentIntentId: null,
        stripeChargeId: null,
      });
    } else {
      row.status = 'pending';
      row.amountCents = opts.amountCents;
      row.attemptCount = opts.attemptCount;
    }
    try {
      return await this.chargeAttemptsRepo.save(row);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === '23505') {
        throw new BadRequestException('Those charges were already collected for this trip');
      }
      throw err;
    }
  }

  private async chargeWithBookingCardOrDefault(opts: {
    booking: BookingEntity;
    amountCents: number;
    description: string;
    purpose: string;
    chargeKey?: string;
    attemptCount?: number;
  }) {
    if (!this.payments.isConfigured()) {
      throw new BadRequestException('A saved card is required to charge the guest');
    }
    const chargeKey = opts.chargeKey || `${opts.purpose}:default`;
    const attemptCount = Math.max(1, Math.round(Number(opts.attemptCount) || 1));
    const primary = this.paymentMethodIdFromBooking(opts.booking);
    const tryCharge = (paymentMethodId: string) =>
      this.payments.chargeOffSession({
        guestUserId: opts.booking.guestUserId,
        paymentMethodId,
        amountCents: opts.amountCents,
        description: opts.description,
        metadata: {
          bookingId: opts.booking.id,
          purpose: opts.purpose,
          chargeKey,
        },
        // Booking + charge items first; payment method / retry suffix keep
        // fallback cards and later decline retries from colliding.
        idempotencyKey:
          attemptCount > 1
            ? `${opts.booking.id}_${chargeKey}_r${attemptCount}_${paymentMethodId}`
            : `${opts.booking.id}_${chargeKey}_${paymentMethodId}`,
      });

    let primaryError: unknown = null;
    if (primary) {
      try {
        return { charged: await tryCharge(primary), usedFallback: false, paymentMethodId: primary };
      } catch (err) {
        primaryError = err;
        /* fall through to a different default card when available */
      }
    }

    const guest = await this.usersRepo.findOne({ where: { id: opts.booking.guestUserId } });
    const fallback = guest?.stripeCustomerId
      ? await this.payments.defaultCardId(guest.stripeCustomerId)
      : null;
    if (!fallback || fallback === primary) {
      if (primaryError) throw primaryError;
      throw new BadRequestException('A saved card is required to charge the guest');
    }
    const charged = await tryCharge(fallback);
    try {
      const snap = await this.payments.paymentMethodSnapshot(opts.booking.guestUserId, fallback);
      this.notifications.paymentFallbackUsed(opts.booking.guestUserId, {
        brand: String(snap.brand || 'Card'),
        last4: String(snap.last4 || ''),
      });
    } catch {
      this.notifications.paymentFallbackUsed(opts.booking.guestUserId);
    }
    return { charged, usedFallback: true, paymentMethodId: fallback };
  }

  async updateBookingPaymentMethod(
    guestId: string,
    bookingId: string,
    paymentMethodId: string,
  ) {
    const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== guestId) throw new ForbiddenException();
    const snap = await this.payments.paymentMethodSnapshot(guestId, paymentMethodId);
    booking.selectedPaymentMethod = snap;
    await this.bookingsRepo.save(booking);
    return { ok: true, selectedPaymentMethod: snap };
  }

  private async collectAfterTripCharge(
    booking: BookingEntity,
    quote: { items: unknown[]; hostCents: number; guestCents: number; processingCents: number; tripFeeCents: number; declineAttempts?: number },
    retry = false,
  ) {
    const attempts = retry ? Number(quote.declineAttempts || 1) + 1 : 1;
    const chargeKey = this.afterTripChargeKey(
      (Array.isArray(quote.items) ? quote.items : []) as Array<{ type?: string }>,
    );
    const lock = await this.lockChargeAttempt({
      bookingId: booking.id,
      chargeKey,
      amountCents: quote.guestCents,
      attemptCount: attempts,
    });
    try {
      const { charged } = await this.chargeWithBookingCardOrDefault({
        booking,
        amountCents: quote.guestCents,
        description: 'After-trip charges',
        purpose: 'after_trip_charges',
        chargeKey,
        attemptCount: attempts,
      });
      lock.status = 'charged';
      lock.paymentIntentId = charged.paymentIntentId;
      lock.stripeChargeId = charged.chargeId;
      lock.attemptCount = attempts;
      await this.chargeAttemptsRepo.save(lock);
      const payout = await this.settleHostPayout(booking, quote.hostCents, charged.chargeId || null);
      const record = {
        ...quote,
        status: 'charged',
        chargedAt: Date.now(),
        paymentIntentId: charged.paymentIntentId,
        stripeChargeId: charged.chargeId,
        transferId: payout.transferId,
        payoutStatus: payout.payoutStatus,
        payoutPendingSince: payout.payoutPendingSince,
        nextPayoutRetryAt: payout.nextPayoutRetryAt,
        supportFlaggedAt: payout.supportFlaggedAt,
        declineAttempts: attempts - (retry ? 1 : 0),
        nextRetryAt: null,
        chargeKey,
      };
      booking.lifecycle = { ...(booking.lifecycle ?? {}), afterTripCharges: record };
      await this.bookingsRepo.save(booking);
      this.notifications.afterTripCharges(booking.id, quote.guestCents, false);
      return record;
    } catch (err) {
      const declined = (err as { cardDeclined?: boolean })?.cardDeclined === true;
      if (!declined) throw err;
      const giveUp = attempts >= 4;
      lock.status = giveUp ? 'support' : 'declined';
      lock.attemptCount = attempts;
      await this.chargeAttemptsRepo.save(lock);
      const record = {
        ...quote,
        status: giveUp ? 'support' : 'declined',
        declineAttempts: attempts,
        nextRetryAt: giveUp ? null : Date.now() + 24 * 60 * 60 * 1000,
        supportFlaggedAt: giveUp ? Date.now() : null,
        chargeKey,
      };
      booking.lifecycle = { ...(booking.lifecycle ?? {}), afterTripCharges: record };
      await this.bookingsRepo.save(booking);
      this.notifications.afterTripCharges(booking.id, quote.guestCents, true);
      if (giveUp) {
        await this.messaging.postBookingSystemMessage(
          booking.id,
          'After-trip charge was declined 3 days in a row. Support has been flagged.',
          { event: 'after_trip_charges_support' },
        );
      }
      return record;
    }
  }

  private assertQaTools() {
    if (!qaToolsAllowed(process.env.PUBLIC_BASE_URL)) {
      throw new NotFoundException();
    }
  }

  private async qaBooking(userId: string, id: string) {
    this.assertQaTools();
    const booking = await this.bookingsRepo.findOne({
      where: { id },
      relations: ['guest', 'host'],
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== userId && booking.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    if (!qaAccountEmail(booking.guest?.email) || !qaAccountEmail(booking.host?.email)) {
      throw new NotFoundException();
    }
    return booking;
  }

  /** Move a QA trip's clock after the real payment, and remember which scenario it is. */
  async qaShiftClock(
    userId: string,
    id: string,
    body: {
      start?: number;
      end?: number;
      startTime?: string;
      endTime?: string;
      letter?: string;
      createdAt?: number;
      paidAt?: number;
      pickedUpAt?: number;
      returnedAt?: number;
      checkInDone?: boolean;
    },
  ) {
    const booking = await this.qaBooking(userId, id);
    const existingDates = (booking.bookingDates ?? {}) as { timeZone?: string; startTime?: string; endTime?: string };
    const dates = normalizeBookingDates(
      {
        start: body.start,
        end: body.end,
        startTime: body.startTime || existingDates.startTime,
        endTime: body.endTime || existingDates.endTime,
        timeZone: existingDates.timeZone || 'America/Winnipeg',
      },
      existingDates.timeZone || 'America/Winnipeg',
    );
    if (!dates) throw new BadRequestException('start and end are required');
    booking.bookingDates = dates as unknown as Record<string, unknown>;
    // A charge or a hold already happened. Keep the saved quote so the receipt
    // stays on the Stripe amount. The QA seed rebuilds those trips instead.
    if (!booking.stripePaymentIntentId) {
      const aligned = alignPricingToSpan(
        booking.pricing as Record<string, unknown>,
        dates.start,
        dates.end,
      );
      if (aligned) {
        const savedRate = Number((booking.pricing as { serviceFeeRate?: number } | null)?.serviceFeeRate);
        booking.pricing = {
          ...aligned,
          ...hostEarningsPricingFields(
            aligned,
            Number.isFinite(savedRate) ? { rate: savedRate } : {},
          ),
        };
      }
    }
    const life = { ...(booking.lifecycle ?? {}) } as Record<string, unknown>;
    if (body.letter) life.qaLetter = String(body.letter).slice(0, 4);
    const paidAt = Number(body.paidAt);
    if (Number.isFinite(paidAt) && paidAt > 0) life.paymentCapturedAt = paidAt;
    const pickedUpAt = Number(body.pickedUpAt);
    if (Number.isFinite(pickedUpAt) && pickedUpAt > 0) {
      const readings = (life.guestCheckInReadings && typeof life.guestCheckInReadings === 'object'
        ? life.guestCheckInReadings
        : {}) as Record<string, unknown>;
      life.guestCheckInReadings = { ...readings, at: pickedUpAt };
      life.tripStartedAt = pickedUpAt;
    }
    const returnedAt = Number(body.returnedAt);
    if (Number.isFinite(returnedAt) && returnedAt > 0) {
      const readings = (life.guestReturnReadings && typeof life.guestReturnReadings === 'object'
        ? life.guestReturnReadings
        : {}) as Record<string, unknown>;
      life.guestReturnReadings = { ...readings, at: returnedAt };
      life.hostCheckoutTripEndedAt = returnedAt;
    }
    if (body.checkInDone) {
      life.hostCheckedInAt = Number(body.pickedUpAt) || Date.now();
      if (!Array.isArray(life.hostCheckInPhotos) || !(life.hostCheckInPhotos as unknown[]).length) {
        life.hostCheckInPhotos = [{ id: 'qa-check-in' }];
      }
    }
    if (booking.status === 'pending_host') {
      const clock = hostReplyClock(Date.now(), dates.start);
      Object.assign(life, clock);
      booking.replyDeadline = new Date(clock.hostReplyDeadline);
    }
    booking.lifecycle = life;
    await this.bookingsRepo.save(booking);
    const createdAt = Number(body.createdAt);
    if (Number.isFinite(createdAt) && createdAt > 0) {
      await this.bookingsRepo
        .createQueryBuilder()
        .update(BookingEntity)
        .set({ createdAt: new Date(createdAt) })
        .where('id = :id', { id: booking.id })
        .execute();
    }
    const fresh = await this.bookingsRepo.findOne({ where: { id: booking.id } });
    return presentBooking(fresh || booking, userId);
  }

  /** Pay any host payout parts that are due at the trip's current dates. */
  async qaSettlePayout(userId: string, id: string) {
    const booking = await this.qaBooking(userId, id);
    await this.settleHostTripPayout(booking);
    const fresh = await this.bookingsRepo.findOne({ where: { id } });
    return presentBooking(fresh || booking, userId);
  }

  /** Expire one pending QA request and release the card authorisation. */
  async qaExpireReply(userId: string, id: string) {
    const booking = await this.qaBooking(userId, id);
    if (booking.status !== 'pending_host') {
      throw new BadRequestException('This request is not waiting for the host');
    }
    booking.replyDeadline = new Date(Date.now() - 60_000);
    await this.bookingsRepo.save(booking);
    await this.expireDueReplies(new Date(), booking.id);
    const fresh = await this.bookingsRepo.findOne({ where: { id } });
    if (!fresh) throw new NotFoundException('Booking not found');
    return presentBooking(fresh, userId);
  }

  /**
   * Delete one QA trip and release its test-mode charge or hold.
   * The seed then creates a new trip at the correct day count.
   */
  async qaDiscardBooking(userId: string, id: string) {
    const booking = await this.qaBooking(userId, id);
    const release = async (paymentIntentId: string) => {
      try {
        await this.payments.refundBookingPayment(paymentIntentId, 'QA trip rebuilt');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (/already been refunded|has been refunded|already refunded|canceled|cancelled/i.test(message)) return;
        throw new BadRequestException('Could not release the test charge');
      }
    };
    if (booking.stripePaymentIntentId && this.payments.isConfigured()) {
      await release(booking.stripePaymentIntentId);
    }
    const extensions = await this.extensionsRepo.find({ where: { bookingId: id } });
    for (const ext of extensions) {
      if (!ext.stripePaymentIntentId || ext.status !== 'pending' || !this.payments.isConfigured()) continue;
      await release(ext.stripePaymentIntentId);
    }
    const tables = [
      'auto_message_sends',
      'sms_outbox',
      'notification_dispatch_log',
      'notification_dispatch_claim',
      'in_app_notifications',
    ];
    for (const table of tables) {
      await this.dataSource.query(`DELETE FROM ${table} WHERE booking_id = $1`, [id]).catch(() => undefined);
    }
    await this.dataSource.query(`UPDATE support_cases SET booking_id = NULL WHERE booking_id = $1`, [id]).catch(() => undefined);
    await this.dataSource.query(`UPDATE credit_ledger SET booking_id = NULL WHERE booking_id = $1`, [id]).catch(() => undefined);
    await this.bookingsRepo.delete({ id });
    return { ok: true };
  }

  /**
   * Saved day counts that disagree with the booked pickup and return.
   * Approved extensions move the booked return. Check-out time is not used.
   */
  async qaDayMismatches() {
    const rows = await this.bookingsRepo.find({ relations: ['guest', 'host'] });
    const extensions = await this.extensionsRepo.find();
    const byBooking = new Map<string, typeof extensions>();
    for (const ext of extensions) {
      const list = byBooking.get(ext.bookingId) || [];
      list.push(ext);
      byBooking.set(ext.bookingId, list);
    }
    const mismatches: Array<{
      id: string;
      status: string;
      createdAt: Date;
      savedDays: number;
      billedDays: number;
      pickup: string;
      returnAt: string;
      datesChanged: string;
      endTime: string | null;
      compared: 'booked';
      checkoutAt: number | null;
      extraHostQuoted: number | null;
      extraHostPaid: number | null;
      extraHostStatus: string | null;
      guestQa: boolean;
      hostQa: boolean;
      guest: string;
      host: string;
      extension: {
        extraDays: number;
        totalDays: number;
        daysUpdated: boolean;
        grandUpdated: boolean;
        hostUpdated: boolean;
      } | null;
    }> = [];
    for (const row of rows) {
      const dates = (row.bookingDates ?? {}) as Record<string, unknown>;
      const snap = (row.listingSnapshot ?? {}) as { timeZone?: string; city?: string };
      const rowExts = byBooking.get(row.id) || [];
      const priced = pricingBillingDays(dates, rowExts, snap.timeZone);
      const saved = Math.round(Number((row.pricing as { tripDays?: number })?.tripDays) || 0);
      const live = priced.days;
      if (!saved || !live || saved === live) continue;
      const guestQa = qaAccountEmail(row.guest?.email || '') != null;
      const hostQa = qaAccountEmail(row.host?.email || '') != null;
      const pricing = (row.pricing ?? {}) as Record<string, unknown>;
      const life = (row.lifecycle ?? {}) as {
        hostCheckoutTripEndedAt?: number;
        guestReturnReadings?: { at?: number };
      };
      const checkoutAt = Number(life.hostCheckoutTripEndedAt) || Number(life.guestReturnReadings?.at) || null;
      const approved = (byBooking.get(row.id) || []).filter((ext) => ext.status === 'approved');
      const ext = approved.sort((a, b) => Number(b.newEndMs) - Number(a.newEndMs))[0];
      const extPricing = (ext?.pricing ?? {}) as Record<string, unknown>;
      const totalDays = Math.round(Number(extPricing.totalTripDays) || 0);
      const extraHost = Number(extPricing.hostReceiveTotal) || 0;
      const bookingHost = Number(pricing.hostReceiveTotal) || 0;
      const label = (ms: number) =>
        Number.isFinite(ms)
          ? `${formatZonedDateShort(ms, 'America/Winnipeg')} ${formatZonedClock(ms, 'America/Winnipeg')}`
          : '';
      const reasons: string[] = [];
      if ((life as { qaLetter?: string }).qaLetter) reasons.push('seed');
      if (approved.length) reasons.push('extension');
      const paidCents = ext?.hostTransferId ? Number(ext.hostPayoutCents) || 0 : 0;
      mismatches.push({
        id: row.id,
        status: row.status,
        createdAt: row.createdAt,
        savedDays: saved,
        billedDays: live,
        pickup: label(priced.startMs),
        returnAt: label(priced.endMs),
        datesChanged: reasons.length ? reasons.join(', ') : 'no',
        endTime: typeof dates.endTime === 'string' ? dates.endTime : null,
        compared: 'booked',
        checkoutAt,
        extraHostQuoted: ext ? extraHost : null,
        extraHostPaid: ext ? paidCents / 100 : null,
        extraHostStatus: ext?.hostPayoutStatus || null,
        guestQa,
        hostQa,
        guest: guestQa ? 'qa' : (row.guest?.firstName || 'guest'),
        host: hostQa ? 'qa' : (row.host?.firstName || 'host'),
        extension: ext
          ? {
              extraDays: Math.round(Number(extPricing.tripDays) || 0),
              totalDays,
              daysUpdated: totalDays > 0 && saved === totalDays,
              grandUpdated: Number(pricing.extensionTotal) > 0,
              hostUpdated: totalDays > 0 && saved === totalDays && extraHost > 0 && bookingHost > extraHost,
            }
          : null,
      });
    }
    return { mismatches };
  }
}
