import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { voiceCallsConfigured } from '../auth/phone-voice';
import { ListingEntity } from './listing.entity';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 320 })
  email: string;

  @Exclude()
  @Column({ name: 'password_hash', type: 'varchar', length: 255, nullable: true })
  passwordHash: string | null;

  /** Set when the user creates or changes their password. Null until then. */
  @Column({ name: 'password_changed_at', type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;

  /** Last 3 digits of an optional GST/HST number. The full number is not stored. */
  @Column({ name: 'gst_last3', type: 'varchar', length: 3, nullable: true })
  gstLast3: string | null;

  /** Licence expiry from Didit when provided (YYYY-MM or full date). */
  @Column({ name: 'license_expires_at', type: 'varchar', length: 32, nullable: true })
  licenseExpiresAt: string | null;

  @Index({ unique: true })
  @Column({ name: 'google_sub', type: 'varchar', length: 128, nullable: true })
  googleSub: string | null;

  @Index({ unique: true })
  @Column({ name: 'apple_sub', type: 'varchar', length: 128, nullable: true })
  appleSub: string | null;

  @Column({ name: 'first_name', type: 'varchar', length: 120 })
  firstName: string;

  @Column({ name: 'last_name', type: 'varchar', length: 120 })
  lastName: string;

  @Column({ type: 'varchar', length: 24, default: 'guest' })
  role: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /** Set when the user requests deletion. Account is deactivated immediately. */
  @Column({ name: 'deletion_requested_at', type: 'timestamptz', nullable: true })
  deletionRequestedAt: Date | null;

  /** Set after the 30-day grace period when personal data is permanently removed. */
  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  phone: string | null;

  @Column({ name: 'phone_verified', type: 'boolean', default: false })
  phoneVerified: boolean;

  /** Set when the person agrees to the Terms of Service and Privacy Policy. */
  @Column({ name: 'terms_accepted_at', type: 'timestamptz', nullable: true })
  termsAcceptedAt: Date | null;

  @Column({ name: 'terms_version', type: 'text', nullable: true })
  termsVersion: string | null;

  /** Set when sign-up phone verification succeeds. Empty means sign-up is unfinished. */
  @Column({ name: 'onboarding_completed_at', type: 'timestamptz', nullable: true })
  onboardingCompletedAt: Date | null;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified: boolean;

  /** SES bounce/complaint — API skips email and logs "Not sent: address bounced". */
  @Column({ name: 'email_undeliverable', type: 'boolean', default: false })
  emailUndeliverable: boolean;

  @Column({ name: 'email_undeliverable_at', type: 'timestamptz', nullable: true })
  emailUndeliverableAt: Date | null;

  @Column({ name: 'email_undeliverable_reason', type: 'varchar', length: 32, nullable: true })
  emailUndeliverableReason: string | null;

  @Exclude()
  @Column({ name: 'phone_otp_hash', type: 'varchar', length: 128, nullable: true })
  phoneOtpHash: string | null;

  @Column({ name: 'otp_expires_at', type: 'timestamptz', nullable: true })
  otpExpiresAt: Date | null;

  /** Wrong tries against the current phone code. The code is dead after 5. */
  @Exclude()
  @Column({ name: 'phone_otp_attempts', type: 'int', default: 0 })
  phoneOtpAttempts: number;

  @Column({ name: 'address_line', type: 'varchar', length: 512, nullable: true })
  addressLine: string | null;

  @Column({ name: 'address_city', type: 'varchar', length: 120, nullable: true })
  addressCity: string | null;

  @Column({ name: 'address_country', type: 'varchar', length: 120, nullable: true })
  addressCountry: string | null;

  @Column({ name: 'address_province', type: 'varchar', length: 120, nullable: true })
  addressProvince: string | null;

  @Column({ name: 'address_postal_code', type: 'varchar', length: 32, nullable: true })
  addressPostalCode: string | null;

  @Column({ name: 'date_of_birth', type: 'date', nullable: true })
  dateOfBirth: string | null;

  @Column({ name: 'gender', type: 'varchar', length: 16, nullable: true })
  gender: string | null;

  @Column({ name: 'license_number', type: 'varchar', length: 64, nullable: true })
  licenseNumber: string | null;

  /** Legal first name from verified license (Didit OCR). Used for payment-card matching. */
  @Column({ name: 'license_first_name', type: 'varchar', length: 120, nullable: true })
  licenseFirstName: string | null;

  /** Legal last name from verified license (Didit OCR). Used for payment-card matching. */
  @Column({ name: 'license_last_name', type: 'varchar', length: 120, nullable: true })
  licenseLastName: string | null;

  @Column({ name: 'license_verified', type: 'boolean', default: false })
  licenseVerified: boolean;

  @Column({ name: 'license_verification_status', type: 'varchar', length: 32, nullable: true })
  licenseVerificationStatus: string | null;

  /** When the licence status last changed. Drives "age in this status" in admin. */
  @Column({ name: 'license_verification_updated_at', type: 'timestamptz', nullable: true })
  licenseVerificationUpdatedAt: Date | null;

  /** Plain-language Didit decline reason. Never a document number. */
  @Column({ name: 'license_decline_reason', type: 'varchar', length: 512, nullable: true })
  licenseDeclineReason: string | null;

  @Column({ name: 'didit_session_id', type: 'varchar', length: 64, nullable: true })
  diditSessionId: string | null;

  @Column({ name: 'about_bio', type: 'text', nullable: true })
  aboutBio: string | null;

  @Column({ name: 'avatar_url', type: 'varchar', length: 1024, nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'stripe_customer_id', type: 'varchar', length: 128, nullable: true })
  stripeCustomerId: string | null;

  @Column({ name: 'stripe_connect_account_id', type: 'varchar', length: 128, nullable: true })
  stripeConnectAccountId: string | null;

  /**
   * Platform share of the daily-rate total for this host (e.g. 0.10 = 10%).
   * Null means the default SERVICE_FEE_RATE (25%). Snapshotted onto each booking at create.
   */
  @Column({
    name: 'host_service_fee_rate',
    type: 'numeric',
    precision: 5,
    scale: 4,
    nullable: true,
    transformer: {
      to: (value?: number | null) => (value == null ? null : value),
      from: (value?: string | number | null) => {
        if (value == null || value === '') return null;
        const n = Number(value);
        return Number.isFinite(n) ? n : null;
      },
    },
  })
  hostServiceFeeRate: number | null;

  @Column({ name: 'stripe_tos_accepted_at', type: 'timestamptz', nullable: true })
  stripeTosAcceptedAt: Date | null;

  @Column({ name: 'stripe_tos_ip', type: 'varchar', length: 64, nullable: true })
  stripeTosIp: string | null;

  @Index({ unique: true })
  @Column({ name: 'referral_code', type: 'varchar', length: 16 })
  referralCode: string;

  @Column({ name: 'credits_balance', type: 'decimal', precision: 12, scale: 2, default: '0' })
  creditsBalance: string;

  @Column({ name: 'referred_by_user_id', type: 'uuid', nullable: true })
  referredByUserId: string | null;

  @Column({ name: 'referral_applied_at', type: 'timestamptz', nullable: true })
  referralAppliedAt: Date | null;

  @Column({ name: 'notification_settings', type: 'jsonb', nullable: true })
  notificationSettings: {
    textNotif?: boolean;
    emailNotif?: boolean;
    pushNotif?: boolean;
    messages?: boolean;
    hosting?: boolean;
    reminders?: boolean;
    news?: boolean;
    newsConsentAt?: string | null;
  } | null;

  /** Host automatic messages + saved replies (05g). */
  @Column({ name: 'host_messaging_settings', type: 'jsonb', nullable: true })
  hostMessagingSettings: {
    autoMessages?: Record<
      string,
      { enabled?: boolean; text?: string }
    >;
    savedReplies?: Array<{ id: string; title: string; text: string }>;
  } | null;

  @OneToMany(() => ListingEntity, (l) => l.host)
  listings?: ListingEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  toPublicDto() {
    const fullName = [this.firstName, this.lastName].filter(Boolean).join(' ').trim();
    return {
      id: this.id,
      email: this.email,
      firstName: this.firstName,
      lastName: this.lastName,
      fullName,
      role: this.role,
      phone: this.phone ?? '',
      phoneVerified: !!this.phoneVerified,
      emailVerified: !!this.emailVerified,
      termsAcceptedAt: this.termsAcceptedAt
        ? new Date(this.termsAcceptedAt).toISOString()
        : null,
      termsVersion: this.termsVersion ?? null,
      onboardingCompletedAt: this.onboardingCompletedAt
        ? new Date(this.onboardingCompletedAt).toISOString()
        : null,
      voiceAvailable: voiceCallsConfigured(),
      addressLine: this.addressLine ?? '',
      addressCity: this.addressCity ?? '',
      addressProvince: this.addressProvince ?? '',
      addressPostalCode: this.addressPostalCode ?? '',
      addressCountry: this.addressCountry ?? '',
      dateOfBirth: this.dateOfBirth ?? null,
      licenseNumber: this.licenseNumber ?? '',
      licenseVerified: !!this.licenseVerified,
      licenseVerificationStatus: this.licenseVerificationStatus ?? '',
      licenseExpiresAt: this.licenseExpiresAt ?? null,
      aboutBio: this.aboutBio ?? '',
      avatarUrl: this.avatarUrl ?? '',
      referralCode: this.referralCode,
      creditsBalance: this.creditsBalance,
      notificationSettings: {
        textNotif: this.notificationSettings?.textNotif !== false,
        emailNotif: this.notificationSettings?.emailNotif !== false,
        pushNotif: this.notificationSettings?.pushNotif !== false,
        messages: this.notificationSettings?.messages !== false,
        hosting: this.notificationSettings?.hosting !== false,
        reminders: this.notificationSettings?.reminders !== false,
        news: this.notificationSettings?.news === true,
        newsConsentAt: this.notificationSettings?.newsConsentAt ?? null,
      },
      createdAt: this.createdAt?.toISOString?.() ?? this.createdAt,
      updatedAt: this.updatedAt?.toISOString?.() ?? this.updatedAt,
      hasPassword: !!this.passwordHash,
      passwordChangedAt: this.passwordChangedAt
        ? new Date(this.passwordChangedAt).toISOString()
        : null,
      googleConnected: !!this.googleSub,
      appleConnected: !!this.appleSub,
      /** Null = platform default 25%. Own rate only — not on public profiles. */
      hostServiceFeeRate: this.hostServiceFeeRate ?? null,
    };
  }
}
