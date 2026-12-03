import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportCaseEntity } from '../entities/support-case.entity';
import { PinpointService } from '../notifications/pinpoint.service';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';

const SUPPORT_INBOX = 'support@rentyourride.ca';

export type CreateSupportCaseInput = {
  topic: string;
  message: string;
  bookingId?: string | null;
  photoUrls?: string[];
};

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
  ) {}

  async create(user: UserEntity, body: CreateSupportCaseInput) {
    const topic = (body.topic || '').trim().slice(0, 64);
    const message = (body.message || '').trim();
    if (!topic) throw new BadRequestException('Choose a topic');
    if (message.length < 10) throw new BadRequestException('Tell us a bit more (at least 10 characters)');
    if (message.length > 1000) throw new BadRequestException('Message must be under 1000 characters');

    let bookingLabel = '';
    const bookingId = body.bookingId?.trim() || null;
    if (bookingId) {
      const booking = await this.bookings.findOne({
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

    const row = this.cases.create({
      caseNumber,
      userId: user.id,
      topic,
      message,
      bookingId,
      photoUrls,
      userEmail: user.email,
    });
    await this.cases.save(row);

    const subject = `[${caseNumber}] ${topic} — message from ${user.email}`;
    const lines = [
      `Case: ${caseNumber}`,
      `From: ${[user.firstName, user.lastName].filter(Boolean).join(' ') || 'Guest'} <${user.email}>`,
      `Topic: ${topic}`,
      bookingId ? `Trip ID: ${bookingId}${bookingLabel ? ` (${bookingLabel})` : ''}` : 'Trip: (none)',
      '',
      message,
    ];
    if (photoUrls.length) {
      lines.push('', 'Photos:');
      photoUrls.forEach((url) => lines.push(`- ${url}`));
    }
    await this.pinpoint.sendSimpleEmail(SUPPORT_INBOX, subject, lines.join('\n'), user.email);

    return {
      caseNumber,
      bookingId,
      bookingLabel,
    };
  }
}