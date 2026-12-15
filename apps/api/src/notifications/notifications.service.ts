import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, LessThanOrEqual, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { ListingEntity } from '../entities/listing.entity';
import { UserEntity } from '../entities/user.entity';
import {
  BookingNotificationContext,
  formatDateTime,
  listingVehicleVars,
  extensionPaymentDetails,
  guestBreakdownVars,
  hostBreakdownVars,
} from './booking-context';
import {
  afterTripChargesBody,
  moneyLabel,
  extensionApprovedBody,
  extensionDeclinedBody,
  hostCancelledBody,
  inspectionReadyBody,
  guestNoShowBody,
  returnInboxCopy,
  returnNoticeBody,
  type ReturnNoticeKind,
  payoutSetupBody,
  pushWhen,
  returnSoonBody,
} from './trip-push-copy';
import { inboxTripLine, presentInboxText, presentInboxTitle, shortInboxDate, shortInboxTripRange, shortVehicleName } from './inbox-copy';
import { dispatchEventLabel, dispatchResultLabel, guestNoticeCopy, GuestNoticeKind } from './guest-notice-copy';
import { extensionNoticeCopy, type ExtensionNoticeKind } from './extension-notice-copy';
import { mergeGuestCopy, mergeHostCopy } from './merge-notice-copy';
import { tripsMergedEmailVars } from './email-vars-trip';
import { PinpointService } from './pinpoint.service';
import { TemplateName } from './template-names';
import {
  returnEmailTemplate,
  returnNoticeEmailVars,
  sendBrandedEmail,
} from './notice-email-vars';
import { TemplateVariablesBuilder } from './template-variables.builder';
import { ExpoPushService } from './expo-push.service';
import { PushTokenService } from './push-token.service';
import { SmsCopy } from './sms-copy';
import { BookingExtensionEntity } from '../entities/booking-extension.entity';
import { InAppNotificationEntity } from '../entities/in-app-notification.entity';
import { NotificationDispatchClaimEntity } from '../entities/notification-dispatch-claim.entity';
import { NotificationDispatchLogEntity } from '../entities/notification-dispatch-log.entity';
import { SmsOutboxEntity } from '../entities/sms-outbox.entity';
import { publicWebOrigin } from '../common/public-web-origin';
import { brandedEmailsV2Enabled } from './email-links';
import {
  approvedGuestEmailVars,
  approvedHostEmailVars,
  deniedGuestEmailVars,
  deniedHostEmailVars,
  expiredGuestEmailVars,
  expiredHostEmailVars,
  guestCancelledEmailVars,
  guestCancelledHostEmailVars,
  hostCancelledGuestEmailVars,
  requestGuestEmailVars,
  requestHostEmailVars,
  type CancelEmailMoney,
} from './email-vars-booking';
import {
  afterTripChargeEmailVars,
  afterTripEmailTemplate,
  type AfterTripChargeRecord,
  checkedInGuestEmailVars,
  checkedInHostEmailVars,
  checkedOutGuestEmailVars,
  checkedOutHostEmailVars,
  extensionApprovedGuestEmailVars,
  extensionApprovedHostEmailVars,
  extensionCreatedGuestEmailVars,
  extensionCreatedHostEmailVars,
  extensionDeniedGuestEmailVars,
  extensionDeniedHostEmailVars,
  tripBeginningGuestEmailVars,
  tripBeginningHostEmailVars,
  tripEndingGuestEmailVars,
  tripEndingHostEmailVars,
} from './email-vars-trip';
import {
  backupCardChargedVars,
  licenseApprovedVars,
  licenseDeniedVars,
  newPaymentMethodVars,
  passwordRecoveryVars,
  securityChangeEmail,
  verifyEmailVars,
  welcomeEmailVars,
  type SecurityChangeKind,
} from './email-vars-account';
import {
  listingApprovedVars,
  listingDeniedVars,
  payoutFailedEmail,
  payoutSentVars,
  payoutSetupNeededVars,
} from './email-vars-hosting';
import {
  newMessageToGuestVars,
  newMessageToHostVars,
  reviewReminderGuestVars,
  reviewReminderHostVars,
  withReviewReceivedV2,
} from './email-vars-reviews';
import { RENTAL_POLICY } from '../policy/rental-policy.generated';
import {
  HOST_CANCEL_CHANNELS,
  HOST_CANCEL_EMAIL_IS_TRANSACTIONAL,
  HOST_CANCEL_NOTIFY_EVENT,
  HostCancelChannel,
  buildHostCancelCopy,
  dispatchIndependentChannels,
  inAppDedupeKey,
  isConfirmedTripStatus,
  nextSmsRetryDelayMs,
  planHostCancelNotify,
  resolveHostCancelAttempt,
  smsFailureShouldQueue,
  smsOutboxDedupeKey,
} from './host-cancel-notify';
import {
  adminBaseUrl,
  lines,
  vehicleLabel,
} from '../ops/ops-report.util';

type Recipient = Pick<
  UserEntity,
  | 'id'
  | 'email'
  | 'phone'
  | 'firstName'
  | 'lastName'
  | 'notificationSettings'
  | 'emailUndeliverable'
>;

import {
  alwaysEmailTopic,
  resolveNotificationPrefs,
  topicAllows,
  type NotificationTopic,
} from './notification-prefs';

export {
  resolveNotificationPrefs,
  normalizeNotificationSettings,
  type NotificationTopic,
} from './notification-prefs';

type NotifyOpts = {
  sms?: string;
  email?: { template: TemplateName; vars: Record<string, string[]> };
  /** Plain security mail. Account and trip topics always send. */
  plainEmail?: { subject: string; text: string };
  /** Pass only when push should be sent. Body defaults to `sms` when omitted. */
  push?: { body?: string; data?: Record<string, unknown> };
  /** Auth / OTP — ignore user email/text/push toggles. */
  transactional?: boolean;
  /** Topic switch (messages/hosting/reminders). trips/account always allowed. */
  topic?: NotificationTopic;
  /** Write one admin "Notifications sent" row per channel (email, push, inbox) for this booking. */
  log?: { ctx: BookingNotificationContext; event: string; role: 'guest' | 'host' };
  /** In-app inbox row (skipped for auth/OTP). */
  inApp?: {
    type: string;
    title: string;
    body: string;
    bookingId?: string | null;
    listingId?: string | null;
    routeData?: Record<string, unknown> | null;
    dedupeKey: string;
  };
};

/** What notifyUser did for the push and the in-app row (for the admin "Notifications sent" list). */
export type NotifyOutcome = {
  push: 'none' | 'sent' | 'failed' | 'no_token' | 'off';
  inApp: 'none' | 'written' | 'duplicate' | 'failed';
  /** Email: what happened, and which template it was. */
  email: 'none' | 'sent' | 'failed' | 'off' | 'no_address' | 'bounced';
  emailTemplate: string | null;
};

@Injectable()
export class NotificationsService {
  private readonly log = new Logger(NotificationsService.name);

  constructor(
    private readonly pinpoint: PinpointService,
    private readonly expoPush: ExpoPushService,
    private readonly pushTokens: PushTokenService,
    private readonly config: ConfigService,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(BookingExtensionEntity)
    private readonly extensions: Repository<BookingExtensionEntity>,
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(InAppNotificationEntity)
    private readonly inApp: Repository<InAppNotificationEntity>,
    @InjectRepository(NotificationDispatchLogEntity)
    private readonly dispatchLogs: Repository<NotificationDispatchLogEntity>,
    @InjectRepository(NotificationDispatchClaimEntity)
    private readonly dispatchClaims: Repository<NotificationDispatchClaimEntity>,
    @InjectRepository(SmsOutboxEntity)
    private readonly smsOutbox: Repository<SmsOutboxEntity>,
  ) {}

  private wantsEmail(
    user: Recipient,
    opts: { transactional?: boolean; topic?: NotificationTopic },
  ): boolean {
    if (opts.transactional) return true;
    if (alwaysEmailTopic(opts.topic)) return true;
    return resolveNotificationPrefs(user.notificationSettings).emailNotif;
  }

  private wantsSms(
    user: Recipient,
    opts: { transactional?: boolean; topic?: NotificationTopic },
  ): boolean {
    if (opts.transactional) return true;
    const prefs = resolveNotificationPrefs(user.notificationSettings);
    if (!topicAllows(opts.topic, prefs)) return false;
    return prefs.textNotif;
  }

  private wantsPush(
    user: Recipient,
    opts: { transactional?: boolean; topic?: NotificationTopic },
  ): boolean {
    if (opts.transactional) return true;
    const prefs = resolveNotificationPrefs(user.notificationSettings);
    if (!topicAllows(opts.topic, prefs)) return false;
    return prefs.pushNotif;
  }

  private run(task: Promise<unknown>): void {
    task.catch((err) =>
      this.log.warn('Notification dispatch failed', err instanceof Error ? err.stack : err),
    );
  }

