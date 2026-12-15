import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import Stripe from 'stripe';
import { Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  bookingsNeedingPaymentMethod,
  PAYMENT_METHOD_IN_USE,
  pickNewestOtherDefault,
  tripLabelForBooking,
  type BookingPmCheck,
} from './payment-method-rules';
import { cardDeclineMessage } from './card-decline';
import { PaymentAuthenticationRequiredException } from './authentication-required';
import { qaToolsAllowed } from '../auth/qa-account';
import {
  normalizeWalletType,
  walletChargeFailedMessage,
} from './wallet-labels';

/** How long after Stripe creates a card we still treat it as newly added. */
const NEW_CARD_WINDOW_MS = 30 * 60 * 1000;

export type BookingPaymentResult = {
  paymentIntentId: string;
  chargeId: string | null;
  amountCents: number;
  funding: string | null;
};

@Injectable()
export class PaymentsService {
  private readonly log = new Logger(PaymentsService.name);
  private stripe: Stripe | null;
  private readonly notifiedCards = new Map<string, number>();

  constructor(
    private readonly config: ConfigService,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
    @InjectRepository(BookingEntity)
    private readonly bookingsRepo: Repository<BookingEntity>,
  ) {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    this.stripe = key ? new Stripe(key) : null;
  }

  isConfigured(): boolean {
    return !!this.stripe;
  }

  private async assertPaymentMethodOwnedByUser(
    userId: string,
    paymentMethodId: string,
  ): Promise<Stripe.PaymentMethod> {
    if (!this.stripe) {
      throw new BadRequestException('Payments not configured');
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeCustomerId) {
      throw new BadRequestException('Payment method not found');
    }
    const pm = await this.stripe.paymentMethods.retrieve(paymentMethodId);
    const customerId =
      typeof pm.customer === 'string' ? pm.customer : pm.customer?.id;
    if (customerId !== user.stripeCustomerId) {
      throw new BadRequestException('Payment method not found');
    }
    return pm;
  }

