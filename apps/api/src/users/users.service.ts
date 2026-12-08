import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, LessThanOrEqual, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import Stripe from 'stripe';
import { compareBcryptPassword } from '../common/crypto.util';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';
import { CreditLedgerEntity } from '../entities/credit-ledger.entity';
import { ListingEntity } from '../entities/listing.entity';
import { FavoriteEntity } from '../entities/favorite.entity';
import { RefreshTokenEntity } from '../entities/refresh-token.entity';
import { PasswordResetTokenEntity } from '../entities/password-reset-token.entity';
import { EmailVerificationTokenEntity } from '../entities/email-verification-token.entity';
import { PushTokenService } from '../notifications/push-token.service';
import { GoogleAuthService } from '../auth/google-auth.service';
import { AppleAuthService } from '../auth/apple-auth.service';
import {
  ACCOUNT_DELETION_GRACE_MS,
  AccountDeletionEligibility,
  AccountDeletionReauth,
  OPEN_BOOKING_STATUSES,
} from './account-deletion';
import { NotificationsService } from '../notifications/notifications.service';
import { MailerliteService } from '../mailerlite/mailerlite.service';
import {
  normalizeNotificationSettings,
  type NotificationSettingsShape,
} from '../notifications/notification-prefs';
import {
  CREDIT_REASON,
  REFERRAL_SIGNUP_BONUS_DOLLARS,
  computeTravelCreditApplication,
  evaluateApplyReferral,
  firstTripCompletedReferrerAward,
  normalizeReferralCode,
  parseCreditsBalance,
  roundMoney,
} from './referral-credits';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly repo: Repository<UserEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    @InjectRepository(FavoriteEntity)
    private readonly favorites: Repository<FavoriteEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshTokens: Repository<RefreshTokenEntity>,
    @InjectRepository(PasswordResetTokenEntity)
    private readonly passwordResets: Repository<PasswordResetTokenEntity>,
    @InjectRepository(EmailVerificationTokenEntity)
    private readonly emailTokens: Repository<EmailVerificationTokenEntity>,
    @InjectRepository(CreditLedgerEntity)
    private readonly creditLedger: Repository<CreditLedgerEntity>,
    private readonly pushTokens: PushTokenService,
    private readonly config: ConfigService,
    private readonly googleAuth: GoogleAuthService,
    private readonly appleAuth: AppleAuthService,
    private readonly notifications: NotificationsService,
    private readonly mailerlite: MailerliteService,
  ) {}

  async findById(id: string): Promise<UserEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  async findByReferralCode(code: string): Promise<UserEntity | null> {
    const normalized = normalizeReferralCode(code);
    if (!normalized) return null;
    return this.repo.findOne({ where: { referralCode: normalized } });
  }

  async requireById(id: string): Promise<UserEntity> {
    const u = await this.findById(id);
    if (!u) throw new NotFoundException('User not found');
    return u;
  }

  async setGstLast3(userId: string, last3: string) {
    const user = await this.requireById(userId);
    user.gstLast3 = last3;
    await this.repo.save(user);
    return { gstLast3: last3 };
  }

  async updateProfile(
    userId: string,
    patch: Partial<
      Pick<
        UserEntity,
        | 'firstName'
        | 'lastName'
        | 'aboutBio'
        | 'phone'
        | 'addressLine'
        | 'addressCity'
        | 'addressProvince'
        | 'addressPostalCode'
        | 'addressCountry'
        | 'licenseNumber'
      >
    >,
  ) {
    const user = await this.requireById(userId);
    // Once the licence is verified, legal name is locked — ignore PATCH name fields.
    if (!user.licenseVerified) {
      if (patch.firstName != null) user.firstName = patch.firstName.trim();
      if (patch.lastName != null) user.lastName = patch.lastName.trim();
    }
    if (patch.aboutBio != null) user.aboutBio = String(patch.aboutBio).trim().slice(0, 500);
    if (patch.phone !== undefined) {
      const nextPhone = patch.phone?.trim() || null;
      const prevPhone = user.phone?.trim() || null;
      // Only clear verification when the number actually changes — otherwise
      // a routine profile Save after OTP success would wipe phoneVerified.
      if (nextPhone !== prevPhone) {
        user.phone = nextPhone;
        user.phoneVerified = false;
        user.phoneOtpHash = null;
        user.otpExpiresAt = null;
        if (prevPhone || nextPhone) {
          this.notifications.phoneChanged(userId);
        }
      }
    }
    if (patch.addressLine !== undefined) user.addressLine = patch.addressLine?.trim() || null;
    if (patch.addressCity !== undefined) user.addressCity = patch.addressCity?.trim() || null;
    if (patch.addressProvince !== undefined) {
      user.addressProvince = patch.addressProvince?.trim() || null;
    }
    if (patch.addressPostalCode !== undefined) {
      user.addressPostalCode = patch.addressPostalCode?.trim() || null;
    }
    if (patch.addressCountry !== undefined) user.addressCountry = patch.addressCountry?.trim() || null;
    if (patch.licenseNumber !== undefined) {
      const nextLicense = patch.licenseNumber?.trim() || null;
      const prevLicense = user.licenseNumber?.trim() || null;
      if (nextLicense !== prevLicense) {
        user.licenseNumber = nextLicense;
        user.licenseVerified = false;
        user.licenseVerificationStatus = null;
      }
    }
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async updateNotificationSettings(
    userId: string,
    settings: NotificationSettingsShape,
  ) {
    const user = await this.requireById(userId);
    const prev = normalizeNotificationSettings(user.notificationSettings);
    const merged: NotificationSettingsShape = {
      ...user.notificationSettings,
      ...settings,
    };
    const newsOn = settings.news === true || (settings.news !== false && merged.news === true);
    const newsExplicitOff = settings.news === false;
    const newsExplicitOn = settings.news === true;
    let newsConsentAt = prev.newsConsentAt;
    if (newsExplicitOn) {
      newsConsentAt = new Date().toISOString();
      merged.newsConsentAt = newsConsentAt;
      // Source stamped for CASL — stored alongside consent time in the JSON.
      (merged as NotificationSettingsShape & { newsConsentSource?: string }).newsConsentSource =
        'app_settings';
    } else if (newsExplicitOff) {
      newsConsentAt = null;
      merged.newsConsentAt = null;
    }
    user.notificationSettings = normalizeNotificationSettings({
      ...merged,
      news: newsExplicitOn ? true : newsExplicitOff ? false : newsOn,
      newsConsentAt,
    });
    await this.repo.save(user);

    if (newsExplicitOn && user.email) {
      this.mailerlite.upsertSubscriberAsync({
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
      });
    } else if (newsExplicitOff && user.email) {
      this.mailerlite.unsubscribeAsync(user.email);
    }
    return user.notificationSettings;
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.requireById(userId);
    if (!user.passwordHash) {
      throw new BadRequestException('Set a password via Forgot Password before changing it');
    }
    const ok = await compareBcryptPassword(currentPassword, user.passwordHash);
    if (!ok) {
      throw new BadRequestException('Current password incorrect');
    }
    const next = String(newPassword || '');
    if (next.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    if (await compareBcryptPassword(next, user.passwordHash)) {
      throw new BadRequestException('New password must be different from your current password');
    }
    user.passwordHash = await bcrypt.hash(next, 10);
    user.passwordChangedAt = new Date();
    await this.repo.save(user);
    this.notifications.passwordChanged(userId);
    return { ok: true };
  }

  /**
   * First password for Apple/Google-only accounts.
   * Requires a fresh Apple or Google sign-in for the account already on this user.
   */
  async setPassword(
    userId: string,
    newPassword: string,
    reauth: { googleIdToken?: string; appleIdentityToken?: string },
  ) {
    const user = await this.requireById(userId);
    if (user.passwordHash) {
      throw new BadRequestException('A password is already set. Use change password instead.');
    }
    await this.requireFreshProviderToken(
      user,
      reauth,
      'Sign in again to add a password.',
    );
    const next = String(newPassword || '');
    if (next.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }
    user.passwordHash = await bcrypt.hash(next, 10);
    user.passwordChangedAt = new Date();
    await this.repo.save(user);
    this.notifications.passwordChanged(userId);
    return user.toPublicDto();
  }

  async linkGoogle(userId: string, idToken: string) {
    const profile = await this.googleAuth.verifyIdToken(idToken);
    this.assertRecentIssuedAt(profile.issuedAt, 'Sign in again to connect Google.');
    const user = await this.requireById(userId);
    if (user.googleSub === profile.sub) {
      return user.toPublicDto();
    }
    if (user.googleSub && user.googleSub !== profile.sub) {
      throw new BadRequestException('This account already has a different Google sign-in connected.');
    }
    const taken = await this.repo.findOne({ where: { googleSub: profile.sub } });
    if (taken && taken.id !== userId) {
      throw new BadRequestException('That Google account is already used by someone else.');
    }
    user.googleSub = profile.sub;
    await this.repo.save(user);
    this.notifications.signInConnected(userId, 'Google');
    return user.toPublicDto();
  }

  async linkApple(userId: string, identityToken: string) {
    const profile = await this.appleAuth.verifyIdentityToken(identityToken);
    this.assertRecentIssuedAt(profile.issuedAt, 'Sign in again to connect Apple.');
    const user = await this.requireById(userId);
    if (user.appleSub === profile.sub) {
      return user.toPublicDto();
    }
    if (user.appleSub && user.appleSub !== profile.sub) {
      throw new BadRequestException('This account already has a different Apple sign-in connected.');
    }
    const taken = await this.repo.findOne({ where: { appleSub: profile.sub } });
    if (taken && taken.id !== userId) {
      throw new BadRequestException('That Apple account is already used by someone else.');
    }
    user.appleSub = profile.sub;
    await this.repo.save(user);
    this.notifications.signInConnected(userId, 'Apple');
    return user.toPublicDto();
  }

  async clearAvatar(userId: string) {
    const user = await this.requireById(userId);
    user.avatarUrl = null;
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async setAvatarUrl(userId: string, url: string) {
    const user = await this.requireById(userId);
    user.avatarUrl = url;
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async setCreditsBalance(userId: string, dollars: number) {
    const user = await this.requireById(userId);
    user.creditsBalance = String(dollars);
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async ensureStripeCustomerId(userId: string, stripeCustomerId: string) {
    const user = await this.requireById(userId);
    if (!user.stripeCustomerId) {
      user.stripeCustomerId = stripeCustomerId;
      await this.repo.save(user);
    }
    return user;
  }

  async setStripeConnectAccountId(userId: string, accountId: string | null) {
    const user = await this.requireById(userId);
    user.stripeConnectAccountId = accountId;
    await this.repo.save(user);
    return user;
  }

  async setStripeTos(userId: string, acceptedAt: Date, ip: string) {
    const user = await this.requireById(userId);
    user.stripeTosAcceptedAt = acceptedAt;
    user.stripeTosIp = ip;
    await this.repo.save(user);
    return user;
  }

  async findByStripeConnectAccountId(accountId: string) {
    return this.repo.findOne({ where: { stripeConnectAccountId: accountId } });
  }

  async addCredits(userId: string, amount: number) {
    await this.creditAdjustment({
      userId,
      amountDollars: amount,
      reason: 'manual_adjustment',
    });
    const user = await this.requireById(userId);
    return user.toPublicDto();
  }

  private async guestHasAnyBooking(guestUserId: string): Promise<boolean> {
    const count = await this.bookings.count({ where: { guestUserId } });
    return count > 0;
  }

  private async creditAdjustment(opts: {
    userId: string;
    amountDollars: number;
    reason: string;
    bookingId?: string | null;
    friendUserId?: string | null;
    manager?: EntityManager;
    /** When set (e.g. after pessimistic_write), skip a second user load. */
    lockedUser?: UserEntity;
    notifyEarned?: { amountDollars: number; reason: string };
  }): Promise<void> {
    const amount = roundMoney(opts.amountDollars);
    if (amount === 0) return;
    const users = opts.manager ? opts.manager.getRepository(UserEntity) : this.repo;
    const ledger = opts.manager
      ? opts.manager.getRepository(CreditLedgerEntity)
      : this.creditLedger;
    const user =
      opts.lockedUser ?? (await users.findOne({ where: { id: opts.userId } }));
    if (!user) throw new NotFoundException('User not found');
    const next = roundMoney(parseCreditsBalance(user.creditsBalance) + amount);
    if (next < -1e-9) {
      throw new BadRequestException(
        'Not enough travel credit for this trip. Refresh checkout and try again.',
      );
    }
    user.creditsBalance = String(Math.max(0, next));
    await users.save(user);
    await ledger.save(
      ledger.create({
        userId: opts.userId,
        amount: String(amount),
        reason: opts.reason,
        bookingId: opts.bookingId ?? null,
        friendUserId: opts.friendUserId ?? null,
      }),
    );
    if (opts.notifyEarned && amount > 0) {
      this.notifications.creditEarned(opts.userId, {
        amountDollars: opts.notifyEarned.amountDollars,
        reason: opts.notifyEarned.reason,
      });
    }
  }

  async applyReferralCode(applicantUserId: string, code: string) {
    const applicant = await this.requireById(applicantUserId);
    const normalized = normalizeReferralCode(code);
    if (!normalized) {
      return { ok: false, message: 'Invalid referral code' };
    }
    const referrer = await this.repo.findOne({ where: { referralCode: normalized } });
    const eligibility = evaluateApplyReferral({
      applicantId: applicant.id,
      referrerId: referrer?.id ?? null,
      alreadyReferred: !!applicant.referredByUserId,
      nowMs: Date.now(),
      accountCreatedMs: applicant.createdAt?.getTime?.() ?? Date.now(),
      hasAnyBooking: await this.guestHasAnyBooking(applicant.id),
    });
    if (!eligibility.ok) {
      return { ok: false, message: eligibility.message };
    }
    applicant.referredByUserId = referrer!.id;
    applicant.referralAppliedAt = new Date();
    await this.repo.save(applicant);
    await this.creditAdjustment({
      userId: applicant.id,
      amountDollars: REFERRAL_SIGNUP_BONUS_DOLLARS,
      reason: CREDIT_REASON.REFERRAL_SIGNUP,
      friendUserId: referrer!.id,
      notifyEarned: {
        amountDollars: REFERRAL_SIGNUP_BONUS_DOLLARS,
        reason: 'Welcome bonus for joining with a friend’s code',
      },
    });
    return { ok: true };
  }

  async applyReferralCodeIfPresent(userId: string, code?: string | null) {
    const trimmed = code?.trim();
    if (!trimmed) return;
    await this.applyReferralCode(userId, trimmed);
  }

  applyTravelCreditToPricing(
    guest: UserEntity,
    pricing: Record<string, unknown>,
    body: Record<string, unknown>,
  ): Record<string, unknown> {
    const useTravelCredit = body.useTravelCredit === true;
    const creditsToApply =
      body.creditsToApply != null ? Number(body.creditsToApply) : undefined;
    const { applied, pricingPatch } = computeTravelCreditApplication({
      creditsBalance: parseCreditsBalance(guest.creditsBalance),
      pricing,
      useTravelCredit,
      creditsToApply,
    });
    return { ...pricing, ...pricingPatch, ...(applied > 0 ? {} : { travelCreditApplied: 0 }) };
  }

  async deductTravelCreditForBooking(
    manager: EntityManager,
    guestId: string,
    bookingId: string,
    pricing: Record<string, unknown>,
  ): Promise<void> {
    const applied = Number(pricing.travelCreditApplied ?? 0);
    if (!Number.isFinite(applied) || applied <= 0) return;
    const users = manager.getRepository(UserEntity);
    const locked = await users.findOne({
      where: { id: guestId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!locked) throw new NotFoundException('User not found');
    const balance = parseCreditsBalance(locked.creditsBalance);
    if (balance + 1e-9 < applied) {
      throw new BadRequestException(
        'Not enough travel credit for this trip. Refresh checkout and try again.',
      );
    }
    await this.creditAdjustment({
      userId: guestId,
      amountDollars: -applied,
      reason: CREDIT_REASON.CHECKOUT_APPLIED,
      bookingId,
      manager,
      lockedUser: locked,
    });
  }

  /**
   * Return travel credit used on a cancelled booking.
   * Skips during-trip cancels and no-shows (trip was used / kept).
   */
  async refundTravelCreditForCancelledBooking(
    booking: BookingEntity,
    opts?: { outcome?: 'free' | 'late' | 'host_full' | 'during_trip' | 'no_show' | string },
  ): Promise<void> {
    const outcome = opts?.outcome;
    if (outcome === 'during_trip' || outcome === 'no_show') return;
    const pricing = (booking.pricing || {}) as Record<string, unknown>;
    const applied = Number(pricing.travelCreditApplied ?? 0);
    if (!Number.isFinite(applied) || applied <= 0) return;
    const existing = await this.creditLedger.findOne({
      where: {
        userId: booking.guestUserId,
        bookingId: booking.id,
        reason: CREDIT_REASON.CHECKOUT_REFUND,
      },
    });
    if (existing) return;
    await this.creditAdjustment({
      userId: booking.guestUserId,
      amountDollars: applied,
      reason: CREDIT_REASON.CHECKOUT_REFUND,
      bookingId: booking.id,
    });
  }

  async onGuestTripCompleted(booking: BookingEntity): Promise<void> {
    const guest = await this.repo.findOne({ where: { id: booking.guestUserId } });
    if (!guest?.referredByUserId) return;
    const completedCount = await this.bookings.count({
      where: { guestUserId: guest.id, status: 'completed' },
    });
    const existingReferrerAward = await this.creditLedger.findOne({
      where: {
        userId: guest.referredByUserId,
        friendUserId: guest.id,
        reason: CREDIT_REASON.REFERRAL_FRIEND_TRIP,
      },
    });
    const decision = firstTripCompletedReferrerAward({
      guestCompletedTripCount: completedCount,
      guestReferredByUserId: guest.referredByUserId,
      existingReferrerAwardForFriend: !!existingReferrerAward,
    });
    if (!decision.awardReferrer || !decision.referrerId) return;
    await this.creditAdjustment({
      userId: decision.referrerId,
      amountDollars: decision.amount,
      reason: CREDIT_REASON.REFERRAL_FRIEND_TRIP,
      bookingId: booking.id,
      friendUserId: guest.id,
      notifyEarned: {
        amountDollars: decision.amount,
        reason: 'Your friend completed their first trip',
      },
    });
  }

  async getReferralSummary(userId: string) {
    const user = await this.requireById(userId);
    const invited = await this.repo.find({
      where: { referredByUserId: userId },
      order: { referralAppliedAt: 'ASC' },
      select: ['id', 'firstName', 'lastName', 'referralAppliedAt', 'createdAt'],
    });
    const earnedRows = await this.creditLedger.find({
      where: { userId, reason: CREDIT_REASON.REFERRAL_FRIEND_TRIP },
    });
    const earnedFriendIds = new Set(
      earnedRows.map((r) => r.friendUserId).filter(Boolean) as string[],
    );
    const pendingFriendIds = invited
      .map((u) => u.id)
      .filter((id) => !earnedFriendIds.has(id));
    const ledger = await this.creditLedger.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return {
      referralCode: user.referralCode,
      creditsBalance: user.creditsBalance,
      stats: {
        invitedCount: invited.length,
        earnedCount: earnedFriendIds.size,
        pendingCount: pendingFriendIds.length,
        earnedDollars: roundMoney(
          earnedRows.reduce((sum, row) => sum + parseCreditsBalance(row.amount), 0),
        ),
      },
      invites: invited.map((friend) => ({
        userId: friend.id,
        name: [friend.firstName, friend.lastName].filter(Boolean).join(' ').trim() || 'Guest',
        appliedAt: friend.referralAppliedAt?.toISOString?.() ?? null,
        status: earnedFriendIds.has(friend.id) ? 'earned' : 'pending',
      })),
      ledger: ledger.map((row) => ({
        id: row.id,
        amount: row.amount,
        reason: row.reason,
        bookingId: row.bookingId,
        friendUserId: row.friendUserId,
        createdAt: row.createdAt?.toISOString?.() ?? row.createdAt,
      })),
    };
  }

  async setDiditSession(userId: string, sessionId: string, status: string) {
    const user = await this.requireById(userId);
    user.diditSessionId = sessionId;
    // Always record the new session status — including when re-verifying an
    // already-approved license — so admin/profile reflect In Progress and
    // Approved/Denied emails fire on the next transition.
    user.licenseVerificationStatus = status;
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async setLicenseVerified(
    userId: string,
    opts: {
      licenseNumber?: string;
      licenseFirstName?: string;
      licenseLastName?: string;
      sessionId?: string;
      addressLine?: string;
      addressCity?: string;
      addressCountry?: string;
      addressProvince?: string;
      addressPostalCode?: string;
      dateOfBirth?: string;
      gender?: string;
      licenseExpiresAt?: string;
    },
  ) {
    const user = await this.requireById(userId);
    if (opts.licenseNumber) user.licenseNumber = opts.licenseNumber;
    if (opts.licenseFirstName) user.licenseFirstName = opts.licenseFirstName.slice(0, 120);
    if (opts.licenseLastName) user.licenseLastName = opts.licenseLastName.slice(0, 120);
    user.licenseVerified = true;
    user.licenseVerificationStatus = 'approved';
    if (opts.sessionId) user.diditSessionId = opts.sessionId;
    if (opts.addressLine) user.addressLine = opts.addressLine.slice(0, 512);
    if (opts.addressCity) user.addressCity = opts.addressCity.slice(0, 120);
    if (opts.addressCountry) user.addressCountry = opts.addressCountry.slice(0, 120);
    if (opts.addressProvince) user.addressProvince = opts.addressProvince.slice(0, 120);
    if (opts.addressPostalCode) user.addressPostalCode = opts.addressPostalCode.slice(0, 32);
    if (opts.dateOfBirth) user.dateOfBirth = opts.dateOfBirth.slice(0, 10);
    if (opts.gender) user.gender = opts.gender.slice(0, 16);
    if (opts.licenseExpiresAt) user.licenseExpiresAt = opts.licenseExpiresAt.slice(0, 32);
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async setLicenseVerificationStatus(
    userId: string,
    status: string,
    sessionId?: string,
  ) {
    const user = await this.requireById(userId);
    user.licenseVerificationStatus = status;
    if (status === 'expired' || status === 'declined') {
      user.licenseVerified = false;
    }
    if (sessionId) user.diditSessionId = sessionId;
    await this.repo.save(user);
    return user.toPublicDto();
  }

  async getDeletionEligibility(userId: string): Promise<AccountDeletionEligibility> {
    const user = await this.requireById(userId);
    const auth = {
      gracePeriodDays: 30,
      hasPassword: !!user.passwordHash,
      googleConnected: !!user.googleSub,
      appleConnected: !!user.appleSub,
    };
    if (user.deletedAt || user.deletionRequestedAt) {
      return { canDelete: false, blockers: [], ...auth };
    }

    const openTrips = await this.bookings.count({
      where: [
        { guestUserId: userId, status: In(OPEN_BOOKING_STATUSES) },
        { hostUserId: userId, status: In(OPEN_BOOKING_STATUSES) },
      ],
    });

    const owedCents = await this.stripeOwedCents(user);
    const blockers: AccountDeletionEligibility['blockers'] = [];

    if (openTrips > 0) {
      blockers.push({
        code: 'ACTIVE_TRIPS',
        title: 'Active or upcoming trips',
        detail:
          openTrips === 1
            ? 'You have 1 trip that is still in progress or upcoming. Finish or cancel it before deleting your account.'
            : `You have ${openTrips} trips that are still in progress or upcoming. Finish or cancel them before deleting your account.`,
        count: openTrips,
      });
    }

    if (owedCents > 0) {
      const dollars = (owedCents / 100).toFixed(2);
      blockers.push({
        code: 'OUTSTANDING_BALANCE',
        title: 'Outstanding balance',
        detail: `You have an outstanding balance of $${dollars}. Pay it before deleting your account.`,
        amountCents: owedCents,
      });
    }

    return { canDelete: blockers.length === 0, blockers, ...auth };
  }

  async requestDeletion(
    userId: string,
    reauth: AccountDeletionReauth,
  ): Promise<{ ok: true; permanentlyDeletesAt: string }> {
    const user = await this.requireById(userId);
    if (user.deletedAt) {
      throw new UnauthorizedException('This account has been deleted');
    }
    if (user.deletionRequestedAt) {
      const permanentlyDeletesAt = new Date(
        user.deletionRequestedAt.getTime() + ACCOUNT_DELETION_GRACE_MS,
      ).toISOString();
      return { ok: true, permanentlyDeletesAt };
    }

    await this.requireRecentSignIn(user, reauth);

    const eligibility = await this.getDeletionEligibility(userId);
    if (!eligibility.canDelete) {
      throw new HttpException(
        {
          statusCode: HttpStatus.CONFLICT,
          error: 'Conflict',
          message:
            eligibility.blockers[0]?.detail ??
            'This account cannot be deleted yet.',
          canDelete: false,
          blockers: eligibility.blockers,
        },
        HttpStatus.CONFLICT,
      );
    }

    await this.listings.update(
      { hostUserId: userId },
      { published: false, active: false },
    );
    await this.pushTokens.unregisterAllForUser(userId);
    await this.refreshTokens.delete({ userId });

    user.isActive = false;
    user.deletionRequestedAt = new Date();
    await this.repo.save(user);

    return {
      ok: true,
      permanentlyDeletesAt: new Date(
        user.deletionRequestedAt.getTime() + ACCOUNT_DELETION_GRACE_MS,
      ).toISOString(),
    };
  }

  /**
   * Signing in during the 30-day window cancels deletion and reactivates the account.
   * Listings stay unpublished until the user republishes them.
   */
  async restoreIfPendingDeletion(user: UserEntity): Promise<boolean> {
    if (user.deletedAt) {
      throw new UnauthorizedException('This account has been deleted');
    }
    if (user.isActive === false) {
      if (user.deletionRequestedAt) {
        user.isActive = true;
        user.deletionRequestedAt = null;
        await this.repo.save(user);
        return true;
      }
      throw new UnauthorizedException('Account is deactivated');
    }
    return false;
  }

  async permanentlyDeleteDueAccounts(): Promise<number> {
    const cutoff = new Date(Date.now() - ACCOUNT_DELETION_GRACE_MS);
    const due = await this.repo.find({
      where: {
        isActive: false,
        deletedAt: IsNull(),
        deletionRequestedAt: LessThanOrEqual(cutoff),
      },
    });
    for (const user of due) {
      await this.anonymizeDeletedUser(user);
    }
    return due.length;
  }

  private async requireRecentSignIn(
    user: UserEntity,
    reauth: AccountDeletionReauth,
  ): Promise<void> {
    const password = reauth.password?.trim();
    const googleIdToken = reauth.googleIdToken?.trim();
    const appleIdentityToken = reauth.appleIdentityToken?.trim();

    if (password && user.passwordHash) {
      const ok = await compareBcryptPassword(password, user.passwordHash);
      if (!ok) {
        throw new UnauthorizedException('Sign in again to delete your account.');
      }
      return;
    }

    await this.requireFreshProviderToken(
      user,
      { googleIdToken, appleIdentityToken },
      'Sign in again to delete your account.',
    );
  }

  /** A sign-in counts as fresh for 10 minutes after the token was issued. */
  private assertRecentIssuedAt(issuedAt: number | undefined, message: string): void {
    const issued = Number(issuedAt);
    if (!Number.isFinite(issued)) {
      throw new UnauthorizedException(message);
    }
    const ageMs = Date.now() - issued * 1000;
    const freshForMs = 10 * 60 * 1000;
    if (ageMs > freshForMs || ageMs < -60_000) {
      throw new UnauthorizedException(message);
    }
  }

  /**
   * Same check as account deletion: the token must verify, belong to this
   * user's Apple or Google id, and have been issued recently.
   */
  private async requireFreshProviderToken(
    user: UserEntity,
    reauth: { googleIdToken?: string; appleIdentityToken?: string },
    message: string,
  ): Promise<void> {
    const googleIdToken = reauth.googleIdToken?.trim();
    const appleIdentityToken = reauth.appleIdentityToken?.trim();

    if (googleIdToken && user.googleSub) {
      const profile = await this.googleAuth.verifyIdToken(googleIdToken);
      if (profile.sub !== user.googleSub) {
        throw new UnauthorizedException(message);
      }
      this.assertRecentIssuedAt(profile.issuedAt, message);
      return;
    }

    if (appleIdentityToken && user.appleSub) {
      const profile = await this.appleAuth.verifyIdentityToken(appleIdentityToken);
      if (profile.sub !== user.appleSub) {
        throw new UnauthorizedException(message);
      }
      this.assertRecentIssuedAt(profile.issuedAt, message);
      return;
    }

    throw new UnauthorizedException(message);
  }

  private async anonymizeDeletedUser(user: UserEntity): Promise<void> {
    if (user.deletedAt) return;
    const userId = user.id;

    await this.listings.update(
      { hostUserId: userId },
      { published: false, active: false },
    );
    await this.favorites.delete({ userId });
    await this.pushTokens.unregisterAllForUser(userId);
    await this.refreshTokens.delete({ userId });
    await this.passwordResets.delete({ userId });
    await this.emailTokens.delete({ userId });
    await this.detachStripePaymentMethods(user);

    const idCompact = userId.replace(/-/g, '');
    user.email = `deleted-${userId}@deleted.rentyourride.invalid`;
    user.passwordHash = null;
    user.googleSub = null;
    user.appleSub = null;
    user.firstName = 'Deleted';
    user.lastName = 'User';
    user.phone = null;
    user.phoneVerified = false;
    user.phoneOtpHash = null;
    user.otpExpiresAt = null;
    user.emailVerified = false;
    user.addressLine = null;
    user.addressCity = null;
    user.addressCountry = null;
    user.addressProvince = null;
    user.addressPostalCode = null;
    user.dateOfBirth = null;
    user.gender = null;
    user.licenseNumber = null;
    user.licenseVerified = false;
    user.licenseVerificationStatus = null;
    user.diditSessionId = null;
    user.aboutBio = null;
    user.avatarUrl = null;
    user.referralCode = `D${idCompact}`.slice(0, 16);
    user.creditsBalance = '0';
    user.referredByUserId = null;
    user.referralAppliedAt = null;
    user.notificationSettings = {
      textNotif: false,
      emailNotif: false,
      pushNotif: false,
    };
    user.isActive = false;
    user.deletedAt = new Date();
    await this.repo.save(user);
  }

  private async stripeOwedCents(user: UserEntity): Promise<number> {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    if (!key || !user.stripeCustomerId) return 0;
    try {
      const stripe = new Stripe(key);
      const customer = await stripe.customers.retrieve(user.stripeCustomerId);
      if (customer.deleted) return 0;
      const balance = customer.balance ?? 0;
      return balance > 0 ? balance : 0;
    } catch {
      return 0;
    }
  }

  private async detachStripePaymentMethods(user: UserEntity): Promise<void> {
    const key = this.config.get<string>('STRIPE_SECRET_KEY');
    if (!key || !user.stripeCustomerId) return;
    try {
      const stripe = new Stripe(key);
      const methods = await stripe.paymentMethods.list({
        customer: user.stripeCustomerId,
        type: 'card',
      });
      await Promise.all(methods.data.map((pm) => stripe.paymentMethods.detach(pm.id)));
    } catch {
      // Privacy cleanup is best-effort; deletion still proceeds.
    }
  }
}
