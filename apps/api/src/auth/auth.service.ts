import { emailTypoUserMessage } from '../common/email-domain-typos';
import {
  ConflictException,
  BadRequestException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
  ForbiddenException,
  ServiceUnavailableException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { UserEntity } from '../entities/user.entity';
import { RefreshTokenEntity } from '../entities/refresh-token.entity';
import { PasswordResetTokenEntity } from '../entities/password-reset-token.entity';
import { EmailVerificationTokenEntity } from '../entities/email-verification-token.entity';
import {
  compareBcryptPassword,
  hashOpaque,
  randomRefreshToken,
  randomReferralCode,
  randomResetToken,
  randomPhoneOtpCode,
} from '../common/crypto.util';
import { JwtPayload } from './strategies/jwt.strategy';
import { SmsService } from './sms.service';
import { GoogleAuthService } from './google-auth.service';
import {
  assertAllowedPhoneForOtp,
  phoneOtpRateLimiter,
} from './phone-otp-policy';
import { AppleAuthService } from './apple-auth.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MailerliteService } from '../mailerlite/mailerlite.service';
import { UsersService } from '../users/users.service';
import { qaAccountEmail, qaToolsAllowed } from './qa-account';
import { isTestAccountEmail } from '../admin/admin-test-account';
import { CURRENT_TERMS_VERSION, TERMS_ONBOARDING_PATCH_ID } from './terms';
import { resolveJwtSecret } from '../common/runtime-env';
import { MAX_OTP_ATTEMPTS, OTP_LOCKED_MESSAGE, recordWrongOtpTry } from './otp-attempts';

const LINK_IN_SETTINGS_MESSAGE =
  'Sign in with your email and password, then link Apple in settings.';
const LINK_GOOGLE_IN_SETTINGS_MESSAGE =
  'Sign in with your email and password, then link Google in settings.';
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ACCESS_TTL = '15m';
const RESET_TTL_MS = 60 * 60 * 1000;
const PHONE_OTP_TTL_MS = 10 * 60 * 1000;
const EMAIL_VERIFY_TTL_MS = 72 * 60 * 60 * 1000;

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly log = new Logger(AuthService.name);

  constructor(
    @InjectRepository(UserEntity)
    private readonly usersRepo: Repository<UserEntity>,
    @InjectRepository(RefreshTokenEntity)
    private readonly refreshRepo: Repository<RefreshTokenEntity>,
    @InjectRepository(PasswordResetTokenEntity)
    private readonly resetRepo: Repository<PasswordResetTokenEntity>,
    @InjectRepository(EmailVerificationTokenEntity)
    private readonly emailVerifyRepo: Repository<EmailVerificationTokenEntity>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly sms: SmsService,
    private readonly googleAuth: GoogleAuthService,
    private readonly appleAuth: AppleAuthService,
    private readonly notifications: NotificationsService,
    private readonly mailerlite: MailerliteService,
    private readonly users: UsersService,
  ) {}

  async onModuleInit() {
    try {
      const cols: unknown[] = await this.usersRepo.query(
        `SELECT 1 FROM information_schema.columns
         WHERE table_name = 'users' AND column_name = 'terms_accepted_at'`,
      );
      if (!cols?.length) {
        this.log.warn('terms_accepted_at is missing; skipping sign-up backfill');
        return;
      }
      await this.usersRepo.query(
        `CREATE TABLE IF NOT EXISTS schema_patches (
           id text PRIMARY KEY,
           applied_at timestamptz NOT NULL DEFAULT now()
         )`,
      );
      const inserted: unknown[] = await this.usersRepo.query(
        `INSERT INTO schema_patches (id) VALUES ($1)
         ON CONFLICT (id) DO NOTHING
         RETURNING id`,
        [TERMS_ONBOARDING_PATCH_ID],
      );
      if (!inserted?.length) return;
      await this.usersRepo.query(
        `UPDATE users
         SET terms_accepted_at = created_at,
             terms_version = $1,
             onboarding_completed_at = created_at
         WHERE terms_accepted_at IS NULL`,
        [CURRENT_TERMS_VERSION],
      );
      this.log.log('Backfilled terms and finished sign-up for existing accounts');
    } catch (err) {
      this.log.error(
        'Sign-up backfill failed',
        err instanceof Error ? err.message : err,
      );
    }
  }

  private jwtSecret(): string {
    return resolveJwtSecret(this.config.get<string>('JWT_SECRET'));
  }

  async register(body: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    acceptedTerms?: boolean;
    referralCode?: string;
  }) {
    if (body.acceptedTerms !== true) {
      throw new BadRequestException(
        'Accept the Terms of Service and Privacy Policy to create an account',
      );
    }
    const email = body.email.trim().toLowerCase();
    if (process.env.NODE_ENV === 'production' && isTestAccountEmail(email)) {
      throw new BadRequestException(
        'Test sign-ups are not allowed on production. Use a real email address.',
      );
    }
    const typoMsg = emailTypoUserMessage(email);
    if (typoMsg) {
      throw new BadRequestException(typoMsg);
    }
    const existing = await this.usersRepo.findOne({
      where: { email },
    });
    if (existing) {
      throw new ConflictException('Email already registered');
    }
    const hash = await bcrypt.hash(body.password, 10);
    let referralCode = randomReferralCode();
    for (let i = 0; i < 5; i++) {
      const clash = await this.usersRepo.findOne({ where: { referralCode } });
      if (!clash) break;
      referralCode = randomReferralCode();
    }
    const user = this.usersRepo.create({
      email,
      passwordHash: hash,
      firstName: body.firstName.trim(),
      lastName: body.lastName.trim(),
      role: 'guest',
      referralCode,
      creditsBalance: '0',
      termsAcceptedAt: new Date(),
      termsVersion: CURRENT_TERMS_VERSION,
    });
    await this.usersRepo.save(user);
    await this.users.applyReferralCodeIfPresent(user.id, body.referralCode);
    await this.issueEmailVerification(user);
    this.mailerlite.upsertSubscriberAsync({
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    });
    return this.issueLoginPayload(user, true);
  }

  async loginWithGoogle(body: {
    idToken: string;
    firstName?: string;
    lastName?: string;
    referralCode?: string;
  }) {
    const profile = await this.googleAuth.verifyIdToken(body.idToken);
    const { user, isNewUser, deletionCancelled } = await this.findOrCreateOAuthUser({
      // verifyIdToken only returns profiles whose email_verified claim is true.
      verifiedEmail: profile.email,
      firstName: body.firstName?.trim() || profile.firstName,
      lastName: body.lastName?.trim() || profile.lastName,
      googleSub: profile.sub,
      avatarUrl: profile.picture,
    });
    if (isNewUser) {
      await this.users.applyReferralCodeIfPresent(user.id, body.referralCode);
    }
    return this.issueLoginPayload(user, isNewUser, deletionCancelled);
  }

  async loginWithApple(body: {
    identityToken: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    referralCode?: string;
  }) {
    const profile = await this.appleAuth.verifyIdentityToken(body.identityToken);
    // Only the email claim inside the verified token may find or link an
    // existing account. body.email comes from the client and is trusted for
    // nothing except naming a brand new account.
    const verifiedEmail =
      profile.email && profile.emailVerified !== false ? profile.email : null;
    const clientEmail = body.email?.trim() ? body.email.trim().toLowerCase() : null;
    const { user, isNewUser, deletionCancelled } = await this.findOrCreateOAuthUser({
      verifiedEmail,
      signupEmail: verifiedEmail ? null : clientEmail,
      firstName: body.firstName?.trim(),
      lastName: body.lastName?.trim(),
      appleSub: profile.sub,
    });
    if (isNewUser) {
      await this.users.applyReferralCodeIfPresent(user.id, body.referralCode);
    }
    return this.issueLoginPayload(user, isNewUser, deletionCancelled);
  }

  async findOrCreateOAuthUser(opts: {
    /** Email claim from a verified Google/Apple token. Safe for finding and linking accounts. */
    verifiedEmail?: string | null;
    /** Email sent by the client. Only ever used to name a brand new account. */
    signupEmail?: string | null;
    firstName?: string;
    lastName?: string;
    googleSub?: string;
    appleSub?: string;
    avatarUrl?: string;
  }): Promise<{ user: UserEntity; isNewUser: boolean; deletionCancelled?: boolean }> {
    let user: UserEntity | null = null;
    let matchedBySub = false;

    if (opts.googleSub) {
      user = await this.usersRepo.findOne({ where: { googleSub: opts.googleSub } });
    }
    if (!user && opts.appleSub) {
      user = await this.usersRepo.findOne({ where: { appleSub: opts.appleSub } });
    }
    if (user) matchedBySub = true;
    if (!user && opts.verifiedEmail) {
      user = await this.usersRepo.findOne({ where: { email: opts.verifiedEmail } });
    }

    if (user) {
      if (user.deletedAt) {
        throw new UnauthorizedException('This account has been deleted');
      }
      if (!matchedBySub) {
        // Found by the verified email claim, so this would link a provider.
        const conflicting =
          (opts.googleSub && user.googleSub && user.googleSub !== opts.googleSub) ||
          (opts.appleSub && user.appleSub && user.appleSub !== opts.appleSub);
        if (conflicting || user.role === 'admin') {
          this.log.warn(
            `[auth] refused to link ${opts.appleSub ? 'Apple' : 'Google'} sign-in to account ${user.id} (${conflicting ? 'another provider id is already linked' : 'admin account'})`,
          );
          throw new UnauthorizedException(
            opts.appleSub ? LINK_IN_SETTINGS_MESSAGE : LINK_GOOGLE_IN_SETTINGS_MESSAGE,
          );
        }
      }
      const deletionCancelled = await this.users.restoreIfPendingDeletion(user);
      let dirty = false;
      if (opts.googleSub && !user.googleSub) {
        user.googleSub = opts.googleSub;
        dirty = true;
      }
      if (opts.appleSub && !user.appleSub) {
        user.appleSub = opts.appleSub;
        dirty = true;
      }
      if (opts.firstName?.trim() && !user.firstName?.trim()) {
        user.firstName = opts.firstName.trim();
        dirty = true;
      }
      if (opts.lastName?.trim() && !user.lastName?.trim()) {
        user.lastName = opts.lastName.trim();
        dirty = true;
      }
      if (opts.avatarUrl?.trim() && !user.avatarUrl?.trim()) {
        user.avatarUrl = opts.avatarUrl.trim();
        dirty = true;
      }
      if (dirty) {
        await this.usersRepo.save(user);
      }
      return { user, isNewUser: false, deletionCancelled };
    }

    const newEmail = opts.verifiedEmail || opts.signupEmail || null;
    if (!newEmail) {
      throw new BadRequestException(
        'Could not resolve an email for this Apple account. Try again or use email sign-in.',
      );
    }
    if (!opts.verifiedEmail) {
      // The email did not come from the token, so it proves nothing. Never
      // attach this sign-in to an account that already uses it.
      const taken = await this.usersRepo.findOne({ where: { email: newEmail } });
      if (taken) {
        throw new ConflictException(LINK_IN_SETTINGS_MESSAGE);
      }
    }

    let referralCode = randomReferralCode();
    for (let i = 0; i < 5; i++) {
      const clash = await this.usersRepo.findOne({ where: { referralCode } });
      if (!clash) break;
      referralCode = randomReferralCode();
    }

    const created = this.usersRepo.create({
      email: newEmail,
      passwordHash: null,
      firstName: opts.firstName?.trim() || 'Guest',
      lastName: opts.lastName?.trim() || '',
      role: 'guest',
      referralCode,
      creditsBalance: '0',
      googleSub: opts.googleSub ?? null,
      appleSub: opts.appleSub ?? null,
      avatarUrl: opts.avatarUrl?.trim() || null,
      emailVerified: false,
    });
    await this.usersRepo.save(created);
    // Match password signup + legacy: new social accounts must verify email too.
    await this.issueEmailVerification(created);
    this.mailerlite.upsertSubscriberAsync({
      email: created.email,
      firstName: created.firstName,
      lastName: created.lastName,
    });
    return { user: created, isNewUser: true };
  }

  async login(email: string, password: string) {
    const user = await this.usersRepo.findOne({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Invalid credentials');
    }
    if (user.deletedAt) {
      throw new UnauthorizedException('This account has been deleted');
    }
    if (user.isActive === false && !user.deletionRequestedAt) {
      throw new UnauthorizedException('Account is deactivated');
    }
    const matches = await compareBcryptPassword(password, user.passwordHash);
    if (!matches) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const deletionCancelled = await this.users.restoreIfPendingDeletion(user);
    return this.issueLoginPayload(user, false, deletionCancelled);
  }

  /**
   * Bedev only. Signs in a qa-* account with no password.
   * Creates the account the first time, except Section Host, which already exists.
   */
  async qaLogin(email: string) {
    if (!qaToolsAllowed(this.config.get<string>('PUBLIC_BASE_URL'))) {
      throw new NotFoundException();
    }
    const allowed = qaAccountEmail(email);
    if (!allowed) throw new NotFoundException();
    let user = await this.usersRepo.findOne({ where: { email: allowed } });
    if (!user) {
      if (allowed === 'qa-host+s3@rentyourride.ca') {
        throw new NotFoundException();
      }
      user = await this.createQaUser(allowed);
    }
    if (allowed !== 'qa-host+s3@rentyourride.ca') {
      await this.healQaProfile(user);
    }
    return this.issueLoginPayload(user, false, false);
  }

  private async createQaUser(email: string): Promise<UserEntity> {
    const names: Record<string, [string, string]> = {
      'qa-fresh@rentyourride.ca': ['Avery', 'Fresh'],
      'qa-guest@rentyourride.ca': ['Quinn', 'Guest'],
      'qa-host-new@rentyourride.ca': ['Casey', 'Host'],
      'qa-demo-jordan@rentyourride.ca': ['Jordan', 'Rivers'],
      'qa-demo-em@rentyourride.ca': ['Em', 'Morgan'],
      'qa-demo-sam@rentyourride.ca': ['Sam', 'Lee'],
    };
    const [firstName, lastName] = names[email] || ['QA', 'Account'];
    let referralCode = randomReferralCode();
    for (let i = 0; i < 5; i++) {
      const clash = await this.usersRepo.findOne({ where: { referralCode } });
      if (!clash) break;
      referralCode = randomReferralCode();
    }
    const user = this.usersRepo.create({
      email,
      passwordHash: await bcrypt.hash(randomRefreshToken(), 10),
      firstName,
      lastName,
      role: 'guest',
      referralCode,
      creditsBalance: '0',
      termsAcceptedAt: new Date(),
      termsVersion: CURRENT_TERMS_VERSION,
      emailVerified: true,
    });
    await this.usersRepo.save(user);
    await this.healQaProfile(user);
    return user;
  }

  /** Phone verified for every QA account. Licence too, except the fresh account. */
  private async healQaProfile(user: UserEntity): Promise<void> {
    const phones: Record<string, string> = {
      'qa-fresh@rentyourride.ca': '+12045550111',
      'qa-guest@rentyourride.ca': '+12045550112',
      'qa-host-new@rentyourride.ca': '+12045550113',
    };
    user.emailVerified = true;
    user.phoneVerified = true;
    user.phone = user.phone || phones[user.email] || null;
    user.termsAcceptedAt = user.termsAcceptedAt || new Date();
    user.onboardingCompletedAt = user.onboardingCompletedAt || new Date();
    if (user.email !== 'qa-fresh@rentyourride.ca') {
      user.licenseVerified = true;
      user.licenseVerificationStatus = user.licenseVerificationStatus || 'approved';
      user.licenseFirstName = user.licenseFirstName || user.firstName;
      user.licenseLastName = user.licenseLastName || user.lastName;
    }
    await this.usersRepo.save(user);
  }

  async adminLogin(email: string, password: string, clientIp?: string | null) {
    const who = `${String(email || '').trim().toLowerCase().slice(0, 200)} ip=${clientIp || 'unknown'}`;
    let payload: Awaited<ReturnType<AuthService['login']>>;
    try {
      payload = await this.login(email, password);
    } catch (err) {
      this.log.warn(`[auth] FAILED admin login ${who}`);
      throw err;
    }
    if (payload.user.role !== 'admin') {
      this.log.warn(`[auth] FAILED admin login (valid sign-in, not an admin) ${who}`);
      throw new ForbiddenException('Admin access required');
    }
    this.log.log(`[auth] admin login ok ${who}`);
    return payload;
  }

  private async issueLoginPayload(
    user: UserEntity,
    isNewUser = false,
    deletionCancelled = false,
  ) {
    const accessToken = await this.signAccess(user);
    const refreshPlain = randomRefreshToken();
    const rt = this.refreshRepo.create({
      userId: user.id,
      tokenHash: hashOpaque(refreshPlain),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });
    await this.refreshRepo.save(rt);
    return {
      isNewUser,
      deletionCancelled: deletionCancelled || undefined,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        fullName: [user.firstName, user.lastName].filter(Boolean).join(' ').trim(),
        role: user.role,
        emailVerified: !!user.emailVerified,
        termsAcceptedAt: user.termsAcceptedAt
          ? new Date(user.termsAcceptedAt).toISOString()
          : null,
        onboardingCompletedAt: user.onboardingCompletedAt
          ? new Date(user.onboardingCompletedAt).toISOString()
          : null,
        voiceAvailable: this.sms.voiceConfigured(),
      },
      token: {
        accessToken,
        refreshToken: refreshPlain,
      },
    };
  }

  private async signAccess(user: UserEntity): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      typ: 'access',
    };
    return this.jwt.signAsync(payload, {
      secret: this.jwtSecret(),
      expiresIn: ACCESS_TTL,
    });
  }

  async refresh(refreshToken: string) {
    if (!refreshToken?.trim()) {
      throw new UnauthorizedException('Missing refresh token');
    }
    const hash = hashOpaque(refreshToken.trim());
    const row = await this.refreshRepo.findOne({
      where: { tokenHash: hash },
      relations: ['user'],
    });
    if (!row || row.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }
    const user = row.user;
    if (!user || user.isActive === false || user.deletedAt) {
      throw new UnauthorizedException('This account has been deleted');
    }
    await this.refreshRepo.delete(row.id);
    const accessToken = await this.signAccess(user);
    const refreshPlain = randomRefreshToken();
    const next = this.refreshRepo.create({
      userId: user.id,
      tokenHash: hashOpaque(refreshPlain),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    });
    await this.refreshRepo.save(next);
    return {
      accessToken,
      refreshToken: refreshPlain,
    };
  }

  async forgotPassword(email: string) {
    const user = await this.usersRepo.findOne({
      where: { email: email.trim().toLowerCase() },
    });
    if (!user) {
      return { ok: true };
    }
    await this.resetRepo.delete({ userId: user.id });
    const plain = randomResetToken();
    const row = this.resetRepo.create({
      userId: user.id,
      tokenHash: hashOpaque(plain),
      expiresAt: new Date(Date.now() + RESET_TTL_MS),
    });
    await this.resetRepo.save(row);
    this.notifications.passwordRecovery(user, plain);
    if (this.config.get<string>('NODE_ENV') !== 'production') {
      console.warn(`[auth] password reset token for ${user.email}: ${plain}`);
    }
    return { ok: true };
  }

  async resetPassword(token: string, newPassword: string) {
    const hash = hashOpaque(token.trim());
    const row = await this.resetRepo.findOne({
      where: { tokenHash: hash },
      relations: ['user'],
    });
    if (!row || row.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }
    row.user.passwordHash = await bcrypt.hash(newPassword, 10);
    row.user.passwordChangedAt = new Date();
    await this.usersRepo.save(row.user);
    await this.resetRepo.delete(row.id);
    await this.refreshRepo.delete({ userId: row.user.id });
    return { ok: true };
  }

  private normalizePhoneNumber(phoneNumber: string): string {
    const trimmed = phoneNumber.trim();
    if (!trimmed.startsWith('+')) {
      throw new BadRequestException('Phone number must include country code, e.g. +16135550137');
    }
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      throw new BadRequestException('Invalid phone number');
    }
    return `+${digits}`;
  }

  private smsExposeCodeEnabled(): boolean {
    const flag = this.config.get<string>('SMS_EXPOSE_CODE');
    return flag === '1' || flag === 'true';
  }

  async acceptTerms(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    if (!user.termsAcceptedAt) {
      user.termsAcceptedAt = new Date();
      user.termsVersion = CURRENT_TERMS_VERSION;
      await this.usersRepo.save(user);
    }
    return { ok: true, user: user.toPublicDto() };
  }

  async startPhoneVerification(
    userId: string,
    phoneNumber: string,
    clientIp?: string | null,
    channel: 'sms' | 'call' = 'sms',
  ) {
    const normalized = this.normalizePhoneNumber(phoneNumber);
    assertAllowedPhoneForOtp(normalized);
    phoneOtpRateLimiter.assertCanSend({
      userId,
      phoneE164: normalized,
      ip: clientIp,
    });

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (channel === 'call' && !this.sms.voiceConfigured()) {
      throw new ServiceUnavailableException('Voice calls are not available right now.');
    }

    const code = randomPhoneOtpCode();
    user.phone = normalized;
    user.phoneVerified = false;
    user.phoneOtpHash = hashOpaque(code);
    user.otpExpiresAt = new Date(Date.now() + PHONE_OTP_TTL_MS);
    user.phoneOtpAttempts = 0;
    await this.usersRepo.save(user);

    const smsResult =
      channel === 'call'
        ? await this.sms.sendVerificationCall(normalized, code)
        : await this.sms.sendVerificationSms(normalized, code);
    const exposeCode = this.smsExposeCodeEnabled();

    if (!smsResult.sent) {
      if (exposeCode) {
        this.log.warn(`[auth] phone OTP for ${normalized}: ${code} (SMS not sent: ${smsResult.reason || 'unknown'})`);
        return {
          ok: true,
          phone: normalized,
          expiresInSeconds: PHONE_OTP_TTL_MS / 1000,
          smsSent: false,
          channel,
          voiceAvailable: this.sms.voiceConfigured(),
          devCode: code,
        };
      }
      if (smsResult.devLogged && this.config.get<string>('NODE_ENV') !== 'production') {
        this.log.warn(`[auth] phone OTP for ${normalized}: ${code}`);
      }
      if (smsResult.reason === 'sns_spend_limit') {
        throw new ServiceUnavailableException(
          'Could not send verification text — SMS spending limit reached for this month. Please try again later or contact support.',
        );
      }
      throw new ServiceUnavailableException(
        channel === 'call'
          ? 'Could not call with the verification code. Voice calls may not be configured on this server.'
          : 'Could not send verification text message. Phone SMS may not be configured on this server.',
      );
    }

    phoneOtpRateLimiter.recordSend({
      userId,
      phoneE164: normalized,
      ip: clientIp,
    });

    return {
      ok: true,
      phone: normalized,
      expiresInSeconds: PHONE_OTP_TTL_MS / 1000,
      smsSent: true,
      channel,
      voiceAvailable: this.sms.voiceConfigured(),
    };
  }

  async finishPhoneVerification(userId: string, code: string) {
    const cleanedCode = String(code || '').replace(/\D/g, '').trim();
    if (cleanedCode.length !== 6) {
      throw new BadRequestException('Enter the 6-digit verification code');
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (!user.phoneOtpHash || !user.otpExpiresAt || user.otpExpiresAt < new Date()) {
      throw new UnauthorizedException('Verification code expired. Request a new code.');
    }
    if ((user.phoneOtpAttempts ?? 0) >= MAX_OTP_ATTEMPTS) {
      user.phoneOtpHash = null;
      user.otpExpiresAt = null;
      await this.usersRepo.save(user);
      throw new UnauthorizedException(OTP_LOCKED_MESSAGE);
    }
    if (user.phoneOtpHash !== hashOpaque(cleanedCode)) {
      const wrong = recordWrongOtpTry(user.phoneOtpAttempts);
      user.phoneOtpAttempts = wrong.attempts;
      if (wrong.locked) {
        user.phoneOtpHash = null;
        user.otpExpiresAt = null;
      }
      await this.usersRepo.save(user);
      throw new UnauthorizedException(
        wrong.locked ? OTP_LOCKED_MESSAGE : 'Incorrect verification code',
      );
    }

    user.phoneVerified = true;
    user.phoneOtpHash = null;
    user.otpExpiresAt = null;
    user.phoneOtpAttempts = 0;
    if (!user.onboardingCompletedAt) {
      user.onboardingCompletedAt = new Date();
    }
    await this.usersRepo.save(user);

    return {
      success: true,
      phone: user.phone,
      user: user.toPublicDto(),
    };
  }

  private async issueEmailVerification(
    user: UserEntity,
  ): Promise<{ linkToken: string; code: string; emailSent: boolean } | null> {
    if (user.emailVerified) return null;
    await this.emailVerifyRepo.delete({ userId: user.id });
    const plain = randomResetToken();
    const code = randomPhoneOtpCode();
    await this.emailVerifyRepo.save([
      this.emailVerifyRepo.create({
        userId: user.id,
        tokenHash: hashOpaque(plain),
        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
        purpose: 'signup',
      }),
      this.emailVerifyRepo.create({
        userId: user.id,
        tokenHash: hashOpaque(code),
        expiresAt: new Date(Date.now() + PHONE_OTP_TTL_MS),
        purpose: 'otp',
      }),
    ]);
    const emailSent = await this.notifications.verifyEmail(user, plain, code);
    if (!emailSent) {
      this.log.error(
        `[auth] VerifyEmail Pinpoint delivery failed for ${user.email}`,
      );
    }
    if (this.config.get<string>('NODE_ENV') !== 'production') {
      this.log.warn(
        `[auth] email verification for ${user.email}: link=${plain} code=${code} emailSent=${emailSent}`,
      );
    }
    return { linkToken: plain, code, emailSent };
  }

  async startEmailVerification(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.emailVerified) {
      return { ok: true, alreadyVerified: true };
    }
    const issued = await this.issueEmailVerification(user);
    const expose =
      this.smsExposeCodeEnabled() ||
      this.config.get<string>('NODE_ENV') !== 'production';
    if (issued && !issued.emailSent && !expose) {
      throw new ServiceUnavailableException(
        'Could not send verification email. Please try again in a minute, and check spam/junk if it still does not arrive.',
      );
    }
    return {
      ok: true,
      alreadyVerified: false,
      emailSent: issued?.emailSent ?? false,
      ...(expose && issued?.code ? { devCode: issued.code } : {}),
    };
  }

  async finishEmailVerification(userId: string, code: string) {
    const cleanedCode = String(code || '').replace(/\D/g, '').trim();
    if (cleanedCode.length !== 6) {
      throw new BadRequestException('Enter the 6-digit verification code');
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');
    if (user.emailVerified) {
      return { ok: true, alreadyVerified: true, user: user.toPublicDto() };
    }

    const active = await this.emailVerifyRepo.findOne({
      where: { userId, purpose: 'otp' },
    });
    if (!active || active.expiresAt < new Date()) {
      throw new UnauthorizedException(
        'Incorrect or expired verification code. Request a new code.',
      );
    }
    if ((active.attempts ?? 0) >= MAX_OTP_ATTEMPTS) {
      await this.emailVerifyRepo.delete({ userId, purpose: 'otp' });
      throw new UnauthorizedException(OTP_LOCKED_MESSAGE);
    }
    if (active.tokenHash !== hashOpaque(cleanedCode)) {
      const wrong = recordWrongOtpTry(active.attempts);
      if (wrong.locked) {
        await this.emailVerifyRepo.delete({ userId, purpose: 'otp' });
        throw new UnauthorizedException(OTP_LOCKED_MESSAGE);
      }
      active.attempts = wrong.attempts;
      await this.emailVerifyRepo.save(active);
      throw new UnauthorizedException(
        'Incorrect or expired verification code. Request a new code.',
      );
    }

    user.emailVerified = true;
    await this.usersRepo.save(user);
    await this.emailVerifyRepo.delete({ userId });
    // Legacy timing: Welcome goes out once the email is verified. Don't make
    // the user wait on the send — delivery failures are logged by Pinpoint.
    void this.notifications.emailVerifiedWelcome(user);
    return { ok: true, user: user.toPublicDto() };
  }

  async verifyEmail(token: string) {
    const hash = hashOpaque(token.trim());
    const row = await this.emailVerifyRepo.findOne({
      where: { tokenHash: hash },
      relations: ['user'],
    });
    if (!row || row.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired verification link');
    }
    row.user.emailVerified = true;
    await this.usersRepo.save(row.user);
    await this.emailVerifyRepo.delete({ userId: row.user.id });
    void this.notifications.emailVerifiedWelcome(row.user);
    return { ok: true, user: row.user.toPublicDto() };
  }

  /**
   * Admin dashboard "resend verification email".
   * Legacy: POST admin/users/:id/verify-email → startEmailVerification (send mail).
   * Does not mark the address verified.
   */
  async resendEmailVerificationAdmin(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    if (user.emailVerified) {
      return {
        ...user.toPublicDto(),
        alreadyVerified: true,
        emailSent: false,
      };
    }
    const issued = await this.issueEmailVerification(user);
    return {
      ...user.toPublicDto(),
      alreadyVerified: false,
      emailSent: issued?.emailSent ?? false,
    };
  }

  /** Force-mark email verified (not used by the resend button). */
  async setEmailVerifiedAdmin(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    user.emailVerified = true;
    await this.usersRepo.save(user);
    return user.toPublicDto();
  }

  /**
   * Start email change: store pending address + token, email confirmation link
   * to the *new* address. Email is not swapped until confirmEmailChange.
   */
  async startEmailChange(userId: string, rawEmail: string) {
    const email = String(rawEmail || '')
      .trim()
      .toLowerCase();
    if (!email || !email.includes('@')) {
      throw new BadRequestException('Enter a valid email address');
    }
    const typoMsg = emailTypoUserMessage(email);
    if (typoMsg) {
      throw new BadRequestException(typoMsg);
    }

    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found');

    if (user.email.trim().toLowerCase() === email) {
      throw new BadRequestException('That is already your email address');
    }

    const taken = await this.usersRepo.findOne({ where: { email } });
    if (taken && taken.id !== user.id) {
      throw new ConflictException('That email is already in use');
    }

    await this.emailVerifyRepo.delete({
      userId: user.id,
      purpose: 'email_change',
    });

    const plain = randomResetToken();
    await this.emailVerifyRepo.save(
      this.emailVerifyRepo.create({
        userId: user.id,
        tokenHash: hashOpaque(plain),
        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
        purpose: 'email_change',
        pendingEmail: email,
      }),
    );

    const emailSent = await this.notifications.confirmEmailChange(
      user,
      email,
      plain,
    );
    if (!emailSent) {
      this.log.error(
        `[auth] Email-change Pinpoint delivery failed for ${email} (user ${user.id})`,
      );
    }
    const expose =
      this.smsExposeCodeEnabled() ||
      this.config.get<string>('NODE_ENV') !== 'production';
    if (!emailSent && !expose) {
      throw new ServiceUnavailableException(
        'Could not send confirmation email. Please try again in a minute, and check spam/junk if it still does not arrive.',
      );
    }
    if (expose) {
      this.log.warn(
        `[auth] email change for user ${user.id} → ${email}: token=${plain} emailSent=${emailSent}`,
      );
    }
    return {
      ok: true,
      emailSent,
      pendingEmail: email,
      ...(expose ? { devToken: plain } : {}),
    };
  }

  /** Apply pending email from confirmation link / Ok on success screen. */
  async confirmEmailChange(token: string) {
    const cleaned = String(token || '').trim();
    if (!cleaned) {
      throw new BadRequestException('Missing confirmation token');
    }
    const hash = hashOpaque(cleaned);
    const row = await this.emailVerifyRepo.findOne({
      where: { tokenHash: hash, purpose: 'email_change' },
      relations: ['user'],
    });
    if (!row || row.expiresAt < new Date()) {
      throw new UnauthorizedException(
        'Invalid or expired email change link. Request a new one from account settings.',
      );
    }
    const pending = (row.pendingEmail || '').trim().toLowerCase();
    if (!pending || !pending.includes('@')) {
      throw new BadRequestException('This email change link is incomplete');
    }

    const user = row.user;
    if (!user) throw new UnauthorizedException('User not found');

    const previousEmail = user.email.trim().toLowerCase();
    if (previousEmail !== pending) {
      const taken = await this.usersRepo.findOne({ where: { email: pending } });
      if (taken && taken.id !== user.id) {
        throw new ConflictException('That email is already in use');
      }
      user.email = pending;
    }
    user.emailVerified = true;
    await this.usersRepo.save(user);
    await this.emailVerifyRepo.delete({ userId: user.id });

    if (previousEmail && previousEmail !== pending) {
      this.notifications.emailChangedNotice(previousEmail, user.firstName);
    }

    this.mailerlite.upsertSubscriberAsync({
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    });

    return { ok: true, user: user.toPublicDto() };
  }
}