  private async ensureStripeCustomer(userId: string) {
    const user = await this.users.requireById(userId);
    if (!this.stripe) {
      return {
        customerId: 'mock_cus_' + userId.slice(0, 8),
      };
    }
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      const c = await this.stripe.customers.create({
        email: user.email,
        name: [user.firstName, user.lastName].filter(Boolean).join(' '),
      });
      customerId = c.id;
      await this.users.ensureStripeCustomerId(userId, customerId);
    }
    return { customerId };
  }

  async createSetupIntent(userId: string) {
    if (!this.stripe) {
      return {
        clientSecret: 'mock_setup_' + userId.slice(0, 8),
        customerId: 'mock_cus_' + userId.slice(0, 8),
      };
    }
    const { customerId } = await this.ensureStripeCustomer(userId);
    // Off-session so host accept / extension / after-trip can charge the saved
    // wallet (Apple Pay / Google Pay) without the guest present.
    const si = await this.stripe.setupIntents.create({
      customer: customerId,
      payment_method_types: ['card'],
      usage: 'off_session',
    });
    return { clientSecret: si.client_secret };
  }

  async createPaymentIntent(
    userId: string,
    body: {
      amountCents: number;
      currency?: string;
      metadata?: Record<string, string>;
    },
  ) {
    if (!this.stripe) {
      return {
        clientSecret: 'mock_pi_' + userId.slice(0, 8),
        paymentIntentId: 'mock_pi_' + userId.slice(0, 8),
      };
    }
    const amountCents = Math.round(Number(body.amountCents));
    if (!Number.isFinite(amountCents) || amountCents < 50) {
      throw new BadRequestException('amountCents must be at least 50');
    }
    const { customerId } = await this.ensureStripeCustomer(userId);
    const pi = await this.stripe.paymentIntents.create({
      amount: amountCents,
      currency: (body.currency || 'cad').toLowerCase(),
      customer: customerId,
      automatic_payment_methods: { enabled: true },
      metadata: {
        guestId: userId,
        ...(body.metadata || {}),
      },
    });
    return {
      clientSecret: pi.client_secret,
      paymentIntentId: pi.id,
    };
  }

  async listMethods(userId: string) {
    if (!this.stripe) {
      return [];
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeCustomerId) return [];
    const customer = await this.stripe.customers.retrieve(user.stripeCustomerId);
    const defaultPm =
      !customer.deleted && customer.invoice_settings?.default_payment_method
        ? typeof customer.invoice_settings.default_payment_method === 'string'
          ? customer.invoice_settings.default_payment_method
          : customer.invoice_settings.default_payment_method.id
        : null;
    const pms = await this.stripe.paymentMethods.list({
      customer: user.stripeCustomerId,
      type: 'card',
    });
    return pms.data.map((pm) => ({
      id: pm.id,
      type: 'card',
      brand: pm.card?.brand ?? 'card',
      last4: pm.card?.last4 ?? '0000',
      funding: pm.card?.funding ?? null,
      expMonth: pm.card?.exp_month ?? null,
      expYear: pm.card?.exp_year ?? null,
      isDefault: defaultPm ? pm.id === defaultPm : false,
      cardholderName: pm.billing_details?.name ?? null,
      country: pm.billing_details?.address?.country ?? null,
      postalCode: pm.billing_details?.address?.postal_code ?? null,
      walletType: normalizeWalletType(pm.card?.wallet?.type ?? null),
    }));
  }

  async updateMethodBilling(
    userId: string,
    paymentMethodId: string,
    body: {
      cardholderName?: string;
      country?: string;
      postalCode?: string;
    },
  ) {
    if (!this.stripe) {
      return { ok: true };
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeCustomerId) return { ok: false };

    const pm = await this.stripe.paymentMethods.retrieve(paymentMethodId);
    const customerId =
      typeof pm.customer === 'string' ? pm.customer : pm.customer?.id;
    if (customerId !== user.stripeCustomerId) {
      throw new BadRequestException('Payment method not found');
    }

    const name = body.cardholderName?.trim();
    const country = body.country?.trim().toUpperCase();
    const postalCode = body.postalCode?.trim();

    await this.stripe.paymentMethods.update(paymentMethodId, {
      billing_details: {
        ...(name ? { name } : {}),
        address: {
          ...(country ? { country } : {}),
          ...(postalCode ? { postal_code: postalCode } : {}),
        },
      },
    });
    return { ok: true };
  }

  async setDefaultPaymentMethod(userId: string, paymentMethodId: string) {
    if (!this.stripe) {
      return { ok: true };
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeCustomerId) return { ok: false };

    const pm = await this.assertPaymentMethodOwnedByUser(userId, paymentMethodId);

    await this.stripe.customers.update(user.stripeCustomerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });
    if (this.isFreshlyAdded(pm)) {
      this.notifyCardAdded(userId, paymentMethodId);
    }
    // walletType comes from Stripe card.wallet.type (not the client expressPaymentType).
    return {
      ok: true,
      walletType: normalizeWalletType(pm.card?.wallet?.type ?? null),
      brand: pm.card?.brand ?? 'card',
      last4: pm.card?.last4 ?? null,
    };
  }

  /** Cards are attached to Stripe from the client, so clients report the add. */
  async notifyPaymentMethodAdded(userId: string, paymentMethodId: string) {
    if (!this.stripe) {
      return { ok: true };
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeCustomerId) return { ok: false };

    await this.assertPaymentMethodOwnedByUser(userId, paymentMethodId);
    this.notifyCardAdded(userId, paymentMethodId);
    return { ok: true };
  }

  private isFreshlyAdded(pm: Stripe.PaymentMethod): boolean {
    return Date.now() - pm.created * 1000 < NEW_CARD_WINDOW_MS;
  }

  /** A single add can reach us twice (explicit report + set-default): email once. */
  private notifyCardAdded(userId: string, paymentMethodId: string): void {
    const now = Date.now();
    for (const [id, at] of this.notifiedCards) {
      if (now - at > NEW_CARD_WINDOW_MS) this.notifiedCards.delete(id);
    }
    if (this.notifiedCards.has(paymentMethodId)) return;
    this.notifiedCards.set(paymentMethodId, now);
    void this.stripe?.paymentMethods
      .retrieve(paymentMethodId)
      .then((pm) => {
        const brand = pm.card?.brand
          ? pm.card.brand.charAt(0).toUpperCase() + pm.card.brand.slice(1)
          : 'Card';
        const last4 = pm.card?.last4 ? ` •••• ${pm.card.last4}` : '';
        this.notifications.newPaymentMethod(userId, {
          brand: `${brand}${last4}`,
          createdAtMs: pm.created * 1000,
        });
      })
      .catch(() => {
        this.notifications.newPaymentMethod(userId);
      });
  }

  async deletePaymentMethod(userId: string, paymentMethodId: string) {
    if (!this.stripe) {
      return { ok: true };
    }
    const user = await this.users.requireById(userId);
    if (!user.stripeCustomerId) return { ok: false };

    const pm = await this.stripe.paymentMethods.retrieve(paymentMethodId);
    const customerId =
      typeof pm.customer === 'string' ? pm.customer : pm.customer?.id;
    if (customerId !== user.stripeCustomerId) {
      throw new BadRequestException('Payment method not found');
    }

    const guestBookings = await this.bookingsRepo.find({
      where: { guestUserId: userId },
      select: [
        'id',
        'status',
        'selectedPaymentMethod',
        'bookingDates',
        'listingSnapshot',
        'lifecycle',
      ],
    });
    const inUse = bookingsNeedingPaymentMethod(
      guestBookings as BookingPmCheck[],
      paymentMethodId,
    );
    if (inUse.length) {
      const brand = pm.card?.brand
        ? pm.card.brand.charAt(0).toUpperCase() + pm.card.brand.slice(1)
        : 'Card';
      const last4 = pm.card?.last4 ?? '????';
      throw new BadRequestException({
        code: PAYMENT_METHOD_IN_USE,
        message: 'This card is on a trip',
        paymentMethodId,
        brand,
        last4,
        bookings: inUse.map((b) => ({
          id: b.id,
          status: b.status,
          label: tripLabelForBooking(b),
          selectedPaymentMethod: b.selectedPaymentMethod,
        })),
      });
    }

    const customer = await this.stripe.customers.retrieve(user.stripeCustomerId);
    const currentDefault =
      !customer.deleted && customer.invoice_settings?.default_payment_method
        ? typeof customer.invoice_settings.default_payment_method === 'string'
          ? customer.invoice_settings.default_payment_method
          : customer.invoice_settings.default_payment_method.id
        : null;
    const wasDefault = currentDefault === paymentMethodId;

    const listed = await this.stripe.paymentMethods.list({
      customer: user.stripeCustomerId,
      type: 'card',
    });
    const nextDefault = pickNewestOtherDefault(
      listed.data.map((card) => ({
        id: card.id,
        brand: card.card?.brand ?? null,
        last4: card.card?.last4 ?? null,
        created: card.created,
      })),
      paymentMethodId,
    );

    await this.stripe.paymentMethods.detach(paymentMethodId);

    let newDefaultPaymentMethodId: string | null = null;
    let newDefaultBrand: string | null = null;
    let newDefaultLast4: string | null = null;
    if (wasDefault && nextDefault) {
      await this.stripe.customers.update(user.stripeCustomerId, {
        invoice_settings: { default_payment_method: nextDefault.id },
      });
      newDefaultPaymentMethodId = nextDefault.id;
      newDefaultBrand = nextDefault.brand
        ? nextDefault.brand.charAt(0).toUpperCase() + nextDefault.brand.slice(1)
        : 'Card';
      newDefaultLast4 = nextDefault.last4 ?? null;
    } else if (wasDefault && !nextDefault) {
      await this.stripe.customers.update(user.stripeCustomerId, {
        invoice_settings: { default_payment_method: '' },
      });
    }

    const removedBrand = pm.card?.brand
      ? pm.card.brand.charAt(0).toUpperCase() + pm.card.brand.slice(1)
      : 'Card';
    const removedLast4 = pm.card?.last4 ?? '';
    this.notifications.paymentMethodRemoved(userId, {
      brand: removedBrand,
      last4: removedLast4,
      newDefaultBrand,
      newDefaultLast4,
    });

    return {
      ok: true,
      wasDefault,
      newDefaultPaymentMethodId,
      newDefaultBrand,
      newDefaultLast4,
    };
  }

  /** Snapshot a Stripe PM for booking.selected_payment_method. */
  async paymentMethodSnapshot(userId: string, paymentMethodId: string) {
    const pm = await this.assertPaymentMethodOwnedByUser(userId, paymentMethodId);
    return {
      id: pm.id,
      type: 'card',
      brand: pm.card?.brand ?? 'card',
      last4: pm.card?.last4 ?? '0000',
      expMonth: pm.card?.exp_month ?? null,
      expYear: pm.card?.exp_year ?? null,
      funding: pm.card?.funding ?? null,
      cardholderName: pm.billing_details?.name ?? null,
      country: pm.billing_details?.address?.country ?? null,
      postalCode: pm.billing_details?.address?.postal_code ?? null,
      walletType: normalizeWalletType(pm.card?.wallet?.type ?? null),
    };
  }

  async chargeIdForPaymentIntent(paymentIntentId: string): Promise<string | null> {
    const pi = await this.retrievePaymentIntent(paymentIntentId);
    return this.chargeIdFromPi(pi);
  }

  private rethrowCard(err: unknown): never {
    const plain = cardDeclineMessage(err);
    if (plain) {
      const declined = new BadRequestException(plain);
      (declined as { cardDeclined?: boolean }).cardDeclined = true;
      throw declined;
    }
    throw err;
  }

  private chargeIdFromPi(pi: Stripe.PaymentIntent): string | null {
    const c = pi.latest_charge;
    if (!c) return null;
    return typeof c === 'string' ? c : c.id;
  }

  private walletTypeOf(pm: Stripe.PaymentMethod): 'apple_pay' | 'google_pay' | null {
    return normalizeWalletType(pm.card?.wallet?.type ?? null);
  }

  /** Saved wallets were set up for MIT — never confirm them on-session. */
  private confirmSessionOpts(opts: {
    walletType: 'apple_pay' | 'google_pay' | null;
    supportsAuthentication?: boolean;
  }):
    | { off_session: true }
    | { use_stripe_sdk: true; payment_method_types: ['card'] } {
    if (opts.walletType || !opts.supportsAuthentication) {
      return { off_session: true };
    }
    // Plain card + client can run 3DS: guest is on the page.
    return { use_stripe_sdk: true, payment_method_types: ['card'] };
  }

  private rethrowWalletOrCard(
    err: unknown,
    walletType: 'apple_pay' | 'google_pay' | null,
  ): never {
    if (walletType && this.isWalletAuthOrDecline(err)) {
      throw new BadRequestException(walletChargeFailedMessage(walletType));
    }
    this.rethrowCard(err);
  }

  private isWalletAuthOrDecline(err: unknown): boolean {
    const e = (err || {}) as {
      code?: string;
      type?: string;
      decline_code?: string;
      raw?: { code?: string; decline_code?: string; type?: string };
      message?: string;
    };
    const code = e.code || e.raw?.code || '';
    if (code === 'authentication_required') return true;
    if (cardDeclineMessage(err)) return true;
    const msg = String(e.message || '').toLowerCase();
    if (msg.includes('authentication') || msg.includes('declined')) return true;
    return false;
  }

  /**
   * Legacy parity: uncaptured hold on booking create.
   * Credit cards authorize $1; debit/prepaid authorize the full trip amount.
   * Apple Pay / Google Pay always confirm off_session (even if the client can do 3DS).
   */
  async createBookingPreauth(opts: {
    guestUserId: string;
    paymentMethodId: string;
    fullAmountCents: number;
    description: string;
    metadata?: Record<string, string>;
    /**
     * The client can run a bank verification step (3D Secure) and retry. When true and the
     * card needs it, throws PaymentAuthenticationRequiredException instead of failing.
     * Older clients don't send this and keep today's behaviour exactly.
     * Ignored for Apple Pay / Google Pay — those always confirm off_session.
     */
    supportsAuthentication?: boolean;
  }): Promise<BookingPaymentResult> {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    const fullAmountCents = Math.round(Number(opts.fullAmountCents));
    if (!Number.isFinite(fullAmountCents) || fullAmountCents < 50) {
      throw new BadRequestException('Invalid booking amount');
    }
    const pm = await this.stripe.paymentMethods.retrieve(opts.paymentMethodId);
    const walletType = this.walletTypeOf(pm);
    const funding = pm.card?.funding ?? null;
    const holdCents = funding === 'credit' ? 100 : fullAmountCents;
    const { customerId } = await this.ensureStripeCustomer(opts.guestUserId);
    // Stripe declines 0002 when it is attached, so the one-off QA attempt uses
    // the unattached test card and must not be tied to the customer first.
    const unattachedDecline =
      qaToolsAllowed(this.config.get<string>('PUBLIC_BASE_URL')) &&
      !pm.customer &&
      pm.card?.last4 === '0002';
    const session = this.confirmSessionOpts({
      walletType,
      supportsAuthentication: opts.supportsAuthentication,
    });

    let pi: Stripe.PaymentIntent;
    try {
      pi = await this.stripe.paymentIntents.create({
        amount: holdCents,
        currency: 'cad',
        ...(unattachedDecline ? {} : { customer: customerId }),
        payment_method: opts.paymentMethodId,
        capture_method: 'manual',
        confirm: true,
        ...session,
        description: opts.description,
        metadata: {
          guestId: opts.guestUserId,
          purpose: 'booking_preauth',
          fullAmountCents: String(fullAmountCents),
          funding: funding ?? '',
          ...(opts.metadata || {}),
        },
      });
    } catch (err) {
      this.rethrowWalletOrCard(err, walletType);
    }

    if (walletType && pi.status === 'requires_action') {
      // Never hand a saved wallet back for on-session 3DS.
      throw new BadRequestException(walletChargeFailedMessage(walletType));
    }

    if (
      !walletType &&
      opts.supportsAuthentication &&
      pi.status === 'requires_action' &&
      pi.client_secret
    ) {
      throw new PaymentAuthenticationRequiredException(pi.client_secret, pi.id);
    }

    if (pi.status !== 'requires_capture' && pi.status !== 'succeeded') {
      this.log.error(`Preauth unexpected status=${pi.status} pi=${pi.id}`);
      if (walletType) {
        throw new BadRequestException(walletChargeFailedMessage(walletType));
      }
      throw new BadRequestException('Could not authorize payment method');
    }

    return {
      paymentIntentId: pi.id,
      chargeId: this.chargeIdFromPi(pi),
      amountCents: holdCents,
      funding,
    };
  }

  /**
   * The retry after a bank verification: the guest authenticated the hold we created, so it is
   * now `requires_capture`. Check it is theirs, is a booking hold, and matches this booking.
   */
  async verifyAuthorizedPreauth(
    paymentIntentId: string,
    guestUserId: string,
    fullAmountCents: number,
  ): Promise<BookingPaymentResult> {
    const pi = await this.retrievePaymentIntent(paymentIntentId);
    if (pi.metadata?.purpose !== 'booking_preauth' || pi.metadata?.guestId !== guestUserId) {
      throw new BadRequestException('Invalid payment');
    }
    if (pi.status !== 'requires_capture') {
      throw new BadRequestException('Payment not completed');
    }
    if (Number(pi.metadata?.fullAmountCents) !== fullAmountCents) {
      throw new BadRequestException('Payment amount mismatch');
    }
    const funding = pi.metadata?.funding || null;
    const expectedHold = funding === 'credit' ? 100 : fullAmountCents;
    if (pi.amount !== expectedHold) {
      throw new BadRequestException('Payment amount mismatch');
    }
    return {
      paymentIntentId: pi.id,
      chargeId: this.chargeIdFromPi(pi),
      amountCents: pi.amount,
      funding,
    };
  }

  /**
   * Extension request: hold the full extra amount. Captured only if the host approves.
   */
  async createExtensionHold(opts: {
    guestUserId: string;
    paymentMethodId: string;
    amountCents: number;
    description: string;
    metadata?: Record<string, string>;
    idempotencyKey?: string;
    /** Same contract as createBookingPreauth: a 402 with the client secret instead of failing.
     * Ignored for Apple Pay / Google Pay — those always confirm off_session. */
    supportsAuthentication?: boolean;
  }): Promise<BookingPaymentResult> {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    const amountCents = Math.round(Number(opts.amountCents));
    if (!Number.isFinite(amountCents) || amountCents < 50) {
      throw new BadRequestException('Invalid extension amount');
    }
    const pm = await this.stripe.paymentMethods.retrieve(opts.paymentMethodId);
    const walletType = this.walletTypeOf(pm);
    const { customerId } = await this.ensureStripeCustomer(opts.guestUserId);
    const bookingId = opts.metadata?.bookingId;
    const baseKey =
      opts.idempotencyKey ||
      (bookingId
        ? `${bookingId}_extension_hold_${opts.paymentMethodId}`
        : undefined);
    const session = this.confirmSessionOpts({
      walletType,
      supportsAuthentication: opts.supportsAuthentication,
    });
    // Stripe rejects a reused key with different parameters, so the on-page hold gets its own.
    const useOnSessionAuth = 'use_stripe_sdk' in session;
    const idempotencyKey =
      baseKey && useOnSessionAuth ? `${baseKey}_auth` : baseKey;
    let pi: Stripe.PaymentIntent;
    try {
      pi = await this.stripe.paymentIntents.create(
        {
          amount: amountCents,
          currency: 'cad',
          customer: customerId,
          payment_method: opts.paymentMethodId,
          capture_method: 'manual',
          confirm: true,
          ...session,
          description: opts.description,
          metadata: {
            guestId: opts.guestUserId,
            purpose: 'extension_hold',
            ...(opts.metadata || {}),
          },
        },
        idempotencyKey ? { idempotencyKey } : undefined,
      );
    } catch (err) {
      this.rethrowWalletOrCard(err, walletType);
    }
    if (walletType && pi.status === 'requires_action') {
      throw new BadRequestException(walletChargeFailedMessage(walletType));
    }
    if (
      !walletType &&
      opts.supportsAuthentication &&
      pi.status === 'requires_action' &&
      pi.client_secret
    ) {
      throw new PaymentAuthenticationRequiredException(pi.client_secret, pi.id);
    }
    if (pi.status !== 'requires_capture' && pi.status !== 'succeeded') {
      this.log.error(`Extension hold unexpected status=${pi.status} pi=${pi.id}`);
      if (walletType) {
        throw new BadRequestException(walletChargeFailedMessage(walletType));
      }
      throw new BadRequestException('Could not hold the card for this extension');
    }
    return {
      paymentIntentId: pi.id,
      chargeId: this.chargeIdFromPi(pi),
      amountCents,
      funding: null,
    };
  }

  /** The retry after a bank verification on an extension hold. */
  async verifyAuthorizedExtensionHold(
    paymentIntentId: string,
    guestUserId: string,
    bookingId: string,
    amountCents: number,
  ): Promise<BookingPaymentResult> {
    const pi = await this.retrievePaymentIntent(paymentIntentId);
    if (
      pi.metadata?.purpose !== 'extension_hold' ||
      pi.metadata?.guestId !== guestUserId ||
      pi.metadata?.bookingId !== bookingId
    ) {
      throw new BadRequestException('Invalid payment');
    }
    if (pi.status !== 'requires_capture' && pi.status !== 'succeeded') {
      throw new BadRequestException('Payment not completed');
    }
    if (pi.amount !== Math.round(amountCents)) {
      throw new BadRequestException('Payment amount mismatch');
    }
    return {
      paymentIntentId: pi.id,
      chargeId: this.chargeIdFromPi(pi),
      amountCents: pi.amount,
      funding: null,
    };
  }

  /** Capture an extension hold. A hold that already settled is left as-is. */
  async captureManualHold(
    paymentIntentId: string,
    description?: string,
  ): Promise<BookingPaymentResult> {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    const pi = await this.stripe.paymentIntents.retrieve(paymentIntentId);
    if (description?.trim() && pi.status === 'requires_capture') {
      await this.stripe.paymentIntents.update(pi.id, { description: description.trim() });
    }
    if (pi.status === 'requires_capture') {
      const captured = await this.stripe.paymentIntents.capture(pi.id);
      return {
        paymentIntentId: captured.id,
        chargeId: this.chargeIdFromPi(captured),
        amountCents: captured.amount_received || captured.amount,
        funding: null,
      };
    }
    if (pi.status === 'succeeded') {
      return {
        paymentIntentId: pi.id,
        chargeId: this.chargeIdFromPi(pi),
        amountCents: pi.amount_received || pi.amount,
        funding: null,
      };
    }
    throw new BadRequestException(`Cannot capture payment in status ${pi.status}`);
  }

  /**
   * Legacy parity on host approve:
   * - credit: refund/cancel $1 hold, then charge full amount
   * - debit: capture the existing hold
   *
   * Never refund an already-kept booking_capture and create another (F542: three
   * capture PIs, booking pointed at a duplicate that Stripe refunded). Reuse the
   * non-refunded capture when one already exists for this preauth.
   */
  async captureOrChargeBooking(opts: {
    paymentIntentId: string;
    fullAmountCents: number;
    description: string;
    paymentMethodId?: string | null;
  }): Promise<BookingPaymentResult> {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    const fullAmountCents = Math.round(Number(opts.fullAmountCents));
    const pi = await this.stripe.paymentIntents.retrieve(opts.paymentIntentId, {
      expand: ['payment_method', 'latest_charge'],
    });

    const funding =
      (typeof pi.payment_method === 'object' && pi.payment_method && 'card' in pi.payment_method
        ? pi.payment_method.card?.funding
        : null) ||
      pi.metadata?.funding ||
      null;

    const purpose = String(pi.metadata?.purpose || '');
    if (pi.status === 'succeeded' && purpose === 'booking_capture') {
      const kept = await this.keptCaptureResult(pi, funding);
      if (kept) return kept;
    }

    const existingCapture = await this.findKeptBookingCaptureForPreauth(pi.id, fullAmountCents);
    if (existingCapture) return existingCapture;

    if (funding === 'credit') {
      // Only cancel/refund a preauth (or other non-capture) hold — never a final capture.
      if (purpose !== 'booking_capture') {
        if (pi.status === 'requires_capture') {
          await this.stripe.paymentIntents.cancel(pi.id);
        } else if (pi.status === 'succeeded') {
          await this.stripe.refunds.create({ payment_intent: pi.id });
        }
      }

      const customerId =
        typeof pi.customer === 'string' ? pi.customer : pi.customer?.id || undefined;
      const paymentMethodId =
        opts.paymentMethodId ||
        (typeof pi.payment_method === 'string'
          ? pi.payment_method
          : pi.payment_method?.id) ||
        undefined;
      if (!customerId || !paymentMethodId) {
        throw new BadRequestException('Missing payment method for capture');
      }

      const idempotencyKey = `booking_capture_${pi.id}_${fullAmountCents}`;
      try {
        const charged = await this.stripe.paymentIntents.create(
          {
            amount: fullAmountCents,
            currency: 'cad',
            customer: customerId,
            payment_method: paymentMethodId,
            confirm: true,
            off_session: true,
            capture_method: 'automatic',
            description: opts.description,
            metadata: {
              ...(pi.metadata || {}),
              purpose: 'booking_capture',
              replacedPreauth: pi.id,
            },
          },
          { idempotencyKey },
        );
        if (charged.status !== 'succeeded') {
          throw new BadRequestException('Could not charge payment method');
        }
        return {
          paymentIntentId: charged.id,
          chargeId: this.chargeIdFromPi(charged),
          amountCents: fullAmountCents,
          funding,
        };
      } catch (err) {
        // Same idempotency key with different params (or a race) — never leave accept
        // with no charge when a kept capture already exists for this preauth.
        const reused = await this.findKeptBookingCaptureForPreauth(pi.id, fullAmountCents);
        if (reused) return reused;
        const message = err instanceof Error ? err.message : String(err);
        if (/idempoten/i.test(message)) {
          throw new BadRequestException(
            'A booking charge already exists for this hold but could not be reused. Try again or contact support.',
          );
        }
        throw err;
      }
    }

    if (pi.status === 'requires_capture') {
      if (opts.description?.trim()) {
        await this.stripe.paymentIntents.update(pi.id, {
          description: opts.description.trim(),
        });
      }
      const captured = await this.stripe.paymentIntents.capture(pi.id);
      return {
        paymentIntentId: captured.id,
        chargeId: this.chargeIdFromPi(captured),
        amountCents: captured.amount_received || captured.amount,
        funding,
      };
    }
    if (pi.status === 'succeeded') {
      return {
        paymentIntentId: pi.id,
        chargeId: this.chargeIdFromPi(pi),
        amountCents: pi.amount_received || pi.amount,
        funding,
      };
    }
    throw new BadRequestException(`Cannot capture payment in status ${pi.status}`);
  }

  /** Return a succeeded booking_capture that still has funds (not fully refunded). */
  private async keptCaptureResult(
    pi: Stripe.PaymentIntent,
    funding: string | null,
  ): Promise<BookingPaymentResult | null> {
    const charge =
      typeof pi.latest_charge === 'object' && pi.latest_charge && !('deleted' in pi.latest_charge)
        ? pi.latest_charge
        : pi.latest_charge
          ? await this.stripe!.charges.retrieve(String(pi.latest_charge))
          : null;
    if (!charge) return null;
    if (charge.refunded || (charge.amount_refunded || 0) >= (charge.amount || 0)) {
      return null;
    }
    return {
      paymentIntentId: pi.id,
      chargeId: charge.id,
      amountCents: pi.amount_received || pi.amount,
      funding,
    };
  }

  /**
   * If a prior captureOrChargeBooking already created a kept booking_capture for
   * this preauth, reuse it instead of charging again (idempotent retries / double accept).
   * Stripe Search is eventually consistent, so fall back to a customer list scan.
   */
  private async findKeptBookingCaptureForPreauth(
    preauthId: string,
    fullAmountCents: number,
  ): Promise<BookingPaymentResult | null> {
    if (!this.stripe || !preauthId?.trim()) return null;
    const id = preauthId.trim();
    const candidates: Stripe.PaymentIntent[] = [];
    try {
      const found = await this.stripe.paymentIntents.search({
        query: `metadata["replacedPreauth"]:"${id}" AND metadata["purpose"]:"booking_capture"`,
        limit: 20,
      });
      candidates.push(...found.data);
    } catch (err) {
      this.log.warn(
        `findKeptBookingCaptureForPreauth search failed: ${err instanceof Error ? err.message : err}`,
      );
    }
    if (!candidates.length) {
      try {
        const preauth = await this.stripe.paymentIntents.retrieve(id);
        const customerId =
          typeof preauth.customer === 'string' ? preauth.customer : preauth.customer?.id;
        if (customerId) {
          const listed = await this.stripe.paymentIntents.list({
            customer: customerId,
            limit: 30,
          });
          for (const row of listed.data) {
            if (
              row.metadata?.purpose === 'booking_capture' &&
              row.metadata?.replacedPreauth === id
            ) {
              candidates.push(row);
            }
          }
        }
      } catch (err) {
        this.log.warn(
          `findKeptBookingCaptureForPreauth list failed: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    const matches = candidates
      .filter((row) => row.status === 'succeeded' && row.amount === fullAmountCents)
      .sort((a, b) => a.created - b.created);
    for (const row of matches) {
      const kept = await this.keptCaptureResult(row, row.metadata?.funding || null);
      if (kept) return kept;
    }
    return null;
  }

  async updatePaymentIntentDescription(
    paymentIntentId: string,
    description: string,
  ): Promise<void> {
    if (!this.stripe || !paymentIntentId?.trim() || !description?.trim()) return;
    await this.stripe.paymentIntents.update(paymentIntentId.trim(), {
      description: description.trim(),
    });
  }

  /**
   * Host decline / cancel — release hold or refund captured charge.
   * Returns the Stripe refund id when a refund object was created.
   */
  async refundBookingPayment(
    paymentIntentId: string,
    description?: string,
    amountCents?: number,
  ): Promise<{ refundId: string | null }> {
    if (!this.stripe || !paymentIntentId) return { refundId: null };
    try {
      const pi = await this.stripe.paymentIntents.retrieve(paymentIntentId);
      if (description) {
        await this.stripe.paymentIntents.update(paymentIntentId, { description });
      }
      if (pi.status === 'requires_capture') {
        await this.stripe.paymentIntents.cancel(paymentIntentId);
        return { refundId: null };
      }
      if (pi.status === 'succeeded') {
        const refund = await this.stripe.refunds.create({
          payment_intent: paymentIntentId,
          ...(amountCents && amountCents > 0 ? { amount: Math.round(amountCents) } : {}),
        });
        return { refundId: refund.id ?? null };
      }
      return { refundId: null };
    } catch (err) {
      this.log.error(
        `Refund/cancel failed for ${paymentIntentId}`,
        err instanceof Error ? err.message : err,
      );
      throw err;
    }
  }

  /** Real Stripe default (`invoice_settings`), not newest-by-list. */
  /** The guest's default saved card, or null when they have none. */
  async defaultCardForGuest(userId: string): Promise<string | null> {
    if (!this.stripe) return null;
    const { customerId } = await this.ensureStripeCustomer(userId);
    return this.defaultCardId(customerId);
  }

  async defaultCardId(customerId: string): Promise<string | null> {
    if (!this.stripe || !customerId) return null;
    const customer = await this.stripe.customers.retrieve(customerId);
    if (!customer.deleted && customer.invoice_settings?.default_payment_method) {
      const d = customer.invoice_settings.default_payment_method;
      return typeof d === 'string' ? d : d.id;
    }
    const methods = await this.stripe.paymentMethods.list({
      customer: customerId,
      type: 'card',
    });
    if (!methods.data.length) return null;
    const sorted = [...methods.data].sort((a, b) => b.created - a.created);
    return sorted[0]?.id ?? null;
  }

  async capturePayment(paymentIntentId: string, amountCents: number, description?: string): Promise<BookingPaymentResult> {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured');
    if (description?.trim()) {
      await this.stripe.paymentIntents.update(paymentIntentId, { description: description.trim() });
    }
    const captured = await this.stripe.paymentIntents.capture(paymentIntentId, {
      amount_to_capture: Math.round(amountCents),
    });
    return {
      paymentIntentId: captured.id,
      chargeId: this.chargeIdFromPi(captured),
      amountCents: captured.amount_received || captured.amount,
      funding: null,
    };
  }

  async retrievePaymentIntent(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    return this.stripe.paymentIntents.retrieve(paymentIntentId);
  }

  /**
   * Transfer host earnings from the guest charge. Weekly parts and the final
   * part share that charge. The idempotency key stops a retry from paying twice.
   */
  async transferToHost(opts: {
    amountCents: number;
    connectAccountId: string;
    sourceChargeId: string;
    description?: string;
    bookingId?: string;
    idempotencyKey?: string;
    metadata?: Record<string, string>;
  }): Promise<Stripe.Transfer | null> {
    if (!this.stripe) return null;
    const amountCents = Math.round(Number(opts.amountCents));
    if (!Number.isFinite(amountCents) || amountCents < 1) {
      throw new BadRequestException('Invalid transfer amount');
    }
    if (!opts.connectAccountId?.trim() || !opts.sourceChargeId?.trim()) {
      throw new BadRequestException('Connect account and charge required for payout');
    }
    const metadata = {
      ...(opts.bookingId ? { bookingId: opts.bookingId } : {}),
      ...(opts.metadata || {}),
    };
    return this.stripe.transfers.create(
      {
        amount: amountCents,
        currency: 'cad',
        destination: opts.connectAccountId.trim(),
        source_transaction: opts.sourceChargeId.trim(),
        description: opts.description,
        metadata: Object.keys(metadata).length ? metadata : undefined,
      },
      opts.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : undefined,
    );
  }

  /** Immediate off-session charge, used for after-trip charges. */
  async chargeOffSession(opts: {
    guestUserId: string;
    paymentMethodId: string;
    amountCents: number;
    description: string;
    metadata?: Record<string, string>;
    idempotencyKey?: string;
  }): Promise<BookingPaymentResult> {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured');
    const amountCents = Math.round(Number(opts.amountCents));
    if (!Number.isFinite(amountCents) || amountCents < 50) {
      throw new BadRequestException('Invalid charge amount');
    }
    const { customerId } = await this.ensureStripeCustomer(opts.guestUserId);
    const bookingId = opts.metadata?.bookingId;
    const purpose = opts.metadata?.purpose || 'off_session';
    const idempotencyKey =
      opts.idempotencyKey ||
      (bookingId
        ? `${bookingId}_${purpose}_${opts.paymentMethodId}`
        : undefined);
    try {
      const pi = await this.stripe.paymentIntents.create(
        {
          amount: amountCents,
          currency: 'cad',
          customer: customerId,
          payment_method: opts.paymentMethodId,
          confirm: true,
          off_session: true,
          description: opts.description,
          metadata: { guestId: opts.guestUserId, ...(opts.metadata || {}) },
        },
        idempotencyKey ? { idempotencyKey } : undefined,
      );
      if (pi.status !== 'succeeded') {
        throw new BadRequestException('Could not charge the saved card');
      }
      return {
        paymentIntentId: pi.id,
        chargeId: this.chargeIdFromPi(pi),
        amountCents,
        funding: null,
      };
    } catch (err) {
      this.rethrowCard(err);
    }
  }

  async reverseTransfer(transferId: string, amountCents?: number): Promise<void> {
    if (!this.stripe || !transferId) return;
    await this.stripe.transfers.createReversal(transferId, {
      ...(amountCents && amountCents > 0 ? { amount: Math.round(amountCents) } : {}),
    });
  }

  /**
   * Bedev QA guest only. Visa 4242 is the default and Mastercard 4444 is saved.
   * 0341 attaches and declines when charged. 0002 declines on attach, so it is
   * returned unattached for a one-off booking attempt.
   */
  async ensureQaTestCards(userId: string): Promise<{
    visaId: string;
    mastercardId: string;
    declinedId: string;
    rawDeclinedId: string;
  }> {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured');
    const { customerId } = await this.ensureStripeCustomer(userId);
    const listed = await this.stripe.paymentMethods.list({ customer: customerId, type: 'card' });
    const byLast4 = (last4: string) => listed.data.find((pm) => pm.card?.last4 === last4)?.id;
    const attach = async (token: string) => {
      const pm = await this.stripe!.paymentMethods.create({ type: 'card', card: { token } });
      await this.stripe!.paymentMethods.attach(pm.id, { customer: customerId });
      return pm.id;
    };
    const visaId = byLast4('4242') || (await attach('tok_visa'));
    const mastercardId = byLast4('4444') || (await attach('tok_mastercard'));
    const declinedId = byLast4('0341') || (await attach('tok_chargeCustomerFail'));
    let rawDeclinedId = '';
    try {
      const pm = await this.stripe.paymentMethods.create({
        type: 'card',
        card: { token: 'tok_chargeDeclined' },
      });
      rawDeclinedId = pm.id;
    } catch (err) {
      this.log.warn(`QA 0002 card was not created: ${(err as Error).message}`);
    }
    await this.stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: visaId },
    });
    return { visaId, mastercardId, declinedId, rawDeclinedId };
  }

  /** Bedev QA only. Points the guest's Stripe default at one of their saved cards. */
  async setQaDefaultCard(userId: string, paymentMethodId: string): Promise<void> {
    if (!this.stripe) throw new BadRequestException('Stripe is not configured');
    const { customerId } = await this.ensureStripeCustomer(userId);
    await this.assertPaymentMethodOwnedByUser(userId, paymentMethodId);
    await this.stripe.customers.update(customerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });
  }
}
