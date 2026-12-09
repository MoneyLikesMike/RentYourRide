import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrispService } from '../crisp/crisp.service';
import { SupportCaseEntity } from '../entities/support-case.entity';
import { PinpointService } from '../notifications/pinpoint.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';
import {
  freshBreakdownHold,
  isBreakdownSupportCase,
  TRIP_IN_PROGRESS_STATUSES,
  type BreakdownHold,
} from '../bookings/host-payout-schedule';

const SUPPORT_INBOX = 'support@rentyourride.ca';

export type CreateSupportCaseInput = {
  topic: string;
  message: string;
  bookingId?: string | null;
  photoUrls?: string[];
  kind?: string | null;
};

/** A no-show dispute is only valid on a trip that was closed as a no-show. */
export function supportCaseKind(
  requested: string | null | undefined,
  bookingStatus: string | null | undefined,
): 'no_show_dispute' | null {
  if (requested !== 'no_show_dispute') return null;
  if (bookingStatus !== 'no_show') {
    throw new BadRequestException('This trip is not a no-show.');
  }
  return 'no_show_dispute';
}

function randomCaseNumber(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `RYR-${n}`;
}

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportCaseEntity)
    private readonly cases: Repository<SupportCaseEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    private readonly pinpoint: PinpointService,
    private readonly notifications: NotificationsService,
    private readonly crisp: CrispService,
  ) {}

  async create(user: UserEntity, body: CreateSupportCaseInput) {
    const topic = (body.topic || '').trim().slice(0, 64);
    const message = (body.message || '').trim();
    if (!topic) throw new BadRequestException('Choose a topic');
    if (message.length < 10) throw new BadRequestException('Tell us a bit more (at least 10 characters)');
    if (message.length > 1000) throw new BadRequestException('Message must be under 1000 characters');

    let bookingLabel = '';
    let booking: BookingEntity | null = null;
    const bookingId = body.bookingId?.trim() || null;
    if (bookingId) {
      booking = await this.bookings.findOne({
        where: { id: bookingId },
        relations: ['listing'],
      });
      if (!booking || booking.guestUserId !== user.id) {
        throw new BadRequestException('Trip not found');
      }
      const snap = booking.listingSnapshot as Record<string, unknown> | null;
      const title =
        (typeof snap?.title === 'string' && snap.title) ||
        booking.listing?.title ||
        'Trip';
      bookingLabel = title;
    }

    const photoUrls = Array.isArray(body.photoUrls)
      ? body.photoUrls.filter((u) => typeof u === 'string').slice(0, 3)
      : [];

    let caseNumber = randomCaseNumber();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const clash = await this.cases.findOne({ where: { caseNumber } });
      if (!clash) break;
      caseNumber = randomCaseNumber();
    }

    const kind =
      body.kind === 'after_trip_help'
        ? 'after_trip_help'
        : supportCaseKind(body.kind, booking?.status);
    const row = this.cases.create({
      caseNumber,
      userId: user.id,
      topic,
      message,
      bookingId,
      photoUrls,
      userEmail: user.email,
      kind,
      status: 'new',
      adminNote: null,
      handledAt: null,
      handledByUserId: null,
      crispSessionId: null,
    });
    await this.cases.save(row);
    if (booking && isBreakdownSupportCase(topic, message)) {
      await this.holdPayoutForBreakdown(booking, row.id);
    }

    return this.afterCreate(row, user, topic, message, bookingId, bookingLabel, photoUrls, kind);
  }

  /** After-trip help from the trip flow — always linked to the booking guest. */
  async createAfterTripHelp(input: {
    guest: UserEntity;
    bookingId: string;
    messageId?: string | null;
  }) {
    let caseNumber = randomCaseNumber();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const clash = await this.cases.findOne({ where: { caseNumber } });
      if (!clash) break;
      caseNumber = randomCaseNumber();
    }
    const row = this.cases.create({
      caseNumber,
      userId: input.guest.id,
      topic: 'After-trip charges help',
      message: 'The guest asked for help with the after-trip charges.',
      bookingId: input.bookingId,
      photoUrls: null,
      userEmail: input.guest.email,
      kind: 'after_trip_help',
      status: 'new',
      adminNote: input.messageId ? `__msg:${input.messageId}` : null,
      handledAt: null,
      handledByUserId: null,
      crispSessionId: null,
    });
    await this.cases.save(row);
    return row;
  }

  private async afterCreate(
    row: SupportCaseEntity,
    user: UserEntity,
    topic: string,
    message: string,
    bookingId: string | null,
    bookingLabel: string,
    photoUrls: string[],
    kind: string | null,
  ) {
    const digits = String(row.caseNumber || '')
      .replace(/^RYR-/i, '')
      .trim();
    const caseLabel = digits ? `Case #${digits}` : 'Case';
    const topicLabel = kind === 'no_show_dispute' ? 'No-show dispute' : topic;
    const nickname =
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() || user.email;

    const sessionId = await this.crisp.createSupportConversation({
      userId: user.id,
      email: user.email,
      nickname,
      phone: user.phone,
      subject: `${caseLabel} · ${topicLabel}`,
      segments: ['support-form', this.crisp.topicSegment(topicLabel)],
      message,
      photoUrls,
    });

    if (sessionId) {
      row.crispSessionId = sessionId;
      await this.cases.save(row);
      return {
        caseNumber: row.caseNumber,
        bookingId,
        bookingLabel,
        crispSessionId: sessionId,
      };
    }

    row.adminNote = row.adminNote?.trim() ? row.adminNote : 'Crisp failed';
    await this.cases.save(row);
    await this.sendSupportEmailFallback(
      row,
      user,
      topic,
      message,
      bookingId,
      bookingLabel,
      photoUrls,
      kind,
    );

    return {
      caseNumber: row.caseNumber,
      bookingId,
      bookingLabel,
      crispSessionId: null,
      crispFailed: true,
    };
  }

  private async sendSupportEmailFallback(
    row: SupportCaseEntity,
    user: UserEntity,
    topic: string,
    message: string,
    bookingId: string | null,
    bookingLabel: string,
    photoUrls: string[],
    kind: string | null,
  ) {
    const subject = `[${row.caseNumber}] ${kind === 'no_show_dispute' ? 'No-show dispute' : topic} — message from ${user.email}`;
    const lines = [
      `Case: ${row.caseNumber}`,
      `From: ${[user.firstName, user.lastName].filter(Boolean).join(' ') || 'Guest'} <${user.email}>`,
      `Topic: ${topic}`,
      ...(kind === 'no_show_dispute' ? ['Kind: No-show dispute'] : []),
      bookingId ? `Trip ID: ${bookingId}${bookingLabel ? ` (${bookingLabel})` : ''}` : 'Trip: (none)',
      'Note: Crisp failed — emailed to support@',
      '',
      message,
    ];
    if (photoUrls.length) {
      lines.push('', 'Photos:');
      photoUrls.forEach((url) => lines.push(`- ${url}`));
    }
    await this.pinpoint.sendSimpleEmail(SUPPORT_INBOX, subject, lines.join('\n'), user.email);
  }

  /** A breakdown or unsafe-car case during the trip holds the host's final payout. */
  private async holdPayoutForBreakdown(booking: BookingEntity, caseId: string): Promise<void> {
    if (!TRIP_IN_PROGRESS_STATUSES.includes(booking.status)) return;
    const life = (booking.lifecycle ?? {}) as { breakdownHold?: BreakdownHold };
    const existing = life.breakdownHold;
    if (existing?.reportedAt) {
      if (existing.caseId) return;
      booking.lifecycle = { ...(booking.lifecycle ?? {}), breakdownHold: { ...existing, caseId } };
      await this.bookings.save(booking);
      return;
    }
    booking.lifecycle = { ...(booking.lifecycle ?? {}), breakdownHold: freshBreakdownHold(Date.now(), caseId) };
    await this.bookings.save(booking);
    this.notifications.breakdownPayoutHeld(booking.id);
  }
}