import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { diskStorage } from 'multer';
import { mkdirSync, statSync, unlinkSync } from 'fs';
import { uploadsSubdir } from '../common/uploads-path';
import { BookingStatus } from '../entities/booking.entity';
import { tripCompletionRulesEnabled } from '../common/runtime-env';
import {
  PHOTO_KINDS,
  safeUploadFilename,
  uploadFileFilter,
  verifyStoredUpload,
} from '../common/upload-security';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { BookingsService, QuoteInput } from './bookings.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ListingEntity } from '../entities/listing.entity';

const CONDITION_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);
const MAX_CONDITION_IMAGE_BYTES = 10 * 1024 * 1024;

function unlinkQuiet(path: string | undefined) {
  if (!path) return;
  try {
    unlinkSync(path);
  } catch {
    /* ignore */
  }
}

function statSize(path: string) {
  try {
    return statSync(path).size;
  } catch {
    return 0;
  }
}

@ApiTags('bookings')
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    @InjectRepository(ListingEntity)
    private readonly listingsRepo: Repository<ListingEntity>,
    private readonly config: ConfigService,
  ) {}

  /** Public: pricing math only needs listing + dates (no PII). */
  @Post('quote')
  async quote(@Body() body: QuoteInput) {
    const listing = await this.listingsRepo.findOne({
      where: { id: body.listingId },
      relations: ['host'],
    });
    if (!listing?.published || !listing.active) {
      throw new NotFoundException('Listing not found');
    }
    const hostRate = (listing.host as { hostServiceFeeRate?: number | null } | undefined)
      ?.hostServiceFeeRate;
    return this.bookings.quote(listing, {
      ...body,
      serviceFeeRate: body.serviceFeeRate ?? hostRate,
    });
  }

  @Post()
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async create(
    @ReqUser() user: UserEntity,
    @Body() body: Record<string, unknown>,
    @Headers('idempotency-key') idem?: string,
  ) {
    return this.bookings.createBooking(user.id, body, idem);
  }

  /** Checkout: would these dates extend a trip the guest still has? Read-only. */
  @Post('auto-extend/preview')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async autoExtendPreview(@ReqUser() user: UserEntity, @Body() body: Record<string, unknown>) {
    return this.bookings.previewAutoExtend(user.id, body);
  }

  @Get()
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async list(
    @ReqUser() user: UserEntity,
    @Query('role') role: 'guest' | 'host',
    @Query('status') status?: string,
  ) {
    const r = role === 'host' ? 'host' : 'guest';
    return this.bookings.listForUser(user.id, r, status);
  }

  @Get(':id')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async one(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.getOne(user.id, id);
  }

  @Get(':id/cancel-preview')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async cancelPreview(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.cancelPreview(user.id, id);
  }

  @Post(':id/cancel')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async cancel(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { cancelReason?: string },
  ) {
    return this.bookings.cancel(user.id, id, body?.cancelReason);
  }

  /** Move a trip to another saved card (after-trip charges / extensions). */
  @Patch(':id/payment-method')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async updatePaymentMethod(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { paymentMethodId?: string },
  ) {
    if (!body?.paymentMethodId?.trim()) {
      throw new BadRequestException('paymentMethodId is required');
    }
    return this.bookings.updateBookingPaymentMethod(user.id, id, body.paymentMethodId.trim());
  }

  @Post(':id/accept')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async accept(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.acceptHost(user.id, id);
  }

  @Post(':id/dev-finish')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async devFinish(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.devFinish(user.id, id);
  }

  @Post(':id/decline')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async decline(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { reason?: string },
  ) {
    return this.bookings.declineHost(user.id, id, body?.reason);
  }

  @Post(':id/checkin/start')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async checkinStart(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.transitionStatus(user.id, id, 'checkin_pending', [
      'confirmed',
    ]);
  }

  @Post(':id/trip/start')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async tripStart(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.transitionStatus(user.id, id, 'active', [
      'checkin_pending',
    ]);
  }

  @Get(':id/after-trip-charges/preview')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  previewAfterTripCharges(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.previewAfterTripCharges(user.id, id);
  }

  @Post(':id/after-trip-charges/quote')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  quoteAfterTripCharges(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { items?: Array<{ type: 'extra_km' | 'fuel' | 'cleaning' | 'smoking' | 'late' | 'improper_return'; photoUris?: string[]; amountCents?: number; note?: string }> },
  ) {
    return this.bookings.quoteAfterTripCharges(user.id, id, body.items ?? []);
  }

  @Post(':id/no-show')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  markNoShow(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.markGuestNoShow(user.id, id);
  }

  @Post(':id/after-trip-charges')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  submitAfterTripCharges(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { items?: Array<{ type: 'extra_km' | 'fuel' | 'cleaning' | 'smoking' | 'late' | 'improper_return'; photoUris?: string[]; amountCents?: number; note?: string }> },
  ) {
    return this.bookings.submitAfterTripCharges(user.id, id, body.items ?? []);
  }

  @Post(':id/breakdown-hold')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  reportBreakdown(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { caseId?: string | null },
  ) {
    return this.bookings.reportBreakdown(user.id, id, body?.caseId);
  }

  @Post(':id/reports')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  submitReport(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { issues?: string[]; note?: string; photoUris?: string[] },
  ) {
    return this.bookings.submitReport(user.id, id, body);
  }

  @Post(':id/after-trip-charges/help')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  afterTripHelp(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.requestAfterTripHelp(user.id, id);
  }

  @Post(':id/checkout/start')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async checkoutStart(@ReqUser() user: UserEntity, @Param('id') id: string) {
    return this.bookings.transitionStatus(user.id, id, 'checkout_pending', [
      'active',
      'extended',
      'extension_declined',
      'extension_pending',
    ]);
  }

  @Post(':id/complete')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async complete(@ReqUser() user: UserEntity, @Param('id') id: string) {
    // With TRIP_COMPLETION_RULES on, completing is for a returned trip
    // (checkout_pending) or, for the host, a started one; the service checks who
    // is asking. The host's payout is held until the guest returns the ride or
    // the booked end passes.
    const allowedFrom: BookingStatus[] = tripCompletionRulesEnabled()
      ? ['checkout_pending', 'active', 'extended', 'extension_declined']
      : ['checkout_pending', 'active', 'extended', 'extension_declined', 'checkin_pending'];
    return this.bookings.transitionStatus(user.id, id, 'completed', allowedFrom);
  }

  @Post(':id/lifecycle')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async patchLifecycle(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.bookings.patchLifecycle(user.id, id, body ?? {});
  }

  @Post(':id/agreement/sign')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async agreementSign(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { name?: string; signature?: string },
  ) {
    return this.bookings.signAgreement(user.id, id, body ?? {});
  }

  @Post(':id/readings')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async readings(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { phase?: string; odometerKm?: number; fuel?: string; photoCount?: number },
  ) {
    return this.bookings.saveReadings(user.id, id, body ?? {});
  }

  @Post(':id/condition-photos/file')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, cb) => {
          const dir = uploadsSubdir('condition');
          mkdirSync(dir, { recursive: true });
          cb(null, dir);
        },
        filename: safeUploadFilename(PHOTO_KINDS),
      }),
      limits: { fileSize: MAX_CONDITION_IMAGE_BYTES },
      fileFilter: uploadFileFilter(
        PHOTO_KINDS,
        'Only JPEG, PNG, WebP, or HEIC photos are allowed.',
      ),
    }),
  )
  async conditionPhotoFile(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('Choose a photo to upload.');
    }
    const onDisk = file.path ? statSize(file.path) : 0;
    if (!file.size || onDisk < 32) {
      unlinkQuiet(file.path);
      throw new BadRequestException('The photo did not save. Take it again.');
    }
    if (file.size > MAX_CONDITION_IMAGE_BYTES || onDisk > MAX_CONDITION_IMAGE_BYTES) {
      unlinkQuiet(file.path);
      throw new BadRequestException('Photo must be under 10 MB.');
    }
    verifyStoredUpload(file, PHOTO_KINDS, 'Only JPEG, PNG, WebP, or HEIC photos are allowed.');
    try {
      await this.bookings.getOne(user.id, id);
    } catch (err) {
      unlinkQuiet(file.path);
      throw err;
    }
    const base =
      this.config.get<string>('PUBLIC_BASE_URL') ||
      `http://127.0.0.1:${Number(process.env.PORT) || 8080}`;
    return {
      uri: `${base.replace(/\/$/, '')}/v1/uploads/condition/${file.filename}`,
    };
  }

  @Post(':id/condition-photos')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async conditionPhotos(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { phase?: string; uris: string[] },
  ) {
    return this.bookings.addConditionPhotos(
      user.id,
      id,
      body.phase ?? 'pre',
      body.uris ?? [],
    );
  }

  @Post(':id/reviews')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async reviews(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { rating: number; text?: string; role: 'guest' | 'host'; compliments?: string[]; privateNote?: string },
  ) {
    return this.bookings.submitReview(user.id, id, body);
  }

  @Post(':id/extension/quote')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async extensionQuote(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { newEndMs?: number; newEnd?: number },
  ) {
    return this.bookings.quoteExtension(
      user.id,
      id,
      Number(body.newEndMs ?? body.newEnd),
    );
  }

  @Post(':id/extension')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async requestExtension(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body()
    body: {
      newEndMs?: number;
      newEnd?: number;
      stripePaymentIntentId?: string;
      guestMessage?: string;
      supportsAuthentication?: boolean;
    },
    @Headers('idempotency-key') idem?: string,
  ) {
    return this.bookings.requestExtension(user.id, id, body, idem);
  }

  @Post(':id/extension/respond')
  @UseGuards(AuthGuard('jwt'))
  @ApiBearerAuth()
  async respondExtension(
    @ReqUser() user: UserEntity,
    @Param('id') id: string,
    @Body() body: { approved: boolean },
  ) {
    return this.bookings.respondExtension(user.id, id, Boolean(body.approved));
  }
}