  private async writeInApp(
    userId: string,
    row: NonNullable<NotifyOpts['inApp']>,
  ): Promise<'written' | 'duplicate' | 'failed'> {
    try {
      await this.inApp.insert({
        userId,
        type: row.type,
        title: row.title,
        body: row.body,
        bookingId: row.bookingId ?? null,
        listingId: row.listingId ?? null,
        routeData: (row.routeData ?? null) as any,
        dedupeKey: row.dedupeKey,
        readAt: null,
      });
      return 'written';
    } catch (err) {
      if (isUniqueViolation(err)) return 'duplicate';
      this.log.warn(
        `in-app insert failed key=${row.dedupeKey}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return 'failed';
    }
  }

  private async notifyUser(user: Recipient, opts: NotifyOpts): Promise<NotifyOutcome> {
    const outcome: NotifyOutcome = { push: 'none', inApp: 'none', email: 'none', emailTemplate: null };
    const jobs: Promise<unknown>[] = [];
    const transactional = !!opts.transactional;
    const prefs = resolveNotificationPrefs(user.notificationSettings);
    const gate = { transactional, topic: opts.topic };

    // Topic off blocks non-transactional notifications entirely (except trips/account).
    if (!transactional && !topicAllows(opts.topic, prefs)) {
      return { push: 'off', inApp: 'none', email: opts.email ? 'off' : 'none', emailTemplate: opts.email?.template ?? null };
    }

    if (opts.email) {
      outcome.emailTemplate = opts.email.template;
      if (!this.wantsEmail(user, gate)) {
        outcome.email = 'off';
      } else if (!user.email?.trim()) {
        outcome.email = 'no_address';
      } else if (user.emailUndeliverable) {
        outcome.email = 'bounced';
      } else {
        jobs.push(
          this.pinpoint
            .sendTemplateEmail(user.email, opts.email.template, opts.email.vars)
            .then((sent) => {
              outcome.email = sent ? 'sent' : 'failed';
            })
            .catch(() => {
              outcome.email = 'failed';
            }),
        );
      }
    }
    if (opts.plainEmail && user.email && this.wantsEmail(user, gate) && !user.emailUndeliverable) {
      jobs.push(
        this.pinpoint.sendSimpleEmail(
          user.email,
          opts.plainEmail.subject,
          opts.plainEmail.text,
        ),
      );
    }
    if (opts.sms && user.phone && this.wantsSms(user, gate)) {
      jobs.push(this.pinpoint.sendSms(user.phone, opts.sms));
    }
    // Push only when explicitly requested — do not auto-mirror SMS (legacy channel rules).
    if (opts.push && !this.wantsPush(user, gate)) outcome.push = 'off';
    if (opts.push && this.wantsPush(user, gate)) {
      const pushBody = opts.push.body ?? opts.sms;
      if (pushBody) {
        jobs.push(
          (async () => {
            const tokens = await this.pushTokens.tokensForUser(user.id);
            if (!tokens.length) {
              outcome.push = 'no_token';
              return;
            }
            const result = await this.expoPush.send(
              tokens.map((to) => ({
                to,
                title: opts.inApp?.title,
                body: pushBody,
                data: opts.push?.data,
              })),
            );
            outcome.push = result.sent ? 'sent' : 'failed';
            for (const dead of result.deadTokens || []) {
              await this.pushTokens.unregisterToken(dead);
            }
          })(),
        );
      }
    }
    let inApp = opts.inApp;
    if (!inApp && !transactional && opts.push?.data?.type) {
      const type = String(opts.push.data.type);
      const body = String(opts.push.body ?? opts.sms ?? '').trim();
      if (body) {
        const bookingId =
          typeof opts.push.data.bookingId === 'string' ? opts.push.data.bookingId : null;
        const listingId =
          typeof opts.push.data.listingId === 'string' ? opts.push.data.listingId : null;
        inApp = {
          type,
          title: typeof opts.push.data.title === 'string' ? opts.push.data.title : 'Rent Your Ride',
          body: body.replace(/^Rent Your Ride:\s*/i, ''),
          bookingId,
          listingId,
          routeData: opts.push.data,
          dedupeKey: `${type}:${user.id}:${bookingId || listingId || 'na'}`,
        };
      }
    }
    if (inApp && !transactional) {
      jobs.push(
        this.writeInApp(user.id, inApp).then((state) => {
          outcome.inApp = state;
        }),
      );
    }
    await Promise.allSettled(jobs);
    if (opts.log) await this.logNotice(opts.log.ctx, opts.log.event, outcome, opts.log.role);
    return outcome;
  }

  private async loadBooking(bookingId: string): Promise<BookingNotificationContext | null> {
    const booking = await this.bookings.findOne({
      where: { id: bookingId },
      relations: ['guest', 'host', 'listing'],
    });
    if (!booking) {
      this.log.warn(`loadBooking: booking not found id=${bookingId}`);
      return null;
    }
    const ctx = BookingNotificationContext.fromEntity(booking);
    if (!ctx) {
      this.log.warn(
        `loadBooking: missing guest/host relations id=${bookingId}`,
      );
    }
    return ctx;
  }

  /** Guest: email+sms+push. Host: email+push+sms. */
  bookingCreated(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const renterSms = SmsCopy.bookingCreatedGuest();
        const hostSms = SmsCopy.bookingCreatedHost(ctx.guest.firstName ?? 'Guest');
        // Isolate channels so one Pinpoint failure cannot skip the other party.
        try {
          await this.notifyUser(ctx.guest, {
            log: { ctx, event: 'booking_created', role: 'guest' },
            sms: renterSms,
            email: {
              template: TemplateName.YouSentAReservationRequest,
              vars: requestGuestEmailVars(ctx, this.webOrigin()),
            },
            push: { body: renterSms },
          });
        } catch (err) {
          this.log.warn(
            `bookingCreated guest notify failed id=${bookingId}`,
            err instanceof Error ? err.stack : err,
          );
        }
        try {
          await this.notifyUser(ctx.host, {
            log: { ctx, event: 'booking_created', role: 'host' },
            sms: hostSms,
            email: {
              template: TemplateName.BookingRequest,
              vars: requestHostEmailVars(ctx, this.webOrigin()),
            },
            push: {
              body: hostSms,
              data: {
                type: 'booking_request',
                bookingId,
                role: 'host',
                title: `New request · ${shortVehicleName(ctx.vehicleLabel())}`,
              },
            },
          });
        } catch (err) {
          this.log.warn(
            `bookingCreated host notify failed id=${bookingId}`,
            err instanceof Error ? err.stack : err,
          );
        }
      })(),
    );
  }

  /** Push + inbox row for the guest. Tapping either opens the trip (data.type + bookingId + role). */
  private guestNotice(ctx: BookingNotificationContext, kind: GuestNoticeKind) {
    const dates = (ctx.booking.bookingDates ?? {}) as { start?: number; end?: number };
    const copy = guestNoticeCopy(kind, {
      hostFirstName: ctx.host.firstName ?? '',
      vehicle: ctx.vehicleLabel(),
      range: shortInboxTripRange(Number(dates.start) || 0, Number(dates.end) || 0, ctx.tz),
    });
    const bookingId = ctx.booking.id;
    const data = { type: copy.type, bookingId, role: 'guest', title: copy.title };
    return {
      copy,
      opts: {
        topic: 'trips' as const,
        log: { ctx, event: kind, role: 'guest' as const },
        push: { body: copy.pushBody, data },
        inApp: {
          type: copy.type,
          title: copy.title,
          body: copy.inboxBody,
          bookingId,
          listingId: ctx.booking.listingId,
          routeData: data,
          dedupeKey: `${copy.type}:${bookingId}:guest`,
        },
      },
    };
  }

  /** One row per channel (email, push, inbox) in the admin "Notifications sent" list. */
  private async logNotice(
    ctx: BookingNotificationContext,
    event: string,
    outcome: NotifyOutcome,
    role: 'guest' | 'host' = 'guest',
  ): Promise<void> {
    const base = {
      bookingId: ctx.booking.id,
      listingId: ctx.booking.listingId,
      hostMemberId: ctx.host.id,
      guestMemberId: ctx.guest.id,
      stripeRefundId: null,
      event,
    };
    try {
      if (outcome.email !== 'none') {
        await this.appendDispatchLog({
          ...base,
          channel: 'email',
          status: outcome.email === 'sent' ? 'sent' : outcome.email === 'failed' ? 'failed' : 'skipped',
          reason:
            outcome.email === 'off'
              ? 'email_off'
              : outcome.email === 'no_address'
                ? 'no_email'
                : outcome.email === 'bounced'
                  ? 'address_bounced'
                  : outcome.email === 'failed'
                    ? 'email_failed'
                    : null,
          detail: { role, template: outcome.emailTemplate },
        });
      }
      if (outcome.inApp !== 'none') {
        await this.appendDispatchLog({
          ...base,
          channel: 'in_app',
          status: outcome.inApp === 'failed' ? 'failed' : outcome.inApp === 'duplicate' ? 'skipped' : 'sent',
          reason: outcome.inApp === 'duplicate' ? 'already_sent' : null,
          detail: { role },
        });
      }
      if (outcome.push !== 'none') {
        await this.appendDispatchLog({
          ...base,
          channel: 'push',
          status: outcome.push === 'sent' ? 'sent' : outcome.push === 'failed' ? 'failed' : 'skipped',
          reason:
            outcome.push === 'no_token' ? 'no_push_token' : outcome.push === 'off' ? 'push_off' : null,
          detail: { role },
        });
      }
    } catch (err) {
      this.log.warn(
        `notice log failed id=${ctx.booking.id}`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  /**
   * Guest + host: email+sms+push. The guest also gets an inbox row and a push that opens the trip
   * (the same for a host accept and an instant-book confirm).
   */
  bookingApproved(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const renterSms = SmsCopy.bookingApprovedGuest(
          ctx.host.firstName ?? 'Host',
          ctx.startLabel(),
          ctx.endLabel(),
        );
        const hostSms = SmsCopy.bookingApprovedHost(
          ctx.guest.firstName ?? 'Guest',
          ctx.startLabel(),
          ctx.endLabel(),
        );
        const notice = this.guestNotice(ctx, 'booking_approved');
        await this.notifyUser(ctx.guest, {
          sms: renterSms,
          email: {
            template: TemplateName.BookingRequestConfirmedGuest,
            vars: approvedGuestEmailVars(ctx, this.webOrigin()),
          },
          ...notice.opts,
        });
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'booking_approved', role: 'host' },
          sms: hostSms,
          email: {
            template: TemplateName.ConfirmedBookingRequestHost,
            vars: approvedHostEmailVars(ctx, this.webOrigin()),
          },
          push: {},
        });
      })(),
    );
  }

  /** Guest: email+sms+push. Host: email+sms+push. */
  bookingDenied(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const guestSms = SmsCopy.bookingDeniedGuest(ctx.host.firstName ?? 'Host');
        const hostSms = SmsCopy.bookingDeniedHost(ctx.guest.firstName ?? 'Guest');
        try {
          const notice = this.guestNotice(ctx, 'booking_denied');
          await this.notifyUser(ctx.guest, {
            sms: guestSms,
            email: {
              template: TemplateName.YourBookingRequestWasDenied,
              vars: deniedGuestEmailVars(ctx, this.webOrigin()),
            },
            ...notice.opts,
          });
        } catch (err) {
          this.log.warn(
            `bookingDenied guest notify failed id=${bookingId}`,
            err instanceof Error ? err.stack : err,
          );
        }
        try {
          await this.notifyUser(ctx.host, {
            log: { ctx, event: 'booking_denied', role: 'host' },
            sms: hostSms,
            email: {
              template: TemplateName.YouDeniedABookingRequest,
              vars: deniedHostEmailVars(ctx, this.webOrigin()),
            },
            push: {},
          });
        } catch (err) {
          this.log.warn(
            `bookingDenied host notify failed id=${bookingId}`,
            err instanceof Error ? err.stack : err,
          );
        }
      })(),
    );
  }

  /** Both people: text, push, and an in-app note. The expired emails send only when branded v2 is on. */
  bookingRequestExpired(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const guestSms = SmsCopy.bookingRequestExpiredGuest();
        const hostSms = SmsCopy.bookingRequestExpiredHost(ctx.guest.firstName ?? 'Guest');
        const data = { type: 'request_expired', bookingId };
        const v2 = this.brandedV2();
        try {
          const notice = this.guestNotice(ctx, 'request_expired');
          await this.notifyUser(ctx.guest, {
            sms: guestSms,
            ...notice.opts,
            email: v2
              ? {
                  template: TemplateName.BookingRequestExpiredGuest,
                  vars: expiredGuestEmailVars(ctx, this.webOrigin()),
                }
              : undefined,
          });
        } catch (err) {
          this.log.warn(
            `request expired guest notify failed id=${bookingId}`,
            err instanceof Error ? err.message : err,
          );
        }
        try {
          if (v2 && ctx.host.email) {
            await this.emailTemplateLogged(
              ctx,
              'request_expired',
              'host',
              ctx.host.email,
              TemplateName.BookingRequestExpiredHost,
              expiredHostEmailVars(ctx, this.webOrigin()),
            );
          }
          await this.notifyUser(ctx.host, {
            log: { ctx, event: 'request_expired', role: 'host' },
            sms: hostSms,
            push: { body: hostSms, data },
            inApp: {
              type: 'request_expired',
              title: 'Request expired',
              body: hostSms,
              bookingId,
              listingId: ctx.booking.listingId,
              routeData: data,
              dedupeKey: `request-expired-${bookingId}-host`,
            },
          });
        } catch (err) {
          this.log.warn(
            `request expired host notify failed id=${bookingId}`,
            err instanceof Error ? err.message : err,
          );
        }
      })(),
    );
  }

  /** Guest: email+sms. Host: email+sms+push. */
  bookingCheckedIn(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        await this.notifyUser(ctx.guest, {
          log: { ctx, event: 'trip_checked_in', role: 'guest' },
          sms: SmsCopy.bookingCheckedInGuest(ctx.host.firstName ?? 'Host'),
          email: {
            template: TemplateName.YoureCheckedInGuest,
            vars: checkedInGuestEmailVars(ctx, this.webOrigin()),
          },
        });
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'trip_checked_in', role: 'host' },
          sms: SmsCopy.bookingCheckedInHost(ctx.guest.firstName ?? 'Guest'),
          email: {
            template: TemplateName.GuestHasCheckedInUsingYourRide,
            vars: checkedInHostEmailVars(ctx, this.webOrigin()),
          },
          push: {},
        });
      })(),
    );
  }

  /** Guest: email+sms. Host: email+sms+push. */
  bookingCheckedOut(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        await this.notifyUser(ctx.guest, {
          log: { ctx, event: 'trip_checked_out', role: 'guest' },
          sms: SmsCopy.bookingCheckedOutGuest(ctx.host.firstName ?? 'Host'),
          email: {
            template: TemplateName.YoureCheckedOutGuest,
            vars: checkedOutGuestEmailVars(ctx, this.webOrigin()),
          },
        });
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'trip_checked_out', role: 'host' },
          sms: SmsCopy.bookingCheckedOutHost(ctx.guest.firstName ?? 'Guest'),
          email: {
            template: TemplateName.GuestCheckedOutOfYourRide,
            vars: checkedOutHostEmailVars(ctx, this.webOrigin()),
          },
          push: {
            body: inspectionReadyBody(ctx.guest.firstName ?? 'Your guest', ctx.vehicleLabel()),
            data: { type: 'inspection_ready', bookingId, role: 'host' },
          },
        });
      })(),
    );
  }

  /** Guest + host: email only. */
  reviewReminder(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const trip = {
          hostFirst: ctx.host.firstName ?? '',
          guestFirst: ctx.guest.firstName ?? '',
          hostAvatar: ctx.host.avatarUrl ?? '',
          guestAvatar: ctx.guest.avatarUrl ?? '',
          vehicle: ctx.vehicleLabel(),
          cover: ctx.baseBookingVars()['Vehicle.CoverImage']?.[0] ?? '',
          dateRange: ctx.dateRangeShort(),
          bookingId: String(ctx.booking.id),
          webOrigin: this.webOrigin(),
        };
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'review_reminder', role: 'host' },
          email: { template: TemplateName.WriteAReviewForGuestName, vars: reviewReminderHostVars(trip) },
        });
        await this.notifyUser(ctx.guest, {
          log: { ctx, event: 'review_reminder', role: 'guest' },
          email: { template: TemplateName.WriteAReviewGuest, vars: reviewReminderGuestVars(trip) },
        });
      })(),
    );
  }

  /** Host: email only. */
  reviewByGuest(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const vars = withReviewReceivedV2(ctx.reviewReceivedVars('guest'), {
          vehicle: ctx.vehicleLabel(),
          bookingId: String(ctx.booking.id),
          webOrigin: this.webOrigin(),
        });
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'review_received', role: 'host' },
          email: { template: TemplateName.GuestNameWroteAReview, vars },
        });
      })(),
    );
  }

  /** Guest: email only. */
  reviewByHost(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const vars = withReviewReceivedV2(ctx.reviewReceivedVars('host'), {
          vehicle: ctx.vehicleLabel(),
          bookingId: String(ctx.booking.id),
          webOrigin: this.webOrigin(),
        });
        await this.notifyUser(ctx.guest, {
          log: { ctx, event: 'review_received', role: 'guest' },
          email: { template: TemplateName.HostWroteYouAReview, vars },
        });
      })(),
    );
  }

  /** Guest + host: email+sms+push. */
  tripBeginningSoon(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const guestSms = SmsCopy.tripBeginningSoonGuest();
        const hostSms = SmsCopy.tripBeginningSoonHost();
        await this.notifyUser(ctx.guest, {
          log: { ctx, event: 'trip_beginning_soon', role: 'guest' },
          sms: guestSms,
          email: {
            template: TemplateName.YourTripIsBeginningSoonGuest,
            vars: tripBeginningGuestEmailVars(ctx, this.webOrigin()),
          },
          push: { body: guestSms },
        });
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'trip_beginning_soon', role: 'host' },
          sms: hostSms,
          email: {
            template: TemplateName.TripBeginningSoonHost,
            vars: tripBeginningHostEmailVars(ctx, this.webOrigin()),
          },
          push: { body: hostSms },
        });
      })(),
    );
  }

  /** Guest + host: email+sms+push. */
  tripEndingSoon(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const guestSms = SmsCopy.tripEndingSoonGuest(ctx.host.firstName ?? 'Host');
        const hostSms = SmsCopy.tripEndingSoonHost(ctx.guest.firstName ?? 'Guest');
        await this.notifyUser(ctx.guest, {
          log: { ctx, event: 'trip_ending_soon', role: 'guest' },
          sms: guestSms,
          email: {
            template: TemplateName.YourTripIsEndingSoonGuest,
            vars: tripEndingGuestEmailVars(ctx, this.webOrigin()),
          },
          push: {
            body: returnSoonBody(Number((ctx.booking.bookingDates as { end?: number })?.end), ctx.tz),
            data: { type: 'return_soon', bookingId },
          },
        });
        await this.notifyUser(ctx.host, {
          log: { ctx, event: 'trip_ending_soon', role: 'host' },
          sms: hostSms,
          email: {
            template: TemplateName.YourTripIsEndingSoonHost,
            vars: tripEndingHostEmailVars(ctx, this.webOrigin()),
          },
          push: { body: hostSms },
        });
      })(),
    );
  }

  /** Guest: email+sms+push. */
  newMessageFromHost(bookingId: string, message: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        await this.notifyUser(ctx.guest, {
          sms: SmsCopy.newMessageFromHost(ctx.host.firstName ?? 'Host', message),
          email: {
            template: TemplateName.NewMessageFromHost,
            vars: newMessageToGuestVars({
              hostFirst: ctx.host.firstName ?? '',
              guestFirst: ctx.guest.firstName ?? '',
              vehicle: ctx.vehicleLabel(),
              cover: ctx.baseBookingVars()['Vehicle.CoverImage']?.[0] ?? '',
              message,
              webOrigin: this.webOrigin(),
            }),
          },
          push: {},
        });
      })(),
    );
  }

  /** Host: email+sms+push. */
  newMessageFromGuest(bookingId: string, message: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        await this.notifyUser(ctx.host, {
          sms: SmsCopy.newMessageFromGuest(ctx.guest.firstName ?? 'Guest', message),
          email: {
            template: TemplateName.NewMessageFromGuest,
            vars: newMessageToHostVars({
              hostFirst: ctx.host.firstName ?? '',
              guestFirst: ctx.guest.firstName ?? '',
              vehicle: ctx.vehicleLabel(),
              cover: ctx.baseBookingVars()['Vehicle.CoverImage']?.[0] ?? '',
              message,
              webOrigin: this.webOrigin(),
            }),
          },
          push: {},
        });
      })(),
    );
  }

  /** License outcome — always email/SMS/push (legacy auth notifications ignored prefs). */
  licenseApproved(userId: string): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const vars = licenseApprovedVars(user.firstName ?? '', this.webOrigin());
        await this.notifyUser(user, {
          sms: SmsCopy.licenseApproved(),
          email: { template: TemplateName.LicenseApproved, vars },
          push: {},
          transactional: true,
        });
      })(),
    );
  }

  /**
   * Guest only. A request saved during licence review was cancelled
   * before the host was told.
   */
  savedRequestCancelled(bookingId: string, reason: 'licence' | 'payment'): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const sms =
          reason === 'payment'
            ? SmsCopy.savedRequestCancelledPayment()
            : SmsCopy.savedRequestCancelledLicence();
        const subject =
          reason === 'payment'
            ? "Your saved request was cancelled"
            : "Your saved request was cancelled";
        const body =
          reason === 'payment'
            ? "We couldn't take payment for the trip you saved, so it was cancelled. The host was not notified. You can request the ride again once your card works."
            : "Your licence wasn't approved, so the trip you saved was cancelled. The host was not notified.";
        await this.notifyUser(ctx.guest, {
          sms,
          push: { body: sms, data: { type: 'saved_request_cancelled', bookingId } },
          transactional: true,
        });
        if (ctx.guest.email?.trim()) {
          await this.pinpoint.sendSimpleEmail(ctx.guest.email, subject, body);
        }
      })(),
    );
  }

  /** License outcome — always email/SMS/push (legacy auth notifications ignored prefs). */
  licenseDenied(userId: string): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const vars = licenseDeniedVars(user.firstName ?? '', this.webOrigin());
        await this.notifyUser(user, {
          sms: SmsCopy.licenseDenied(),
          email: { template: TemplateName.LicenseDenied, vars },
          push: {},
          transactional: true,
        });
      })(),
    );
  }

  listingApproved(listing: ListingEntity): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: listing.hostUserId } });
        if (!user) return;
        const vars = listingApprovedVars(user.firstName ?? '', listing, this.webOrigin());
        await this.notifyUser(user, {
          sms: SmsCopy.listingApproved(),
          email: { template: TemplateName.ListingApproved, vars },
          push: {},
        });
      })(),
    );
  }

  listingDenied(hostUserId: string, listing?: ListingEntity): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: hostUserId } });
        if (!user) return;
        const vars = listingDeniedVars(user.firstName ?? '', listing, this.webOrigin());
        await this.notifyUser(user, {
          sms: SmsCopy.listingDenied(),
          email: { template: TemplateName.ListingDenied, vars },
          push: {},
        });
      })(),
    );
  }

  newListingCreated(listingId: string): void {
    this.run(
      (async () => {
        const listing = await this.listings.findOne({
          where: { id: listingId },
          relations: ['host'],
        });
        if (!listing?.host) return;
        const host = listing.host;
        const adminBase = adminBaseUrl(this.config);
        const vd = (listing.vehicleData ?? {}) as Record<string, unknown>;
        const vehicle = vehicleLabel(vd, listing.title);
        const photoCount = Array.isArray(listing.photos) ? listing.photos.length : 0;
        const features = Array.isArray(listing.carFeatures)
          ? listing.carFeatures.join(', ')
          : '';
        const body = [
          `${host.firstName} wants to list a vehicle`,
          '',
          'Host',
          lines([
            ['first name', host.firstName],
            ['last name', host.lastName],
            ['email', host.email],
            ['phone', host.phone],
            [
              'address',
              [
                host.addressLine,
                host.addressCity,
                host.addressProvince,
                host.addressCountry,
              ]
                .filter(Boolean)
                .join(', '),
            ],
            ['profile link', `${adminBase}/members/profile/info/${host.id}`],
          ]),
          '',
          'Listing',
          lines([
            ['listing id', listing.id],
            ['title', listing.title],
            ['vehicle', vehicle],
            ['year', vd.year as string | undefined],
            ['make', vd.make as string | undefined],
            ['model', vd.model as string | undefined],
            ['trim', vd.trim as string | undefined],
            ['vehicle type', listing.vehicleType],
            ['VIN', listing.vin],
            ['license plate', listing.licensePlate],
            ['license province', listing.licenseProvince],
            ['city', listing.city],
            ['pickup address', listing.pickupAddress],
            ['price per day', `$${listing.pricePerDay}`],
            ['weekly discount', listing.weeklyDiscount],
            ['monthly discount', listing.monthlyDiscount],
            ['delivery price', listing.deliveryPrice != null ? `$${listing.deliveryPrice}` : null],
            ['daily km', listing.dailyKm],
            ['instant booking', listing.instantBooking],
            ['published', listing.published],
            ['active', listing.active],
            ['photos', photoCount],
            ['features', features],
            ['listing link', `${adminBase}/members/profile/car/info/${listing.id}`],
            ['created at', listing.createdAt?.toISOString?.() ?? String(listing.createdAt)],
          ]),
        ].join('\n');
        await this.pinpoint.sendSimpleAdminEmail(
          `new listing — ${vehicle || listing.title}`,
          body.trim(),
        );
      })(),
    );
  }

  /**
   * Transactional — always email.
   * Link opens the website reset page (same pattern as verify-email). Branch
   * deep links are retired — they only showed the "Get the App" download screen.
   */
  passwordRecovery(user: Recipient, token: string): void {
    this.run(
      (async () => {
        const vars = passwordRecoveryVars(
          user.firstName ?? '',
          `${this.webOrigin()}/reset-password?token=${encodeURIComponent(token)}`,
        );
        await this.notifyUser(user, {
          email: { template: TemplateName.PasswordRecovery, vars },
          transactional: true,
        });
      })(),
    );
  }

  newPaymentMethod(userId: string, card?: { brand?: string; createdAtMs?: number }): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const vars = newPaymentMethodVars({
          firstName: user.firstName ?? '',
          brand: card?.brand,
          createdAtMs: card?.createdAtMs,
          webOrigin: this.webOrigin(),
        });
        await this.notifyUser(user, {
          sms: SmsCopy.paymentMethodAdded(),
          email: { template: TemplateName.AccountActivityNewPaymentMethod, vars },
          push: {},
        });
      })(),
    );
  }

  paymentMethodRemoved(
    userId: string,
    card?: {
      brand?: string;
      last4?: string;
      newDefaultBrand?: string | null;
      newDefaultLast4?: string | null;
    },
  ): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const brand = card?.brand ?? 'Card';
        const last4 = card?.last4 ? ` •••• ${card.last4}` : '';
        const label = `${brand}${last4}`;
        const sms = SmsCopy.paymentMethodRemoved(label);
        await this.notifyUser(user, {
          sms,
          push: { body: sms, data: { type: 'paymentMethodRemoved' } },
        });
        try {
          await this.inApp.insert({
            userId,
            type: 'paymentMethodRemoved',
            title: 'Card removed',
            body: sms.replace(/^Rent Your Ride:\s*/, ''),
            bookingId: null,
            listingId: null,
            dedupeKey: `paymentMethodRemoved:${userId}:${brand}:${card?.last4 ?? ''}:${Date.now()}`,
            readAt: null,
          });
        } catch (err) {
          if (!isUniqueViolation(err)) throw err;
        }
      })(),
    );
  }

  /** Guest charged on fallback default after the trip card failed. */
  paymentFallbackUsed(userId: string, card?: { brand?: string; last4?: string }): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const brand = card?.brand ?? 'Card';
        const last4 = card?.last4 ? ` •••• ${card.last4}` : '';
        const sms = SmsCopy.paymentFallbackUsed(`${brand}${last4}`);
        await this.notifyUser(user, {
          sms,
          push: { body: sms, data: { type: 'paymentFallbackUsed' } },
        });
        if (this.brandedV2() && user.email) {
          await this.pinpoint.sendTemplateEmail(
            user.email,
            TemplateName.BackupCardCharged,
            backupCardChargedVars({
              firstName: user.firstName ?? '',
              brand: card?.brand,
              last4: card?.last4,
              webOrigin: this.webOrigin(),
            }),
          );
        }
      })(),
    );
  }

  creditEarned(
    userId: string,
    opts: { amountDollars: number; reason?: string },
  ): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const amountLabel = `$${Number(opts.amountDollars).toFixed(2)}`;
        const sms = SmsCopy.creditEarned(amountLabel);
        await this.notifyUser(user, {
          sms,
          push: {
            body: sms,
            data: { type: 'creditEarned', amount: String(opts.amountDollars) },
          },
        });
        try {
          await this.inApp.insert({
            userId,
            type: 'creditEarned',
            title: 'Travel credit earned',
            body: opts.reason
              ? `${amountLabel} — ${opts.reason}`
              : `You earned ${amountLabel} travel credit.`,
            bookingId: null,
            listingId: null,
            dedupeKey: `creditEarned:${userId}:${opts.amountDollars}:${Date.now()}`,
            readAt: null,
          });
        } catch (err) {
          if (!isUniqueViolation(err)) throw err;
        }
      })(),
    );
  }

  /** Redesigned emails. Off keeps today's plain text and does not send brand-new templates. */
  private brandedV2(): boolean {
    return brandedEmailsV2Enabled(this.config.get<string>('BRANDED_EMAILS_V2'));
  }

  /** Public marketing / customer website origin (no trailing slash). */
  private webOrigin(): string {
    return publicWebOrigin({
      get: (key) => this.config.get<string>(key),
    });
  }

  /**
   * Transactional — always email. Auth awaits this result so registration no
   * longer loses delivery failures inside the generic background dispatcher.
   *
   * Link opens the website verify page (Airbnb/Turo-style one-click). Mobile
   * still benefits: verifying in the browser marks the account verified for the app too.
   */
  async verifyEmail(
    user: Recipient,
    token: string,
    code?: string,
  ): Promise<boolean> {
    const vars = verifyEmailVars({
      firstName: user.firstName ?? '',
      email: user.email,
      link: `${this.webOrigin()}/verify-email?token=${encodeURIComponent(token)}`,
      code,
    });
    return this.pinpoint.sendTemplateEmail(
      user.email,
      TemplateName.VerifyEmail,
      vars,
    );
  }

  /**
   * Transactional — confirm a pending email change.
   * Reuses VerifyEmail Pinpoint template; link opens the change-confirm page
   * (web + custom-scheme deep link into the app).
   */
  async confirmEmailChange(
    user: Recipient,
    newEmail: string,
    token: string,
  ): Promise<boolean> {
    const vars = verifyEmailVars({
      firstName: user.firstName ?? '',
      email: newEmail,
      link: `${this.webOrigin()}/confirm-email-change?token=${encodeURIComponent(token)}`,
    });
    return this.pinpoint.sendTemplateEmail(
      newEmail,
      TemplateName.VerifyEmail,
      vars,
    );
  }

  /**
   * Transactional — sent once, right after the user verifies their email.
   * Matches legacy timing: signup sends VerifyEmail, verification sends Welcome.
   */
  async emailVerifiedWelcome(user: Recipient): Promise<boolean> {
    const vars = welcomeEmailVars(user.firstName ?? '', this.webOrigin());
    return this.pinpoint.sendTemplateEmail(
      user.email,
      TemplateName.Welcome,
      vars,
    );
  }

  /** Host: a snoozed ride is back on the market. */
  listingUnsnoozed(user: Recipient, listingId: string): void {
    const body = 'Your ride is listed again.';
    this.run(
      this.notifyUser(user, {
        push: { body, data: { type: 'listing_unsnoozed', listingId, role: 'host' } },
      }),
    );
  }

  /** Host: Stripe listed something currently or past due on the payout account. */
  payoutRequirementDue(user: Recipient): void {
    const body = 'Stripe needs one more thing before it can send your earnings.';
    this.run(
      (async () => {
        await this.notifyUser(user, {
          transactional: true,
          push: { body, data: { type: 'payout_requirement', role: 'host' } },
        });
        if (this.brandedV2() && user.email) {
          await this.pinpoint.sendTemplateEmail(
            user.email,
            TemplateName.PayoutSetupNeeded,
            payoutSetupNeededVars({
              hostFirst: user.firstName ?? '',
              webOrigin: this.webOrigin(),
            }),
          );
        }
      })(),
    );
  }

  /** Host: the final payout is waiting on a breakdown report. */
  breakdownPayoutHeld(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const body = "We're holding this trip's payout while we look at a breakdown report.";
        await this.notifyUser(ctx.host, {
          topic: 'trips',
          push: { body, data: { type: 'breakdown_payout_held', bookingId, role: 'host' } },
        });
      })(),
    );
  }

  /** Host: support decided, or the 72-hour hold ran out, and the final payout can go. */
  breakdownPayoutReleased(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const body = "The breakdown review is done. The rest of this trip's earnings are on the way.";
        await this.notifyUser(ctx.host, {
          topic: 'trips',
          push: { body, data: { type: 'breakdown_payout_released', bookingId, role: 'host' } },
        });
      })(),
    );
  }

  /** Host: push and email when the guest was charged but the payout could not be sent. */
  payoutSetupNeeded(bookingId: string, hostCents: number): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const body = payoutSetupBody(ctx.guest.firstName ?? 'your guest', hostCents);
        await this.notifyUser(ctx.host, {
          transactional: true,
          push: { body, data: { type: 'payout_setup', bookingId, role: 'host' } },
        });
        if (this.brandedV2()) {
          await this.emailTemplateLogged(
            ctx,
            'payout_setup',
            'host',
            ctx.host.email,
            TemplateName.PayoutSetupNeeded,
            payoutSetupNeededVars({
              hostFirst: ctx.host.firstName ?? '',
              guestFirst: ctx.guest.firstName || 'your guest',
              hostCents,
              webOrigin: this.webOrigin(),
            }),
          );
        } else {
          await this.emailPlainLogged(ctx, 'payout_setup', 'host', ctx.host.email, 'Finish payout setup', body);
        }
      })(),
    );
  }

  /** Guest: push and email when a trip that never started is closed as a no-show. */
  guestDidNotShow(bookingId: string, guestCents: number): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const body = guestNoShowBody(guestCents);
        await this.notifyUser(ctx.guest, {
          transactional: true,
          push: { body, data: { type: 'guest_no_show', bookingId, role: 'guest' } },
        });
        await this.emailPlainLogged(ctx, 'guest_no_show', 'guest', ctx.guest.email, "You didn't show up", body);
      })(),
    );
  }

  /** Guest: push when the host cancels. Branded v2 replaces the plain-text email. */
  bookingCancelledByHost(bookingId: string, money?: CancelEmailMoney): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const body = hostCancelledBody(ctx.host.firstName ?? 'Your host', ctx.vehicleLabel());
        const range = shortInboxTripRange(
          Number((ctx.booking.bookingDates as { start?: number })?.start) || 0,
          Number((ctx.booking.bookingDates as { end?: number })?.end) || 0,
        );
        const inboxBody = inboxTripLine('Host cancelled', ctx.vehicleLabel(), range);
        await this.notifyUser(ctx.guest, {
          topic: 'trips',
          log: { ctx, event: 'booking_cancelled_by_host', role: 'guest' },
          push: {
            body,
            data: { type: 'booking_cancelled_by_host', bookingId, title: 'Trip cancelled' },
          },
          inApp: {
            type: 'booking_cancelled_by_host',
            title: 'Trip cancelled',
            body: inboxBody,
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'booking_cancelled_by_host', bookingId },
            dedupeKey: `booking_cancelled_by_host:${bookingId}`,
          },
        });
        const branded =
          this.brandedV2() && ctx.guest.email
            ? await this.emailTemplateLogged(
                ctx,
                'booking_cancelled_by_host',
                'guest',
                ctx.guest.email,
                TemplateName.HostCancelledYourTripGuest,
                hostCancelledGuestEmailVars(ctx, this.webOrigin(), money),
              )
            : false;
        if (!branded) await this.emailPlainLogged(ctx, 'booking_cancelled_by_host', 'guest', ctx.guest.email, 'Trip cancelled', body);
      })(),
    );
  }

  /** Guest: trip cancelled (by guest) — refund amount, trips topic, email + push + in-app. */
  guestTripCancelled(bookingId: string, refundCents: number, money?: CancelEmailMoney): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const refundLabel = moneyLabel(Math.max(0, refundCents));
        const range = shortInboxTripRange(
          Number((ctx.booking.bookingDates as { start?: number })?.start) || 0,
          Number((ctx.booking.bookingDates as { end?: number })?.end) || 0,
        );
        const title = 'Trip cancelled';
        const pushBody =
          refundCents > 0
            ? `Your trip was cancelled. You'll get ${refundLabel} back.`
            : 'Your trip was cancelled. No refund applies for this cancellation.';
        const inboxBody = inboxTripLine(
          refundCents > 0 ? `Cancelled · ${refundLabel} back` : 'Cancelled',
          ctx.vehicleLabel(),
          range,
        );
        await this.notifyUser(ctx.guest, {
          topic: 'trips',
          log: { ctx, event: 'guest_trip_cancelled', role: 'guest' },
          push: {
            body: pushBody,
            data: { type: 'guest_trip_cancelled', bookingId, title },
          },
          inApp: {
            type: 'guest_trip_cancelled',
            title,
            body: inboxBody,
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'guest_trip_cancelled', bookingId },
            dedupeKey: `guest_trip_cancelled:${bookingId}`,
          },
        });
        const branded =
          this.brandedV2() && ctx.guest.email
            ? await this.emailTemplateLogged(
                ctx,
                'guest_trip_cancelled',
                'guest',
                ctx.guest.email,
                TemplateName.YouCancelledYourTripGuest,
                guestCancelledEmailVars(ctx, this.webOrigin(), money),
              )
            : false;
        if (!branded) await this.emailPlainLogged(ctx, 'guest_trip_cancelled', 'guest', ctx.guest.email, title, pushBody);
      })(),
    );
  }

  /**
   * Host notify when a guest cancels a trip that was never confirmed.
   * Confirmed trips use notifyHostConfirmedTripCancelled (email + push + in-app + sms).
   * Unconfirmed: in-app + push always; branded email only when v2 is on.
   */
  guestCancelledUnconfirmedHost(bookingId: string, money?: CancelEmailMoney): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const guestFirst = ctx.guest.firstName?.trim() || 'Your guest';
        const vehicle = ctx.vehicleLabel();
        const range = shortInboxTripRange(
          Number((ctx.booking.bookingDates as { start?: number })?.start) || 0,
          Number((ctx.booking.bookingDates as { end?: number })?.end) || 0,
        );
        const title = 'Trip cancelled';
        const pushBody = `${guestFirst} cancelled a trip request on your ${vehicle}.`;
        const inboxBody = inboxTripLine('Guest cancelled', vehicle, range);
        await this.notifyUser(ctx.host, {
          topic: 'trips',
          log: { ctx, event: 'guest_trip_cancelled', role: 'host' },
          push: {
            body: pushBody,
            data: { type: 'guest_trip_cancelled', bookingId, title },
          },
          inApp: {
            type: 'guest_trip_cancelled',
            title,
            body: inboxBody,
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'guest_trip_cancelled', bookingId },
            dedupeKey: `guest_trip_cancelled:${bookingId}:host`,
          },
        });
        if (!this.brandedV2()) return;
        await this.emailTemplateLogged(
          ctx,
          'guest_trip_cancelled',
          'host',
          ctx.host.email,
          TemplateName.GuestCancelledTripHost,
          guestCancelledHostEmailVars(ctx, this.webOrigin(), money),
        );
      })(),
    );
  }

  /** Guest: push, in-app, and email after the host sends charges or a card is declined. */
  afterTripCharges(bookingId: string, guestCents: number, declined: boolean): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const host = ctx.host.firstName || 'Your host';
        const body = declined
          ? `We couldn’t charge your card ${moneyLabel(guestCents)} for after-trip charges. Update your card and we’ll try again.`
          : afterTripChargesBody(host, guestCents);
        const record = (ctx.booking.lifecycle as { afterTripCharges?: unknown } | null)?.afterTripCharges;
        const template = afterTripEmailTemplate(
          brandedEmailsV2Enabled(this.config.get<string>('BRANDED_EMAILS_V2')),
          record,
          declined,
        );
        if (template) {
          await this.emailTemplateLogged(
            ctx,
            'after_trip_charges',
            'guest',
            ctx.guest.email,
            template,
            afterTripChargeEmailVars(ctx, this.webOrigin(), {
              guestCents,
              declined,
              record: record as AfterTripChargeRecord,
            }),
          );
        } else {
          await this.emailPlainLogged(
            ctx,
            'after_trip_charges',
            'guest',
            ctx.guest.email,
            declined ? 'Update your card' : 'After-trip charges',
            body,
          );
        }
        await this.notifyUser(ctx.guest, {
          transactional: true,
          log: { ctx, event: 'after_trip_charges', role: 'guest' },
          email: undefined,
          push: { body, data: { type: 'after_trip_charges', bookingId } },
          inApp: {
            type: 'after_trip_charges',
            title: declined ? 'Card declined' : 'After-trip charges',
            body,
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'after_trip_charges', bookingId },
            dedupeKey: `after-trip-${bookingId}-${declined ? 'declined' : 'charged'}`,
          },
        });
      })(),
    );
  }

  /** The three extension events, in one place: the inbox row and push for one person. */
  private extensionNotice(
    ctx: BookingNotificationContext,
    ext: BookingExtensionEntity,
    kind: ExtensionNoticeKind,
    opts: { instant?: boolean } = {},
  ) {
    const role = kind.endsWith('_host') ? ('host' as const) : ('guest' as const);
    const copy = extensionNoticeCopy(kind, {
      hostFirstName: ctx.host.firstName ?? '',
      guestFirstName: ctx.guest.firstName ?? '',
      vehicle: ctx.vehicleLabel(),
      previousWhen: pushWhen(Number(ext.previousEndMs), ctx.tz),
      newWhen: pushWhen(Number(ext.newEndMs), ctx.tz),
      instant: opts.instant,
    });
    const data = {
      type: copy.type,
      bookingId: ext.bookingId,
      extensionId: ext.id,
      role,
      title: copy.title,
    };
    return {
      copy,
      opts: {
        topic: 'trips' as const,
        push: { body: copy.body, data },
        inApp: {
          type: copy.type,
          title: copy.title,
          body: copy.body,
          bookingId: ext.bookingId,
          listingId: ctx.booking.listingId,
          routeData: data,
          // One row per extension and person, so a second extension on the same trip is not dropped.
          dedupeKey: `${copy.type}:${ext.bookingId}:${ext.id}:${role}`,
        },
      },
    };
  }

  /** Guest + host: email, push and an inbox row. */
  extensionCreated(extensionId: string): void {
    this.run(
      (async () => {
        const ext = await this.loadExtension(extensionId);
        if (!ext) return;
        const ctx = BookingNotificationContext.fromEntity(ext.booking);
        if (!ctx) return;
        const guestSms = SmsCopy.extensionCreatedGuest();
        const hostSms = SmsCopy.extensionCreatedHost(ctx.guest.firstName ?? 'Guest');
        const guestVars = extensionCreatedGuestEmailVars(ctx, ext, this.webOrigin());
        const hostVars = extensionCreatedHostEmailVars(ctx, ext, this.webOrigin());
        const guestNotice = this.extensionNotice(ctx, ext, 'requested_guest');
        const hostNotice = this.extensionNotice(ctx, ext, 'requested_host');
        await this.notifyUser(ctx.guest, {
          sms: guestSms,
          email: { template: TemplateName.YouRequestedATripExtension, vars: guestVars },
          log: { ctx, event: 'extension_requested', role: 'guest' },
          ...guestNotice.opts,
        });
        await this.notifyUser(ctx.host, {
          sms: hostSms,
          email: { template: TemplateName.TripExtensionRequestHost, vars: hostVars },
          log: { ctx, event: 'extension_requested', role: 'host' },
          ...hostNotice.opts,
        });
      })(),
    );
  }

  /**
   * Guest: email, sms, push, inbox. Host: email, inbox. `instant` is an Instant Book ride, extended on the
   * spot: the guest hears "Your trip is extended", not that the host confirmed it.
   */
  extensionApproved(extensionId: string, opts: { instant?: boolean } = {}): void {
    this.run(
      (async () => {
        const ext = await this.loadExtension(extensionId);
        if (!ext) return;
        const ctx = BookingNotificationContext.fromEntity(ext.booking);
        if (!ctx) return;
        const guestSms = SmsCopy.extensionApprovedGuest(
          ctx.dateTimeLabel(Number(ext.newEndMs)),
        );
        const guestNotice = this.extensionNotice(ctx, ext, 'approved_guest', opts);
        const hostNotice = this.extensionNotice(ctx, ext, 'approved_host', opts);
        await this.notifyUser(ctx.guest, {
          sms: guestSms,
          email: {
            template: TemplateName.YourTripExtensionIsConfirmedGuest,
            vars: extensionApprovedGuestEmailVars(ctx, ext, this.webOrigin(), opts),
          },
          log: { ctx, event: 'extension_approved', role: 'guest' },
          ...guestNotice.opts,
        });
        await this.notifyUser(ctx.host, {
          email: {
            template: TemplateName.YouConfirmedATripExtension,
            vars: extensionApprovedHostEmailVars(ctx, ext, this.webOrigin(), opts),
          },
          log: { ctx, event: 'extension_approved', role: 'host' },
          ...hostNotice.opts,
          // The host chose this (or an Instant Book ride took it): an inbox row, not a buzz.
          push: undefined,
        });
      })(),
    );
  }

  /** Guest: email, sms, push, inbox. Host: email, sms, inbox. */
  extensionDenied(extensionId: string): void {
    this.run(
      (async () => {
        const ext = await this.loadExtension(extensionId);
        if (!ext) return;
        const ctx = BookingNotificationContext.fromEntity(ext.booking);
        if (!ctx) return;
        const guestVars = extensionDeniedGuestEmailVars(ctx, ext, this.webOrigin());
        const hostVars = extensionDeniedHostEmailVars(ctx, ext, this.webOrigin());
        const guestNotice = this.extensionNotice(ctx, ext, 'declined_guest');
        const hostNotice = this.extensionNotice(ctx, ext, 'declined_host');
        await this.notifyUser(ctx.guest, {
          sms: SmsCopy.extensionDeniedGuest(ctx.host.firstName ?? 'Host'),
          email: {
            template: TemplateName.YourTripExtensionRequestWasDenied,
            vars: guestVars,
          },
          log: { ctx, event: 'extension_declined', role: 'guest' },
          ...guestNotice.opts,
        });
        await this.notifyUser(ctx.host, {
          sms: SmsCopy.extensionDeniedHost(ctx.guest.firstName ?? 'Guest'),
          email: { template: TemplateName.YouHaveDeniedATripExtenison, vars: hostVars },
          log: { ctx, event: 'extension_declined', role: 'host' },
          ...hostNotice.opts,
          push: undefined,
        });
      })(),
    );
  }

  /**
   * After an admin merges two trips: the guest gets email, push and an inbox note ("We combined your trips…");
   * the host gets the same three. `bookingId` is the trip that kept going. Logged under that trip.
   */
  tripsMerged(input: {
    bookingId: string;
    newEndMs: number;
    gapCents: number;
    gapDays: number;
    /** The folded trip's own payment and its number: "Your $X payment for RYR-… now counts toward this trip." */
    movedCents?: number;
    movedTripNumber?: string;
    hostEarnMoreCents: number;
  }): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(input.bookingId);
        if (!ctx) return;
        const mail = {
          newEndMs: input.newEndMs,
          gapCents: input.gapCents,
          gapDays: input.gapDays,
          movedCents: input.movedCents ?? 0,
          movedTripNumber: input.movedTripNumber ?? '',
          hostEarnMoreCents: input.hostEarnMoreCents,
        };
        const endWhen = pushWhen(input.newEndMs, ctx.tz);
        const guestCopy = mergeGuestCopy({ endWhen, gapCents: input.gapCents });
        const hostCopy = mergeHostCopy({
          guestFirstName: ctx.guest.firstName ?? '',
          earnMoreCents: input.hostEarnMoreCents,
        });
        const row = (copy: { type: string; title: string; body: string }, role: 'guest' | 'host') => {
          const data = { type: copy.type, bookingId: ctx.booking.id, role, title: copy.title };
          return {
            topic: 'trips' as const,
            push: { body: copy.body, data },
            inApp: {
              type: copy.type,
              title: copy.title,
              body: copy.body,
              bookingId: ctx.booking.id,
              listingId: ctx.booking.listingId,
              routeData: data,
              dedupeKey: `${copy.type}:${ctx.booking.id}:${input.newEndMs}:${role}`,
            },
          };
        };
        await this.notifyUser(ctx.guest, {
          email: {
            template: TemplateName.TripsCombinedGuest,
            vars: tripsMergedEmailVars(ctx, 'guest', mail, this.webOrigin()),
          },
          log: { ctx, event: 'trips_merged', role: 'guest' },
          ...row(guestCopy, 'guest'),
        });
        await this.notifyUser(ctx.host, {
          email: {
            template: TemplateName.TripsCombinedHost,
            vars: tripsMergedEmailVars(ctx, 'host', mail, this.webOrigin()),
          },
          log: { ctx, event: 'trips_merged', role: 'host' },
          ...row(hostCopy, 'host'),
        });
      })(),
    );
  }

  private async loadExtension(extensionId: string): Promise<BookingExtensionEntity | null> {
    return this.extensions.findOne({
      where: { id: extensionId },
      relations: ['booking', 'booking.guest', 'booking.host', 'booking.listing'],
    });
  }

  async markTripReminderSent(
    bookingId: string,
    field:
      | 'beginningSoonNotifiedAt'
      | 'endingSoonNotifiedAt'
      | 'replyReminderNotifiedAt'
      | 'tripOverdueNotifiedAt',
  ): Promise<void> {
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking) return;
    booking.lifecycle = { ...(booking.lifecycle ?? {}), [field]: Date.now() };
    await this.bookings.save(booking);
  }

  /**
   * Host notify after a confirmed trip is cancelled (guest, host, or any other actor).
   * Channels run independently. Safe to call twice.
   */
  async notifyHostConfirmedTripCancelled(
    bookingId: string,
    meta: {
      previousStatus: string;
      cancelledBy: string;
      stripeRefundId?: string | null;
      cancelMoney?: CancelEmailMoney;
    },
  ): Promise<void> {
    if (!isConfirmedTripStatus(meta.previousStatus)) return;
    const ctx = await this.loadBooking(bookingId);
    if (!ctx) {
      this.log.warn(`Host cancel notify skipped; booking missing ${bookingId}`);
      return;
    }
    const copy = buildHostCancelCopy({
      hostFirstName: ctx.host.firstName ?? '',
      guestFirstName: ctx.guest.firstName ?? '',
      vehicle: ctx.vehicleLabel(),
      startLabel: ctx.startLabel(),
      endLabel: ctx.endLabel(),
      listingId: ctx.booking.listingId,
      cancelledBy: meta.cancelledBy,
      stripeRefundId: meta.stripeRefundId,
    });
    const auditBase = {
      bookingId,
      listingId: ctx.booking.listingId,
      hostMemberId: ctx.host.id,
      guestMemberId: ctx.guest.id,
      stripeRefundId: meta.stripeRefundId ?? null,
      detail: {
        cancelledBy: meta.cancelledBy,
        previousStatus: meta.previousStatus,
        stripePaymentIntentId: ctx.booking.stripePaymentIntentId,
        vehicle: ctx.vehicleLabel(),
        tripStart: ctx.startLabel(),
        tripEnd: ctx.endLabel(),
        emailTransactional: HOST_CANCEL_EMAIL_IS_TRANSACTIONAL,
      },
    };

    await dispatchIndependentChannels(HOST_CANCEL_CHANNELS, async (channel) => {
      const gate = await this.acquireHostCancelClaim(bookingId, channel);
      if (gate.action === 'skip') {
        await this.appendDispatchLog({
          ...auditBase,
          channel,
          status: 'skipped',
          reason: gate.reason ?? 'skipped',
        });
        return;
      }
      try {
        const outcome = await this.sendHostCancelChannel(channel, ctx, copy, auditBase, {
          cancelledBy: meta.cancelledBy,
          cancelMoney: meta.cancelMoney,
        });
        await this.finishHostCancelClaim(bookingId, channel, outcome.status, outcome.reason ?? null);
        await this.appendDispatchLog({
          ...auditBase,
          channel,
          status: outcome.status,
          reason: outcome.reason ?? null,
          detail: {
            ...auditBase.detail,
            role: 'host',
            ...(outcome.template ? { template: outcome.template } : {}),
          },
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : 'channel_error';
        this.log.error(`Host cancel notify ${channel} threw for ${bookingId}`, reason);
        await this.finishHostCancelClaim(bookingId, channel, 'failed', reason);
        await this.appendDispatchLog({
          ...auditBase,
          channel,
          status: 'failed',
          reason,
        });
      }
    });
  }

  /**
   * SES bounce/complaint webhook: mark matching users so we stop emailing them.
   * Does not delete or change accounts otherwise. Returns how many rows were updated.
   */
  async markEmailUndeliverable(
    email: string,
    reason: 'bounce' | 'complaint' | 'ses_suppression' = 'bounce',
  ): Promise<number> {
    const normalized = email.trim().toLowerCase();
    if (!normalized.includes('@')) return 0;
    const result = await this.users.query(
      `UPDATE users
       SET email_undeliverable = true,
           email_undeliverable_at = COALESCE(email_undeliverable_at, NOW()),
           email_undeliverable_reason = $1
       WHERE LOWER(email) = $2 AND email_undeliverable = false`,
      [reason, normalized],
    );
    // pg driver: result is [rows, rowCount] or Result; TypeORM returns affected differently by driver
    const affected = Array.isArray(result) ? Number(result[1] ?? 0) : Number(result?.affected ?? 0);
    return Number.isFinite(affected) ? affected : 0;
  }

  async listInAppForUser(userId: string) {
    const rows = await this.inApp.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      type: row.type,
      title: presentInboxTitle(row.title, row.type),
      body: presentInboxText(row.body),
      bookingId: row.bookingId,
      listingId: row.listingId,
      routeData: row.routeData ?? null,
      readAt: row.readAt ? row.readAt.getTime() : null,
      createdAt: row.createdAt.getTime(),
    }));
  }

  async unreadInAppCount(userId: string): Promise<{ count: number }> {
    const count = await this.inApp.count({
      where: { userId, readAt: IsNull() },
    });
    return { count };
  }

  async markInAppRead(userId: string, id: string): Promise<{ ok: boolean }> {
    const row = await this.inApp.findOne({ where: { id, userId } });
    if (!row) return { ok: false };
    if (!row.readAt) {
      row.readAt = new Date();
      await this.inApp.save(row);
    }
    return { ok: true };
  }

  async markAllInAppRead(userId: string): Promise<{ ok: boolean; updated: number }> {
    const result = await this.inApp
      .createQueryBuilder()
      .update(InAppNotificationEntity)
      .set({ readAt: () => 'NOW()' })
      .where('user_id = :userId', { userId })
      .andWhere('read_at IS NULL')
      .execute();
    return { ok: true, updated: result.affected ?? 0 };
  }

  async listDispatchLogForBooking(bookingId: string) {
    const rows = await this.dispatchLogs.find({
      where: { bookingId },
      order: { createdAt: 'DESC' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      event: row.event,
      templateLabel: dispatchEventLabel(
        row.event,
        typeof row.detail?.role === 'string' ? row.detail.role : null,
        row.channel === 'email' && typeof row.detail?.template === 'string' ? row.detail.template : null,
      ),
      resultLabel: dispatchResultLabel(row.status, row.reason),
      channel: row.channel,
      status: row.status,
      reason: row.reason,
      listingId: row.listingId,
      hostMemberId: row.hostMemberId,
      guestMemberId: row.guestMemberId,
      bookingId: row.bookingId,
      stripeRefundId: row.stripeRefundId,
      detail: row.detail,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  @Cron(CronExpression.EVERY_10_MINUTES)
  async retryQueuedSms(): Promise<void> {
    let due: SmsOutboxEntity[] = [];
    try {
      due = await this.smsOutbox.find({
        where: { status: 'queued', nextRetryAt: LessThanOrEqual(new Date()) },
        take: 25,
        order: { nextRetryAt: 'ASC' },
      });
    } catch (err) {
      this.log.warn('SMS outbox poll failed', err instanceof Error ? err.message : err);
      return;
    }
    for (const row of due) {
      try {
        await this.retryOneSms(row);
      } catch (err) {
        this.log.error(
          `SMS retry failed for booking ${row.bookingId}`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  private async sendHostCancelChannel(
    channel: HostCancelChannel,
    ctx: BookingNotificationContext,
    copy: ReturnType<typeof buildHostCancelCopy>,
    auditBase: {
      bookingId: string;
      listingId: string;
      hostMemberId: string;
      guestMemberId: string;
      stripeRefundId: string | null;
    },
    cancel?: { cancelledBy?: string; cancelMoney?: CancelEmailMoney },
  ): Promise<{ status: 'sent' | 'failed' | 'skipped'; reason?: string; template?: string }> {
    const tokens = channel === 'push' ? await this.pushTokens.tokensForUser(ctx.host.id) : [];
    const plan = planHostCancelNotify({
      hasEmail: !!ctx.host.email?.trim(),
      hasPhone: !!ctx.host.phone?.trim(),
      pushTokenCount: tokens.length,
    }).find((row) => row.channel === channel);
    if (plan?.action === 'skip') {
      return { status: 'skipped', reason: plan.reason };
    }

    if (channel === 'in_app') {
      await this.insertInApp(ctx, copy);
      return { status: 'sent' };
    }

    if (channel === 'push') {
      const push = await this.expoPush.send(
        tokens.map((to) => ({
          to,
          title: copy.pushTitle,
          body: copy.pushBody,
          data: {
            type: 'trip_cancelled',
            bookingId: ctx.booking.id,
            listingId: ctx.booking.listingId,
          },
        })),
      );
      for (const dead of push.deadTokens || []) {
        await this.pushTokens.unregisterToken(dead);
      }
      return push.sent
        ? { status: 'sent' }
        : { status: 'failed', reason: push.reason ?? 'push_provider_error' };
    }

    if (channel === 'email') {
      if (ctx.host.emailUndeliverable) {
        return { status: 'skipped', reason: 'address_bounced' };
      }
      // Transactional: HOST_CANCEL_EMAIL_IS_TRANSACTIONAL. Do not consult emailNotif.
      // A guest cancel uses the branded template when v2 is on; anything else stays plain text.
      if (cancel?.cancelledBy === 'guest' && this.brandedV2() && ctx.host.email) {
        const branded = await this.pinpoint.sendTemplateEmail(
          ctx.host.email,
          TemplateName.GuestCancelledTripHost,
          guestCancelledHostEmailVars(ctx, this.webOrigin(), cancel.cancelMoney),
        );
        if (branded) return { status: 'sent', template: TemplateName.GuestCancelledTripHost };
      }
      const ok = await this.pinpoint.sendSimpleEmail(
        ctx.host.email,
        copy.emailSubject,
        copy.emailBody,
      );
      return ok
        ? { status: 'sent', template: 'Plain text' }
        : { status: 'failed', reason: 'email_provider_error', template: 'Plain text' };
    }

    const sms = await this.pinpoint.sendSms(ctx.host.phone ?? '', copy.sms);
    if (sms.sent) return { status: 'sent' };
    const failure = sms.failure ?? 'provider_error';
    const errorMessage = sms.errorMessage ?? failure;
    if (smsFailureShouldQueue(failure, errorMessage)) {
      await this.enqueueHostCancelSms(ctx, copy.sms, failure, errorMessage, auditBase);
    }
    this.log.error(
      `Host cancel SMS ${failure} booking=${ctx.booking.id} listingId=${ctx.booking.listingId} hostMemberId=${ctx.host.id} guestMemberId=${ctx.guest.id} stripeRefundId=${auditBase.stripeRefundId ?? ''} ${errorMessage}`,
    );
    return { status: 'failed', reason: failure };
  }

  private async insertInApp(
    ctx: BookingNotificationContext,
    copy: ReturnType<typeof buildHostCancelCopy>,
  ): Promise<void> {
    try {
      await this.inApp.insert({
        userId: ctx.host.id,
        type: HOST_CANCEL_NOTIFY_EVENT,
        title: copy.inAppTitle,
        body: copy.inAppBody,
        bookingId: ctx.booking.id,
        listingId: ctx.booking.listingId,
        dedupeKey: inAppDedupeKey(ctx.booking.id, ctx.host.id),
        readAt: null,
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
    }
  }

  private async enqueueHostCancelSms(
    ctx: BookingNotificationContext,
    body: string,
    failureKind: string,
    errorMessage: string,
    auditBase: { stripeRefundId: string | null },
  ): Promise<void> {
    const delay = nextSmsRetryDelayMs(1);
    const nextRetryAt = new Date(Date.now() + (delay ?? 15 * 60 * 1000));
    const dedupeKey = smsOutboxDedupeKey(ctx.booking.id);
    const existing = await this.smsOutbox.findOne({ where: { dedupeKey } });
    if (existing) {
      if (existing.status === 'sent') return;
      return;
    }
    try {
      await this.smsOutbox.insert({
        dedupeKey,
        phone: ctx.host.phone ?? '',
        body,
        bookingId: ctx.booking.id,
        event: HOST_CANCEL_NOTIFY_EVENT,
        failureKind,
        status: 'queued',
        attempts: 1,
        lastError: errorMessage,
        nextRetryAt,
        listingId: ctx.booking.listingId,
        hostMemberId: ctx.host.id,
        guestMemberId: ctx.guest.id,
        stripeRefundId: auditBase.stripeRefundId,
        adminAlertedAt: null,
        exhaustedAlertedAt: null,
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      return;
    }
    await this.alertSmsFailure(ctx, failureKind, errorMessage, auditBase.stripeRefundId, false);
    await this.smsOutbox.update({ dedupeKey }, { adminAlertedAt: new Date() });
  }

  private async alertSmsFailure(
    ctx: BookingNotificationContext,
    failureKind: string,
    errorMessage: string,
    stripeRefundId: string | null,
    exhausted: boolean,
  ): Promise<void> {
    const subject = exhausted
      ? 'SMS retries exhausted: host trip-cancel notify'
      : `SMS failed: host trip-cancel notify (${failureKind})`;
    const body = [
      exhausted
        ? 'Queued SMS retries for a confirmed-trip cancellation are exhausted.'
        : 'SMS for a confirmed-trip cancellation failed and was queued for retry.',
      'The SMS spend cap was not changed (RYRA-408).',
      `bookingId: ${ctx.booking.id}`,
      `listingId: ${ctx.booking.listingId}`,
      `hostMemberId: ${ctx.host.id}`,
      `guestMemberId: ${ctx.guest.id}`,
      `stripeRefundId: ${stripeRefundId ?? ''}`,
      `failure: ${failureKind}`,
      `error: ${errorMessage}`,
    ].join('\n');
    try {
      await this.pinpoint.sendSimpleAdminEmail(subject, body);
    } catch (err) {
      this.log.error('Admin SMS-failure email threw', err instanceof Error ? err.message : err);
    }
  }

  private async retryOneSms(row: SmsOutboxEntity): Promise<void> {
    const result = await this.pinpoint.sendSms(row.phone, row.body);
    if (result.sent) {
      row.status = 'sent';
      row.lastError = null;
      await this.smsOutbox.save(row);
      await this.finishHostCancelClaim(row.bookingId, 'sms', 'sent', null);
      await this.appendDispatchLog({
        bookingId: row.bookingId,
        listingId: row.listingId,
        hostMemberId: row.hostMemberId,
        guestMemberId: row.guestMemberId,
        stripeRefundId: row.stripeRefundId,
        channel: 'sms',
        status: 'sent',
        reason: 'retry',
        detail: { outboxId: row.id, attempts: row.attempts },
      });
      this.log.log(
        `Host cancel SMS retry sent booking=${row.bookingId} listingId=${row.listingId ?? ''} hostMemberId=${row.hostMemberId ?? ''}`,
      );
      return;
    }
    const errorMessage = result.errorMessage ?? result.failure ?? 'provider_error';
    row.attempts += 1;
    row.lastError = errorMessage;
    const delay = nextSmsRetryDelayMs(row.attempts);
    if (delay == null) {
      row.status = 'failed';
      await this.smsOutbox.save(row);
      await this.finishHostCancelClaim(row.bookingId, 'sms', 'failed', 'retries_exhausted');
      await this.appendDispatchLog({
        bookingId: row.bookingId,
        listingId: row.listingId,
        hostMemberId: row.hostMemberId,
        guestMemberId: row.guestMemberId,
        stripeRefundId: row.stripeRefundId,
        channel: 'sms',
        status: 'failed',
        reason: 'retries_exhausted',
        detail: { outboxId: row.id, attempts: row.attempts, error: errorMessage },
      });
      if (!row.exhaustedAlertedAt) {
        const booking = await this.loadBooking(row.bookingId);
        if (booking) {
          await this.alertSmsFailure(
            booking,
            row.failureKind,
            errorMessage,
            row.stripeRefundId,
            true,
          );
        }
        row.exhaustedAlertedAt = new Date();
        await this.smsOutbox.save(row);
      }
      this.log.error(
        `Host cancel SMS retries exhausted booking=${row.bookingId} listingId=${row.listingId ?? ''} hostMemberId=${row.hostMemberId ?? ''} guestMemberId=${row.guestMemberId ?? ''} stripeRefundId=${row.stripeRefundId ?? ''} ${errorMessage}`,
      );
      return;
    }
    row.nextRetryAt = new Date(Date.now() + delay);
    await this.smsOutbox.save(row);
    await this.appendDispatchLog({
      bookingId: row.bookingId,
      listingId: row.listingId,
      hostMemberId: row.hostMemberId,
      guestMemberId: row.guestMemberId,
      stripeRefundId: row.stripeRefundId,
      channel: 'sms',
      status: 'failed',
      reason: result.failure ?? 'provider_error',
      detail: { outboxId: row.id, attempts: row.attempts, queued: true, error: errorMessage },
    });
    this.log.error(
      `Host cancel SMS retry failed booking=${row.bookingId} attempts=${row.attempts} ${errorMessage}`,
    );
  }

  private async acquireHostCancelClaim(
    bookingId: string,
    channel: HostCancelChannel,
  ): Promise<{ action: 'send' | 'skip'; reason?: string }> {
    const existing = await this.dispatchClaims.findOne({
      where: { bookingId, event: HOST_CANCEL_NOTIFY_EVENT, channel },
    });
    const smsQueued =
      channel === 'sms' ? await this.isHostCancelSmsQueued(bookingId) : false;
    const decision = resolveHostCancelAttempt({
      channel,
      prior: existing
        ? {
            status: existing.status as 'sending' | 'sent' | 'failed' | 'skipped',
            reason: existing.reason,
            updatedAtMs: existing.updatedAt?.getTime?.() ?? 0,
          }
        : null,
      smsQueued,
      nowMs: Date.now(),
    });
    if (decision.action === 'skip') return decision;
    if (!existing) {
      try {
        await this.dispatchClaims.insert({
          bookingId,
          event: HOST_CANCEL_NOTIFY_EVENT,
          channel,
          status: 'sending',
          reason: null,
        });
        return { action: 'send' };
      } catch (err) {
        if (isUniqueViolation(err)) return { action: 'skip', reason: 'in_progress' };
        throw err;
      }
    }
    const updated = await this.dispatchClaims.update(
      { id: existing.id, status: existing.status },
      { status: 'sending', reason: null },
    );
    if (!updated.affected) return { action: 'skip', reason: 'in_progress' };
    return { action: 'send' };
  }

  private async finishHostCancelClaim(
    bookingId: string,
    channel: HostCancelChannel,
    status: 'sent' | 'failed' | 'skipped',
    reason: string | null,
  ): Promise<void> {
    await this.dispatchClaims.update(
      { bookingId, event: HOST_CANCEL_NOTIFY_EVENT, channel },
      { status, reason },
    );
  }

  private async isHostCancelSmsQueued(bookingId: string): Promise<boolean> {
    const row = await this.smsOutbox.findOne({
      where: { dedupeKey: smsOutboxDedupeKey(bookingId) },
    });
    return row?.status === 'queued';
  }

  /**
   * Sends a branded template email and writes it to the admin "Notifications sent" log, with the template
   * name and the result. Use this for any booking email that does not go through notifyUser.
   */
  private async emailTemplateLogged(
    ctx: BookingNotificationContext,
    event: string,
    role: 'guest' | 'host',
    to: string | null | undefined,
    template: string,
    vars: Parameters<PinpointService['sendTemplateEmail']>[2],
  ): Promise<boolean> {
    if (!to?.trim()) {
      await this.logEmailRow(ctx, event, role, template, 'skipped', 'no_email');
      return false;
    }
    const recipient = role === 'host' ? ctx.host : ctx.guest;
    if (recipient.emailUndeliverable) {
      await this.logEmailRow(ctx, event, role, template, 'skipped', 'address_bounced');
      return false;
    }
    let ok = false;
    try {
      ok = (await this.pinpoint.sendTemplateEmail(to, template, vars)) === true;
    } catch (err) {
      this.log.warn(`email ${template} threw`, err instanceof Error ? err.message : err);
    }
    await this.logEmailRow(ctx, event, role, template, ok ? 'sent' : 'failed', ok ? null : 'email_failed');
    return ok;
  }

  /** Same for the plain-text fallback emails. */
  private async emailPlainLogged(
    ctx: BookingNotificationContext,
    event: string,
    role: 'guest' | 'host',
    to: string | null | undefined,
    subject: string,
    body: string,
  ): Promise<boolean> {
    if (!to?.trim()) {
      await this.logEmailRow(ctx, event, role, 'Plain text', 'skipped', 'no_email');
      return false;
    }
    const recipient = role === 'host' ? ctx.host : ctx.guest;
    if (recipient.emailUndeliverable) {
      await this.logEmailRow(ctx, event, role, 'Plain text', 'skipped', 'address_bounced');
      return false;
    }
    let ok = false;
    try {
      ok = (await this.pinpoint.sendSimpleEmail(to, subject, body)) === true;
    } catch (err) {
      this.log.warn('plain email threw', err instanceof Error ? err.message : err);
    }
    await this.logEmailRow(ctx, event, role, 'Plain text', ok ? 'sent' : 'failed', ok ? null : 'email_failed');
    return ok;
  }

  private async logEmailRow(
    ctx: BookingNotificationContext,
    event: string,
    role: 'guest' | 'host',
    template: string,
    status: 'sent' | 'failed' | 'skipped',
    reason: string | null,
  ): Promise<void> {
    try {
      await this.appendDispatchLog({
        bookingId: ctx.booking.id,
        listingId: ctx.booking.listingId,
        hostMemberId: ctx.host.id,
        guestMemberId: ctx.guest.id,
        stripeRefundId: null,
        event,
        channel: 'email',
        status,
        reason,
        detail: { role, template },
      });
    } catch (err) {
      this.log.warn(`email log failed id=${ctx.booking.id}`, err instanceof Error ? err.message : err);
    }
  }

  private async appendDispatchLog(input: {
    bookingId: string;
    listingId: string | null;
    hostMemberId: string | null;
    guestMemberId: string | null;
    stripeRefundId: string | null;
    channel: string;
    status: string;
    reason?: string | null;
    detail?: Record<string, unknown> | null;
    event?: string;
  }): Promise<void> {
    const event = input.event ?? HOST_CANCEL_NOTIFY_EVENT;
    const row = this.dispatchLogs.create({
      bookingId: input.bookingId,
      event,
      channel: input.channel,
      status: input.status,
      reason: input.reason ?? null,
      listingId: input.listingId,
      hostMemberId: input.hostMemberId,
      guestMemberId: input.guestMemberId,
      stripeRefundId: input.stripeRefundId,
      detail: input.detail ?? null,
    });
    await this.dispatchLogs.save(row);
    this.log.log(
      `notify attempt event=${event} channel=${input.channel} status=${input.status} reason=${input.reason ?? ''} bookingId=${input.bookingId} listingId=${input.listingId ?? ''} hostMemberId=${input.hostMemberId ?? ''} guestMemberId=${input.guestMemberId ?? ''} stripeRefundId=${input.stripeRefundId ?? ''}`,
    );
  }

  /** Host: still pending_host, 2h before replyDeadline. */
  requestReplyReminder(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx || ctx.booking.status !== 'pending_host') return;
        const sms = `Rent Your Ride: Reply to ${ctx.guest.firstName || 'your guest'}'s request soon — it expires in about 2 hours.`;
        await this.notifyUser(ctx.host, {
          topic: 'hosting',
          sms,
          push: {
            body: sms,
            data: { type: 'requestReplyReminder', bookingId, title: 'Reply soon' },
          },
          inApp: {
            type: 'requestReplyReminder',
            title: 'Reply soon',
            body: sms.replace(/^Rent Your Ride:\s*/i, ''),
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'requestReplyReminder', bookingId },
            dedupeKey: `requestReplyReminder:${bookingId}`,
          },
        });
      })(),
    );
  }

  /** Guest (+ host): 15 min past return, not checked out. */
  tripOverdue(bookingId: string): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        const status = ctx.booking.status;
        if (!['active', 'checkout_pending', 'extended', 'extension_declined'].includes(status)) {
          return;
        }
        const guestSms =
          'Rent Your Ride: Your trip is past the return time. Check out in the app when you can.';
        const hostSms = `Rent Your Ride: ${ctx.guest.firstName || 'Your guest'} hasn't checked out yet — the trip is past return.`;
        await this.notifyUser(ctx.guest, {
          topic: 'trips',
          sms: guestSms,
          push: {
            body: guestSms,
            data: { type: 'tripOverdue', bookingId, title: 'Return overdue' },
          },
          inApp: {
            type: 'tripOverdue',
            title: 'Return overdue',
            body: guestSms.replace(/^Rent Your Ride:\s*/i, ''),
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'tripOverdue', bookingId },
            dedupeKey: `tripOverdue:guest:${bookingId}`,
          },
        });
        await this.notifyUser(ctx.host, {
          topic: 'trips',
          push: {
            body: hostSms,
            data: { type: 'tripOverdue', bookingId, title: 'Guest running late' },
          },
          inApp: {
            type: 'tripOverdue',
            title: 'Guest running late',
            body: hostSms.replace(/^Rent Your Ride:\s*/i, ''),
            bookingId,
            listingId: ctx.booking.listingId,
            routeData: { type: 'tripOverdue', bookingId },
            dedupeKey: `tripOverdue:host:${bookingId}`,
          },
        });
      })(),
    );
  }

  /**
   * New-Terms return notices. Reminders (2 h and 30 min before the return time) go to the guest with an
   * Extend path (the push opens the ending-soon screen). The late notice at the end of the grace period
   * goes to the guest and the host. The follow-up two hours later goes to the guest.
   * `endMs` is part of the dedupe key, so an extension gets fresh reminders.
   */
  tripReturnNotice(bookingId: string, kind: ReturnNoticeKind, endMs: number): void {
    this.run(
      (async () => {
        const ctx = await this.loadBooking(bookingId);
        if (!ctx) return;
        if (!['active', 'checkout_pending', 'extended', 'extension_declined'].includes(ctx.booking.status)) return;
        if ((ctx.booking.lifecycle as Record<string, unknown> | null)?.guestCheckedOutAt) return;
        const guestBody = returnNoticeBody(kind === 'lateHost' ? 'lateGuest' : kind);
        const titles: Record<ReturnNoticeKind, string> = {
          reminder2h: 'Your trip ends in 2 hours',
          reminder30m: 'Your trip ends in 30 minutes',
          lateGuest: 'Return time has passed',
          lateHost: 'Guest running late',
          followUpGuest: 'You are over 2 hours late',
        };
        const key = `${kind}:${bookingId}:${endMs}`;
        const reminder = kind === 'reminder2h' || kind === 'reminder30m';
        const routeType = reminder ? 'return_soon' : 'tripOverdue';
        // Branded emails are off unless BRANDED_EMAILS_V2=1. Until then (and whenever the branded send
        // fails) the guest gets the existing plain email; reminders have no plain email, so they get none.
        const branded = brandedEmailsV2Enabled(this.config.get<string>('BRANDED_EMAILS_V2'));
        const noticeParts = ctx.returnNoticeParts(RENTAL_POLICY.graceMinutes);
        const inboxFor = (k: ReturnNoticeKind) =>
          returnInboxCopy(k, { returnTime: noticeParts.returnTime, ride: ctx.vehicleLabel(), guestFirst: ctx.guest.firstName ?? '' });
        const sendBranded = async (user: Recipient, audience: 'guest' | 'host'): Promise<boolean> => {
          if (!(branded && user.email && this.wantsEmail(user, { topic: 'trips' }))) return false;
          const template = returnEmailTemplate(kind, audience);
          const sent = await sendBrandedEmail(
            this.pinpoint,
            user.email,
            template,
            returnNoticeEmailVars({
              audience,
              bookingVars: ctx.v2Vars(audience, { webOrigin: this.webOrigin(), showAddress: true }),
              parts: noticeParts,
            }),
          );
          await this.logEmailRow(ctx, 'return_notice', audience, template, sent ? 'sent' : 'failed', sent ? null : 'email_failed');
          return sent;
        };
        const toGuest = async () => {
          const brandedSent = await sendBranded(ctx.guest, 'guest');
          await this.notifyUser(ctx.guest, {
            topic: 'trips',
            sms: kind === 'reminder2h' ? undefined : SmsCopy.returnNotice(guestBody),
            plainEmail:
              reminder || brandedSent
                ? undefined
                : { subject: titles[kind === 'lateHost' ? 'lateGuest' : kind], text: guestBody },
            push: { body: guestBody, data: { type: routeType, bookingId, title: titles[kind] } },
            inApp: {
              type: routeType,
              title: inboxFor(kind === 'lateHost' ? 'lateGuest' : kind).title,
              body: inboxFor(kind === 'lateHost' ? 'lateGuest' : kind).body,
              bookingId,
              listingId: ctx.booking.listingId,
              routeData: { type: routeType, bookingId },
              dedupeKey: `${key}:guest`,
            },
          });
        };
        if (kind === 'lateHost') {
          const hostBody = returnNoticeBody('lateHost');
          await toGuest();
          // The host has no plain email today, so there is no fallback if the branded one fails.
          await sendBranded(ctx.host, 'host');
          await this.notifyUser(ctx.host, {
            topic: 'trips',
            push: { body: hostBody, data: { type: 'tripOverdue', bookingId, title: titles.lateHost } },
            inApp: {
              type: 'tripOverdue',
              title: inboxFor('lateHost').title,
              body: inboxFor('lateHost').body,
              bookingId,
              listingId: ctx.booking.listingId,
              routeData: { type: 'tripOverdue', bookingId },
              dedupeKey: `${key}:host`,
            },
          });
          return;
        }
        await toGuest();
      })(),
    );
  }

  /** Remember a return notice was sent for this return time, so each goes out once. */
  async markReturnNoticeSent(bookingId: string, key: string): Promise<void> {
    const booking = await this.bookings.findOne({ where: { id: bookingId } });
    if (!booking) return;
    const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
    const sent = { ...((life.returnNotices as Record<string, number> | undefined) ?? {}), [key]: Date.now() };
    booking.lifecycle = { ...life, returnNotices: sent };
    await this.bookings.save(booking);
  }

  /** Host: payout.created — push + in-app. Dedupe by Stripe payout id. */
  payoutSent(
    userId: string,
    amountLabel?: string,
    opts?: { payoutId?: string; arrivalDateMs?: number | null },
  ): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const payoutId = opts?.payoutId?.trim() || '';
        const arrival =
          opts?.arrivalDateMs && Number.isFinite(opts.arrivalDateMs)
            ? shortInboxDate(opts.arrivalDateMs)
            : '';
        const amount = amountLabel || 'Your payout';
        const body = arrival
          ? `${amount} is on the way · arrives ${arrival}`
          : `${amount} is on the way to your bank.`;
        const dedupeKey = payoutId
          ? `payoutSent:${payoutId}`
          : `payoutSent:${userId}:${amountLabel || 'na'}:${new Date().toISOString().slice(0, 10)}`;
        await this.notifyUser(user, {
          topic: 'hosting',
          push: {
            body,
            data: { type: 'payoutSent', title: 'Payout on the way', payoutId },
          },
          inApp: {
            type: 'payoutSent',
            title: 'Payout on the way',
            body,
            dedupeKey,
            routeData: { type: 'payoutSent', payoutId: payoutId || undefined },
          },
        });
        if (this.brandedV2() && user.email) {
          await this.pinpoint.sendTemplateEmail(
            user.email,
            TemplateName.PayoutSent,
            payoutSentVars({
              hostFirst: user.firstName ?? '',
              amountLabel,
              arrivalDateMs: opts?.arrivalDateMs,
              webOrigin: this.webOrigin(),
            }),
          );
        }
      })(),
    );
  }

  /** Host: payout.paid — in-app "arrived" only (no push). Dedupe by payout id. */
  payoutArrived(userId: string, amountLabel?: string, payoutId?: string): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const id = payoutId?.trim() || '';
        const amount = amountLabel || 'Your payout';
        const body = `${amount} arrived in your bank.`;
        await this.writeInApp(user.id, {
          type: 'payoutArrived',
          title: 'Payout arrived',
          body,
          dedupeKey: id ? `payoutArrived:${id}` : `payoutArrived:${userId}:${Date.now()}`,
          routeData: { type: 'payoutArrived', payoutId: id || undefined },
        });
      })(),
    );
  }

  payoutFailed(userId: string, amountLabel?: string): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const body = amountLabel
          ? `Your bank sent back a payout of ${amountLabel}. Update payout details in the app.`
          : 'Your bank sent a payout back. Update payout details in the app.';
        const sms = `Rent Your Ride: ${body}`;
        const failed = payoutFailedEmail({
          v2: this.brandedV2(),
          firstName: user.firstName ?? '',
          amountLabel,
          webOrigin: this.webOrigin(),
        });
        await this.notifyUser(user, {
          topic: 'account',
          sms,
          ...(failed.kind === 'template'
            ? { email: { template: failed.template, vars: failed.vars } }
            : { plainEmail: { subject: failed.subject, text: failed.text } }),
          push: {
            body: sms,
            data: { type: 'payoutFailed', title: 'Payout sent back' },
          },
          inApp: {
            type: 'payoutFailed',
            title: 'Payout sent back',
            body,
            dedupeKey: `payoutFailed:${userId}:${amountLabel || 'na'}:${new Date().toISOString().slice(0, 10)}`,
            routeData: { type: 'payoutFailed' },
          },
        });
      })(),
    );
  }

  /** Account topic: always email, plus the in-app inbox. One send per new link. */
  signInConnected(userId: string, provider: 'Apple' | 'Google'): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user) return;
        const sentence =
          provider === 'Apple'
            ? "Apple sign-in connected to your Rent Your Ride account — if this wasn't you, message us"
            : "Google sign-in connected to your Rent Your Ride account — if this wasn't you, message us";
        await this.notifyUser(user, {
          topic: 'account',
          plainEmail: {
            subject: `${provider} sign-in connected`,
            text: `Hi ${user.firstName || 'there'},\n\n${sentence}.\n`,
          },
          inApp: {
            type: 'signInConnected',
            title: `${provider} sign-in connected`,
            body: sentence,
            dedupeKey: `signInConnected:${provider}:${userId}:${new Date().toISOString()}`,
          },
        });
      })(),
    );
  }

  private async sendSecurityChange(to: string, kind: SecurityChangeKind, firstName: string): Promise<void> {
    const email = securityChangeEmail({
      kind,
      v2: this.brandedV2(),
      firstName,
      whenMs: Date.now(),
      webOrigin: this.webOrigin(),
    });
    if (email.kind === 'template') {
      await this.pinpoint.sendTemplateEmail(to, email.template, email.vars);
    } else {
      await this.pinpoint.sendSimpleEmail(to, email.subject, email.text);
    }
  }

  passwordChanged(userId: string): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user?.email) return;
        await this.sendSecurityChange(user.email, 'password', user.firstName ?? '');
      })(),
    );
  }

  emailChangedNotice(oldEmail: string, firstName?: string): void {
    this.run(
      (async () => {
        const email = oldEmail?.trim();
        if (!email) return;
        await this.sendSecurityChange(email, 'email', firstName ?? '');
      })(),
    );
  }

  phoneChanged(userId: string): void {
    this.run(
      (async () => {
        const user = await this.users.findOne({ where: { id: userId } });
        if (!user?.email) return;
        await this.sendSecurityChange(user.email, 'phone', user.firstName ?? '');
      })(),
    );
  }
}

function isUniqueViolation(err: unknown): boolean {
  const row = err as { code?: string; driverError?: { code?: string } };
  return row?.code === '23505' || row?.driverError?.code === '23505';
}
