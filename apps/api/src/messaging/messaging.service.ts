import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, LessThan, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { ConversationEntity } from '../entities/conversation.entity';
import { MessageEntity, MessageType } from '../entities/message.entity';
import { BookingEntity } from '../entities/booking.entity';
import { UserEntity } from '../entities/user.entity';
import { UserBlockEntity } from '../entities/user-block.entity';
import { AutoMessageSendEntity } from '../entities/auto-message-send.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { PinpointService } from '../notifications/pinpoint.service';
import { SupportService } from '../support/support.service';
import { usersBlockedEitherWay } from './messaging-block';
import { listingTimeZone } from '../bookings/booking-time';
import { replyByLabel } from '../bookings/saved-request';
import { formatAddressLine } from '../common/format-address';
import {
  AutoMessageKind,
  BookingLite,
  DEFAULT_AUTO_MESSAGES,
  InboxFilter,
  afterCheckoutSendMs,
  beforeReturnSendMs,
  buildSearchHighlight,
  canBlockCounterpart,
  carLabel,
  dateRangeLabel,
  autoMessageStillInWindow,
  dayBeforePickupSendMs,
  fillAutoPlaceholders,
  formatTripClockInZone,
  inboxSortKey,
  isArchivedForUser,
  isOffPlatformText,
  matchesInboxFilter,
  statusPill,
} from './messaging-rules';

const MAX_TEXT = 2000;
const PREVIEW_LEN = 200;

export interface ConversationDto {
  id: string;
  bookingId: string | null;
  counterpart: {
    id: string;
    firstName: string;
    lastName: string;
    fullName: string;
    avatarUrl: string | null;
    /** Host/guest average rating when known (★ line in chat header). */
    rating: number | null;
    /** Friendly host reply time, e.g. "10 min" / "an hour". */
    replyTimeLabel: string | null;
  };
  bookingSnapshot: {
    id: string;
    status: string;
    listingId: string | null;
    listingTitle: string;
    listingCoverUri: string | null;
    guestUserId: string;
    hostUserId: string;
    pickupAddress: string | null;
    latitude: number | null;
    longitude: number | null;
    bookingDates: { start: number; end: number } | null;
  } | null;
  lastMessage: {
    text: string;
    createdAt: number;
    senderUserId: string | null;
    type: MessageType;
  } | null;
  unreadCount: number;
  /** Counterpart's last-read cursor (ms) — used for read receipts. Always present when known. */
  counterpartLastReadAt: number | null;
  /** True when booking is past host accept (photos allowed). */
  mediaUnlocked: boolean;
  role: 'guest' | 'host';
  statusPill: ReturnType<typeof statusPill>;
  carLabel: string;
  dateRangeLabel: string;
  replyDeadlineMs: number | null;
  muted: boolean;
  archived: boolean;
  bookingDates: { start: number; end: number } | null;
  createdAt: number;
  updatedAt: number;
}

export interface MessageSearchHit {
  conversationId: string;
  bookingId: string | null;
  counterpart: ConversationDto['counterpart'];
  message: MessageDto;
  highlight: string;
  carLabel?: string;
  dateRangeLabel?: string;
  archived?: boolean;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  senderUserId: string | null;
  type: MessageType;
  text: string;
  metadata: Record<string, unknown> | null;
  createdAt: number;
}

@Injectable()
export class MessagingService {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly convRepo: Repository<ConversationEntity>,
    @InjectRepository(MessageEntity)
    private readonly msgRepo: Repository<MessageEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookingsRepo: Repository<BookingEntity>,
    @InjectRepository(UserEntity)
    private readonly usersRepo: Repository<UserEntity>,
    @InjectRepository(UserBlockEntity)
    private readonly blockRepo: Repository<UserBlockEntity>,
    @InjectRepository(AutoMessageSendEntity)
    private readonly autoSendRepo: Repository<AutoMessageSendEntity>,
    private readonly notifications: NotificationsService,
    private readonly pinpoint: PinpointService,
    private readonly support: SupportService,
  ) {}

  private unescape(text: string): string {
    return String(text || '')
      .replace(/\\+"/g, '"')
      .replace(/\\'/g, "'")
      .replace(/"{2,}/g, '"');
  }

  private readableText(text: string): string {
    return this.unescape(text).replace(/\s+/g, ' ').trim();
  }

  /** Reply-by only while the host still owes an answer. Otherwise the line is "New request". */
  private requestLine(booking?: BookingEntity | null) {
    const snap = (booking?.listingSnapshot ?? null) as Parameters<typeof listingTimeZone>[0];
    return {
      deadlineMs: booking?.replyDeadline ? booking.replyDeadline.getTime() : null,
      status: booking?.status ?? null,
      timeZone: listingTimeZone(snap),
    };
  }

  private systemLine(
    text: string,
    role: 'guest' | 'host' | null,
    line?: { deadlineMs?: number | null; status?: string | null; timeZone?: string | null } | null,
  ): string {
    const clean = this.readableText(text);
    if (role === 'host' && /the host will respond shortly|you have \d+ hours to reply/i.test(clean)) {
      if (line?.status && line.status !== 'pending_host') return 'New request';
      return replyByLabel(line?.deadlineMs ?? Number.NaN, line?.timeZone || 'America/Winnipeg');
    }
    return clean;
  }

  private preview(
    text: string,
    type: MessageType,
    role: 'guest' | 'host' | null = null,
    line?: { deadlineMs?: number | null; status?: string | null; timeZone?: string | null } | null,
  ): string {
    if (type === 'image') return 'Photo';
    if (type === 'location') return 'Location';
    const clean = type === 'system' ? this.systemLine(text, role, line) : this.readableText(text);
    if (clean.length <= PREVIEW_LEN) return clean;
    return `${clean.slice(0, PREVIEW_LEN - 1)}…`;
  }

  private toMessageDto(
    m: MessageEntity,
    role: 'guest' | 'host' | null = null,
    line?: { deadlineMs?: number | null; status?: string | null; timeZone?: string | null } | null,
  ): MessageDto {
    const text = m.type === 'system' ? this.systemLine(m.text, role, line) : this.unescape(m.text);
    return {
      id: m.id,
      conversationId: m.conversationId,
      senderUserId: m.senderUserId,
      type: m.type,
      text,
      metadata: m.metadata,
      createdAt: m.createdAt.getTime(),
    };
  }

  private async unreadCountFor(conv: ConversationEntity, userId: string): Promise<number> {
    if (!conv.lastMessageAt) return 0;
    const isGuest = conv.guestUserId === userId;
    const lastRead = isGuest ? conv.guestLastReadAt : conv.hostLastReadAt;
    const qb = this.msgRepo
      .createQueryBuilder('m')
      .where('m.conversation_id = :id', { id: conv.id })
      .andWhere('(m.sender_user_id IS NULL OR m.sender_user_id != :uid)', { uid: userId });
    if (lastRead) {
      qb.andWhere('m.created_at > :ts', { ts: lastRead });
    }
    return qb.getCount();
  }

  private toConversationDto(
    conv: ConversationEntity,
    viewerUserId: string,
    counterpart: UserEntity | null | undefined,
    unread: number,
    latest?: MessageEntity | null,
  ): ConversationDto {
    if (!counterpart) {
      throw new NotFoundException('Conversation participant not found');
    }
    const booking = conv.booking;
    const snap = (booking?.listingSnapshot ?? {}) as Record<string, unknown>;
    const cover =
      typeof snap.coverUri === 'string' ? snap.coverUri :
      typeof snap.coverImageUri === 'string' ? snap.coverImageUri :
      typeof snap.thumbnailUri === 'string' ? snap.thumbnailUri :
      typeof snap.imageUri === 'string' ? snap.imageUri :
      null;
    const listingTitle = typeof snap.title === 'string' ? snap.title : (booking ? 'Rental' : '');
    const isGuest = conv.guestUserId === viewerUserId;
    const bookingLite: BookingLite | null = booking
      ? {
          status: booking.status,
          guestUserId: booking.guestUserId,
          hostUserId: booking.hostUserId,
          replyDeadline: booking.replyDeadline,
          bookingDates: booking.bookingDates as { start?: number; end?: number },
          listingSnapshot: booking.listingSnapshot as Record<string, unknown>,
          lifecycle: booking.lifecycle as Record<string, unknown>,
        }
      : null;
    const dates = booking?.bookingDates as { start?: number; end?: number } | undefined;
    const bookingDates =
      dates?.start != null && dates?.end != null
        ? { start: Number(dates.start), end: Number(dates.end) }
        : null;

    return {
      id: conv.id,
      bookingId: conv.bookingId,
      counterpart: {
        id: counterpart.id,
        firstName: counterpart.firstName || '',
        lastName: counterpart.lastName || '',
        fullName: [counterpart.firstName, counterpart.lastName]
          .filter(Boolean)
          .join(' ')
          .trim() || counterpart.email || 'User',
        avatarUrl: counterpart.avatarUrl ?? null,
        rating: (() => {
          const raw =
            snap.hostRating ??
            snap.rating ??
            snap.guestRating ??
            null;
          const n = typeof raw === 'number' ? raw : Number(raw);
          return Number.isFinite(n) && n > 0 ? Math.round(n * 10) / 10 : null;
        })(),
        replyTimeLabel: (() => {
          if (!isGuest) return null;
          const label =
            (typeof snap.hostReplyTime === 'string' && snap.hostReplyTime) ||
            (typeof snap.replyTimeLabel === 'string' && snap.replyTimeLabel) ||
            null;
          return label || null;
        })(),
      },
      bookingSnapshot: booking
        ? {
            id: booking.id,
            status: booking.status,
            listingId:
              booking.listingId ||
              (typeof snap.id === 'string' ? snap.id : null),
            listingTitle: listingTitle || 'Rental',
            listingCoverUri: cover ?? null,
            guestUserId: booking.guestUserId,
            hostUserId: booking.hostUserId,
            pickupAddress:
              formatAddressLine(booking.pickupAddress || snap.pickupAddress) || null,
            latitude:
              typeof snap.latitude === 'number'
                ? snap.latitude
                : typeof snap.lat === 'number'
                  ? snap.lat
                  : null,
            longitude:
              typeof snap.longitude === 'number'
                ? snap.longitude
                : typeof snap.lng === 'number'
                  ? snap.lng
                  : null,
            bookingDates,
          }
        : null,
      lastMessage: conv.lastMessageAt
        ? {
            text: latest
              ? this.preview(
                  latest.text,
                  latest.type,
                  conv.guestUserId === viewerUserId ? 'guest' : 'host',
                  this.requestLine(booking),
                )
              : this.systemLine(
                  conv.lastMessagePreview ?? '',
                  conv.guestUserId === viewerUserId ? 'guest' : 'host',
                  this.requestLine(booking),
                ),
            createdAt: conv.lastMessageAt.getTime(),
            senderUserId: latest?.senderUserId ?? null,
            type: latest?.type ?? 'text',
          }
        : null,
      unreadCount: unread,
      counterpartLastReadAt: (() => {
        const ts =
          counterpart.id === conv.hostUserId
            ? conv.hostLastReadAt
            : conv.guestLastReadAt;
        return ts ? ts.getTime() : null;
      })(),
      mediaUnlocked: this.isMediaUnlocked(booking?.status),
      role: isGuest ? 'guest' : 'host',
      statusPill: statusPill(bookingLite, viewerUserId),
      carLabel: carLabel(bookingLite),
      dateRangeLabel: dateRangeLabel(bookingLite),
      replyDeadlineMs: booking?.replyDeadline ? booking.replyDeadline.getTime() : null,
      muted: !!(isGuest ? conv.guestMutedAt : conv.hostMutedAt),
      archived: isArchivedForUser(
        {
          id: conv.id,
          guestUserId: conv.guestUserId,
          hostUserId: conv.hostUserId,
          guestArchivedAt: conv.guestArchivedAt,
          hostArchivedAt: conv.hostArchivedAt,
          booking: bookingLite,
        },
        viewerUserId,
      ),
      bookingDates,
      createdAt: conv.createdAt.getTime(),
      updatedAt: conv.updatedAt.getTime(),
    };
  }

  /** Photos unlock after host accept (not pending / declined / cancelled). */
  private isMediaUnlocked(status?: string | null): boolean {
    const s = String(status || '').trim();
    if (!s) return false;
    return s !== 'pending_host' && s !== 'declined' && s !== 'cancelled';
  }

  private async requireConversationForUser(
    userId: string,
    conversationId: string,
    withBooking = false,
  ): Promise<ConversationEntity> {
    const conv = await this.convRepo.findOne({
      where: { id: conversationId },
      relations: withBooking ? ['booking', 'guest', 'host'] : undefined,
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.guestUserId !== userId && conv.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    return conv;
  }

  private async assertMediaUnlocked(conv: ConversationEntity): Promise<void> {
    let status: string | null = null;
    if (conv.bookingId) {
      if (conv.booking?.status) {
        status = conv.booking.status;
      } else {
        const booking = await this.bookingsRepo.findOne({
          where: { id: conv.bookingId },
        });
        status = booking?.status ?? null;
      }
    }
    if (!this.isMediaUnlocked(status)) {
      throw new ForbiddenException(
        status === 'pending_host'
          ? 'Photos unlock after the host accepts this trip.'
          : 'Photos are only available on active trips.',
      );
    }
  }

  async listForUser(
    userId: string,
    opts: { archived?: boolean; filter?: InboxFilter } = {},
  ): Promise<ConversationDto[]> {
    const filter = opts.filter || 'all';
    const wantArchived = opts.archived === true;
    const rows = await this.convRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.booking', 'booking')
      .leftJoinAndSelect('c.guest', 'guest')
      .leftJoinAndSelect('c.host', 'host')
      .where('c.guest_user_id = :uid OR c.host_user_id = :uid', { uid: userId })
      .getMany();

    const withCounts: ConversationDto[] = [];
    const requestLines = new Map<string, ReturnType<MessagingService['requestLine']>>();
    for (const conv of rows) {
      requestLines.set(conv.id, this.requestLine(conv.booking));
      const isGuest = conv.guestUserId === userId;
      const counterpart = isGuest ? conv.host : conv.guest;
      if (!counterpart) continue;
      const unread = await this.unreadCountFor(conv, userId);
      const dto = this.toConversationDto(conv, userId, counterpart, unread, null);
      if (dto.archived !== wantArchived) continue;
      if (!matchesInboxFilter(
        conv,
        userId,
        filter,
        unread,
      )) continue;
      withCounts.push(dto);
    }

    for (const dto of withCounts) {
      const latest = await this.msgRepo.findOne({
        where: { conversationId: dto.id },
        order: { createdAt: 'DESC' },
      });
      if (latest) {
        dto.lastMessage = {
          text: this.preview(latest.text, latest.type, dto.role, requestLines.get(dto.id)),
          createdAt: latest.createdAt.getTime(),
          senderUserId: latest.senderUserId,
          type: latest.type,
        };
      }
    }

    withCounts.sort((a, b) => {
      const ka = inboxSortKey({
        replyDeadlineMs: a.replyDeadlineMs,
        lastActivityMs: a.lastMessage?.createdAt ?? a.updatedAt,
        bookingStatus: a.bookingSnapshot?.status ?? null,
        viewerIsHost: a.role === 'host',
      });
      const kb = inboxSortKey({
        replyDeadlineMs: b.replyDeadlineMs,
        lastActivityMs: b.lastMessage?.createdAt ?? b.updatedAt,
        bookingStatus: b.bookingSnapshot?.status ?? null,
        viewerIsHost: b.role === 'host',
      });
      if (ka[0] !== kb[0]) return ka[0] - kb[0];
      if (ka[1] !== kb[1]) return ka[1] - kb[1];
      return ka[2] - kb[2];
    });
    return withCounts;
  }

  async unreadTotalForUser(userId: string): Promise<number> {
    const rows = await this.convRepo.find({
      where: [{ guestUserId: userId }, { hostUserId: userId }],
      relations: ['booking'],
    });
    let total = 0;
    for (const conv of rows) {
      const booking = conv.booking;
      const bookingLite = booking
        ? {
            status: booking.status,
            guestUserId: booking.guestUserId,
            hostUserId: booking.hostUserId,
            bookingDates: booking.bookingDates as { start?: number; end?: number },
            lifecycle: booking.lifecycle as Record<string, unknown>,
          }
        : null;
      if (
        isArchivedForUser(
          {
            id: conv.id,
            guestUserId: conv.guestUserId,
            hostUserId: conv.hostUserId,
            guestArchivedAt: conv.guestArchivedAt,
            hostArchivedAt: conv.hostArchivedAt,
            booking: bookingLite,
          },
          userId,
        )
      ) {
        continue;
      }
      total += await this.unreadCountFor(conv, userId);
    }
    return total;
  }

  async getConversationById(userId: string, id: string): Promise<ConversationDto> {
    const conv = await this.convRepo.findOne({
      where: { id },
      relations: ['booking', 'guest', 'host'],
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.guestUserId !== userId && conv.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const counterpart = conv.guestUserId === userId ? conv.host : conv.guest;
    const unread = await this.unreadCountFor(conv, userId);
    const latest = await this.msgRepo.findOne({
      where: { conversationId: conv.id },
      order: { createdAt: 'DESC' },
    });
    return this.toConversationDto(conv, userId, counterpart, unread, latest);
  }

  async findOrCreateForBooking(userId: string, bookingId: string): Promise<ConversationDto> {
    const booking = await this.bookingsRepo.findOne({
      where: { id: bookingId },
      relations: ['guest', 'host'],
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.guestUserId !== userId && booking.hostUserId !== userId) {
      throw new ForbiddenException();
    }

    let conv = await this.convRepo.findOne({
      where: { bookingId },
      relations: ['booking', 'guest', 'host'],
    });

    if (!conv) {
      conv = this.convRepo.create({
        bookingId,
        guestUserId: booking.guestUserId,
        hostUserId: booking.hostUserId,
      });
      conv = await this.convRepo.save(conv);
      conv.booking = booking;
      conv.guest = booking.guest;
      conv.host = booking.host;

      if (booking.introMessage?.trim()) {
        await this.postMessage(conv, {
          senderUserId: booking.guestUserId,
          type: 'text',
          text: booking.introMessage.trim(),
        });
      }
      await this.postMessage(conv, {
        senderUserId: null,
        type: 'system',
        text: booking.instantBooking
          ? 'Trip confirmed — say hi and finalise details.'
          : 'Trip request sent. The host will respond shortly.',
        metadata: { bookingStatus: booking.status },
      });
      // The user who created the booking (guest) shouldn't see their own
      // request-sent system message as unread.
      const now = new Date();
      if (userId === booking.guestUserId) {
        conv!.guestLastReadAt = now;
      } else if (userId === booking.hostUserId) {
        conv!.hostLastReadAt = now;
      }
      await this.convRepo.save(conv!);
      // Reload with latest state
      conv = await this.convRepo.findOne({
        where: { id: conv!.id },
        relations: ['booking', 'guest', 'host'],
      });
    }

    const counterpart = conv!.guestUserId === userId ? conv!.host : conv!.guest;
    const unread = await this.unreadCountFor(conv!, userId);
    const latest = await this.msgRepo.findOne({
      where: { conversationId: conv!.id },
      order: { createdAt: 'DESC' },
    });
    return this.toConversationDto(conv!, userId, counterpart, unread, latest);
  }

  async listMessages(
    userId: string,
    conversationId: string,
    opts: { before?: number; take?: number } = {},
  ): Promise<{ messages: MessageDto[]; hasMore: boolean }> {
    const conv = await this.convRepo.findOne({
      where: { id: conversationId },
      relations: ['booking'],
    });
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.guestUserId !== userId && conv.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const line = this.requestLine(conv.booking);
    const take = Math.max(1, Math.min(100, opts.take ?? 50));
    const where: Record<string, unknown> = { conversationId };
    if (opts.before) {
      where.createdAt = LessThan(new Date(opts.before));
    }
    const rows = await this.msgRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: take + 1,
    });
    const hasMore = rows.length > take;
    const trimmed = hasMore ? rows.slice(0, take) : rows;
    trimmed.reverse();
    return {
      messages: trimmed.map((m) => this.toMessageDto(
        m,
        conv.guestUserId === userId ? 'guest' : 'host',
        line,
      )),
      hasMore,
    };
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    text: string,
  ): Promise<MessageDto> {
    const conv = await this.requireConversationForUser(userId, conversationId);
    const clean = String(text || '').trim();
    if (!clean) throw new BadRequestException('Message cannot be empty');
    if (clean.length > MAX_TEXT) {
      throw new BadRequestException(`Message must be under ${MAX_TEXT} characters`);
    }
    const metadata = isOffPlatformText(clean) ? { flag: 'off_platform' } : null;
    const saved = await this.postMessage(conv, {
      senderUserId: userId,
      type: 'text',
      text: clean,
      metadata,
    });
    this.notifyNewMessage(conv, userId, clean);
    return this.toMessageDto(saved);
  }

  /**
   * Post-accept photo message. Pre-accept bookings are rejected.
   * Image URL lives in metadata.imageUrl; text is a short preview label.
   */
  async sendImageMessage(
    userId: string,
    conversationId: string,
    imageUrl: string,
  ): Promise<MessageDto> {
    const conv = await this.requireConversationForUser(
      userId,
      conversationId,
      true,
    );
    await this.assertMediaUnlocked(conv);
    const url = String(imageUrl || '').trim();
    if (!url) throw new BadRequestException('Photo upload failed');
    const saved = await this.postMessage(conv, {
      senderUserId: userId,
      type: 'image',
      text: 'Photo',
      metadata: { imageUrl: url },
    });
    this.notifyNewMessage(conv, userId, 'Sent a photo');
    return this.toMessageDto(saved);
  }

  async sendLocationMessage(
    userId: string,
    conversationId: string,
    body: { lat: number; lng: number; label?: string; address?: string },
  ): Promise<MessageDto> {
    const conv = await this.requireConversationForUser(userId, conversationId, true);
    await this.assertMediaUnlocked(conv);
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new BadRequestException('Valid coordinates required');
    }
    const label = String(body.label || body.address || 'Shared location').trim().slice(0, 200);
    const saved = await this.postMessage(conv, {
      senderUserId: userId,
      type: 'location',
      text: label,
      metadata: {
        lat,
        lng,
        label,
        address: body.address ? String(body.address).trim().slice(0, 512) : null,
      },
    });
    this.notifyNewMessage(conv, userId, 'Shared a location');
    return this.toMessageDto(saved);
  }

  async markRead(
    userId: string,
    conversationId: string,
  ): Promise<{ unreadCount: number }> {
    const conv = await this.convRepo.findOne({ where: { id: conversationId } });
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.guestUserId !== userId && conv.hostUserId !== userId) {
      throw new ForbiddenException();
    }
    const now = new Date();
    if (conv.guestUserId === userId) conv.guestLastReadAt = now;
    else conv.hostLastReadAt = now;
    await this.convRepo.save(conv);
    return { unreadCount: 0 };
  }

  /**
   * Internal helper used by booking lifecycle hooks to append a system message
   * (or user text) without going through the auth-checked send flow.
   */
  async postMessage(
    conv: ConversationEntity,
    payload: {
      senderUserId: string | null;
      type: MessageType;
      text: string;
      metadata?: Record<string, unknown> | null;
    },
  ): Promise<MessageEntity> {
    const msg = this.msgRepo.create({
      conversationId: conv.id,
      senderUserId: payload.senderUserId,
      type: payload.type,
      text: payload.text,
      metadata: payload.metadata ?? null,
    });
    const saved = await this.msgRepo.save(msg);
    conv.lastMessageAt = saved.createdAt;
    conv.lastMessagePreview = this.preview(saved.text, saved.type);
    if (payload.senderUserId) {
      await this.clearRecipientArchive(conv, payload.senderUserId);
    }
    if (payload.senderUserId === conv.guestUserId) {
      conv.guestLastReadAt = saved.createdAt;
    } else if (payload.senderUserId === conv.hostUserId) {
      conv.hostLastReadAt = saved.createdAt;
    }
    await this.convRepo.save(conv);
    return saved;
  }

  /**
   * Public helper for lifecycle events (booking accept/decline/cancel/complete etc.).
   * Ensures the conversation exists for the booking and appends a system message.
   */
  async postBookingSystemMessage(
    bookingId: string,
    text: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      const booking = await this.bookingsRepo.findOne({ where: { id: bookingId } });
      if (!booking) return;
      let conv = await this.convRepo.findOne({ where: { bookingId } });
      if (!conv) {
        conv = this.convRepo.create({
          bookingId,
          guestUserId: booking.guestUserId,
          hostUserId: booking.hostUserId,
        });
        conv = await this.convRepo.save(conv);
        if (booking.introMessage?.trim()) {
          await this.postMessage(conv, {
            senderUserId: booking.guestUserId,
            type: 'text',
            text: booking.introMessage.trim(),
          });
        }
      }
      await this.postMessage(conv, {
        senderUserId: null,
        type: 'system',
        text,
        metadata: metadata ?? null,
      });
    } catch {
      // Never fail the booking action because of a messaging hiccup
    }
  }

  private recipientMuted(conv: ConversationEntity, recipientUserId: string): boolean {
    if (conv.guestUserId === recipientUserId) return !!conv.guestMutedAt;
    if (conv.hostUserId === recipientUserId) return !!conv.hostMutedAt;
    return false;
  }

  private async clearRecipientArchive(
    conv: ConversationEntity,
    senderUserId: string,
  ): Promise<void> {
    let changed = false;
    if (senderUserId === conv.guestUserId && conv.hostArchivedAt) {
      conv.hostArchivedAt = null;
      changed = true;
    } else if (senderUserId === conv.hostUserId && conv.guestArchivedAt) {
      conv.guestArchivedAt = null;
      changed = true;
    }
    if (changed) await this.convRepo.save(conv);
  }

  private notifyNewMessage(
    conv: ConversationEntity,
    senderUserId: string,
    preview: string,
  ): void {
    if (!conv.bookingId) return;
    const recipientId =
      senderUserId === conv.hostUserId ? conv.guestUserId : conv.hostUserId;
    if (this.recipientMuted(conv, recipientId)) return;
    if (senderUserId === conv.hostUserId) {
      this.notifications.newMessageFromHost(conv.bookingId, preview);
    } else if (senderUserId === conv.guestUserId) {
      this.notifications.newMessageFromGuest(conv.bookingId, preview);
    }
  }

  async setArchived(userId: string, conversationId: string, archived: boolean) {
    const conv = await this.requireConversationForUser(userId, conversationId, true);
    const isGuest = conv.guestUserId === userId;
    const now = archived ? new Date() : null;
    if (isGuest) conv.guestArchivedAt = now;
    else conv.hostArchivedAt = now;
    await this.convRepo.save(conv);
    const counterpart = isGuest ? conv.host : conv.guest;
    const unread = await this.unreadCountFor(conv, userId);
    return this.toConversationDto(conv, userId, counterpart, unread, null);
  }

  async setMuted(userId: string, conversationId: string, muted: boolean) {
    const conv = await this.requireConversationForUser(userId, conversationId, true);
    const isGuest = conv.guestUserId === userId;
    const now = muted ? new Date() : null;
    if (isGuest) conv.guestMutedAt = now;
    else conv.hostMutedAt = now;
    await this.convRepo.save(conv);
    const counterpart = isGuest ? conv.host : conv.guest;
    const unread = await this.unreadCountFor(conv, userId);
    return this.toConversationDto(conv, userId, counterpart, unread, null);
  }

  async reportConversation(
    user: UserEntity,
    conversationId: string,
    message: string,
  ): Promise<{ caseNumber?: string }> {
    const conv = await this.requireConversationForUser(user.id, conversationId, true);
    const recent = await this.msgRepo.find({
      where: { conversationId },
      order: { createdAt: 'DESC' },
      take: 20,
    });
    const lines = recent
      .slice()
      .reverse()
      .map((m) => {
        const who = m.senderUserId ? m.senderUserId.slice(0, 8) : 'system';
        return `[${m.createdAt.toISOString()}] ${who}: ${m.text}`;
      });
    const transcript = lines.join('\n');
    const body = `${message.trim()}\n\n--- Last messages ---\n${transcript}`;
    try {
      const result = await this.support.create(user, {
        topic: 'Message report',
        message: body.slice(0, 4000),
        bookingId: conv.bookingId,
      });
      return { caseNumber: result.caseNumber };
    } catch {
      const subject = `Message report — ${user.email}`;
      await this.pinpoint.sendSimpleEmail(
        'support@rentyourride.ca',
        subject,
        body,
        user.email,
      );
      return {};
    }
  }

  async blockCounterpart(userId: string, conversationId: string) {
    const conv = await this.requireConversationForUser(userId, conversationId, true);
    const booking = conv.booking;
    if (!booking || !canBlockCounterpart(booking)) {
      throw new BadRequestException('You can only block after the trip has ended.');
    }
    const counterpartId =
      conv.guestUserId === userId ? conv.hostUserId : conv.guestUserId;
    const pairs = [
      { blockerUserId: userId, blockedUserId: counterpartId },
      { blockerUserId: counterpartId, blockedUserId: userId },
    ];
    for (const row of pairs) {
      const exists = await this.blockRepo.findOne({ where: row });
      if (!exists) await this.blockRepo.save(this.blockRepo.create(row));
    }
    return { blocked: true };
  }

  async assertUsersNotBlocked(hostUserId: string, guestUserId: string): Promise<void> {
    if (await usersBlockedEitherWay(this.blockRepo, hostUserId, guestUserId)) {
      // Never mention blocking to the guest — looks like a normal availability miss.
      throw new BadRequestException("This ride isn't available for your dates");
    }
  }

  async searchMessages(
    userId: string,
    opts: { q: string; type: 'everything' | 'photos' | 'places'; take?: number },
  ): Promise<{ results: MessageSearchHit[] }> {
    const take = Math.max(1, Math.min(80, opts.take ?? 40));
    const q = String(opts.q || '').trim();
    if (q.length < 2) {
      return { results: [] };
    }
    // Use entity property paths (createdAt / guestUserId). Raw DB names in
    // orderBy break TypeORM getMany ("Cannot read properties of undefined
    // (reading 'databaseName')") and 500 the search route on bedev.
    const qb = this.msgRepo
      .createQueryBuilder('m')
      .innerJoin('m.conversation', 'c')
      .where('(c.guestUserId = :uid OR c.hostUserId = :uid)', { uid: userId })
      .orderBy('m.createdAt', 'DESC')
      .take(take);

    if (opts.type === 'photos') {
      qb.andWhere('m.type = :t', { t: 'image' });
    } else if (opts.type === 'places') {
      qb.andWhere('m.type = :t', { t: 'location' });
    } else {
      qb.andWhere('m.type IN (:...types)', { types: ['text', 'system'] });
      qb.andWhere('m.text ILIKE :pat', { pat: `%${q.replace(/[%_]/g, '\\$&')}%` });
    }

    const msgs = await qb.getMany();
    const convIds = [...new Set(msgs.map((m) => m.conversationId))];
    const convs = convIds.length
      ? await this.convRepo.find({
          where: { id: In(convIds) },
          relations: ['guest', 'host', 'booking'],
        })
      : [];
    const convById = new Map(convs.map((c) => [c.id, c]));

    const results: MessageSearchHit[] = [];
    for (const m of msgs) {
      const conv = convById.get(m.conversationId);
      if (!conv) continue;
      const isGuest = conv.guestUserId === userId;
      const counterpart = isGuest ? conv.host : conv.guest;
      if (!counterpart) continue;
      const booking = conv.booking;
      const bookingLite = booking
        ? {
            status: booking.status,
            guestUserId: booking.guestUserId,
            hostUserId: booking.hostUserId,
            replyDeadline: booking.replyDeadline,
            bookingDates: booking.bookingDates as { start?: number; end?: number },
            listingSnapshot: booking.listingSnapshot as Record<string, unknown>,
            lifecycle: booking.lifecycle as Record<string, unknown>,
          }
        : null;
      const dto = this.toMessageDto(
        m,
        conv.guestUserId === userId ? 'guest' : 'host',
        this.requestLine(conv.booking),
      );
      const counterpartDto = {
        id: counterpart.id,
        firstName: counterpart.firstName || '',
        lastName: counterpart.lastName || '',
        fullName:
          [counterpart.firstName, counterpart.lastName].filter(Boolean).join(' ').trim() ||
          counterpart.email ||
          'User',
        avatarUrl: counterpart.avatarUrl ?? null,
        rating: null as number | null,
        replyTimeLabel: null as string | null,
      };
      results.push({
        conversationId: conv.id,
        bookingId: conv.bookingId,
        counterpart: counterpartDto,
        message: dto,
        highlight: buildSearchHighlight(m.text, q),
        carLabel: carLabel(bookingLite),
        dateRangeLabel: dateRangeLabel(bookingLite),
        archived: isArchivedForUser(
          {
            id: conv.id,
            guestUserId: conv.guestUserId,
            hostUserId: conv.hostUserId,
            guestArchivedAt: conv.guestArchivedAt,
            hostArchivedAt: conv.hostArchivedAt,
            booking: bookingLite,
          },
          userId,
        ),
      });
    }
    return { results };
  }

  private mergeHostSettings(
    stored: UserEntity['hostMessagingSettings'],
  ): {
    autoMessages: Record<string, { enabled: boolean; text: string }>;
    savedReplies: Array<{ id: string; title: string; text: string }>;
  } {
    const autoMessages = { ...DEFAULT_AUTO_MESSAGES };
    const raw = stored?.autoMessages || {};
    for (const key of Object.keys(DEFAULT_AUTO_MESSAGES) as AutoMessageKind[]) {
      const row = raw[key];
      if (row) {
        autoMessages[key] = {
          enabled: row.enabled ?? DEFAULT_AUTO_MESSAGES[key].enabled,
          text: typeof row.text === 'string' && row.text.trim()
            ? row.text
            : DEFAULT_AUTO_MESSAGES[key].text,
        };
      }
    }
    const savedReplies = Array.isArray(stored?.savedReplies)
      ? stored.savedReplies.filter((r) => r?.id && r?.title && r?.text)
      : [];
    return { autoMessages, savedReplies };
  }

  async getHostMessagingSettings(userId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    return this.mergeHostSettings(user.hostMessagingSettings);
  }

  async putHostMessagingSettings(
    userId: string,
    body: { autoMessages?: Record<string, { enabled?: boolean; text?: string }> },
  ) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const current = this.mergeHostSettings(user.hostMessagingSettings);
    const incoming = body.autoMessages || {};
    for (const key of Object.keys(DEFAULT_AUTO_MESSAGES) as AutoMessageKind[]) {
      const row = incoming[key];
      if (!row) continue;
      current.autoMessages[key] = {
        enabled: row.enabled ?? current.autoMessages[key].enabled,
        text:
          typeof row.text === 'string' && row.text.trim()
            ? row.text.trim()
            : current.autoMessages[key].text,
      };
    }
    user.hostMessagingSettings = {
      ...user.hostMessagingSettings,
      autoMessages: current.autoMessages,
      savedReplies: current.savedReplies,
    };
    await this.usersRepo.save(user);
    return current;
  }

  async createSavedReply(
    userId: string,
    body: { title: string; text: string },
  ) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const merged = this.mergeHostSettings(user.hostMessagingSettings);
    const row = {
      id: randomUUID(),
      title: body.title.trim(),
      text: body.text.trim(),
    };
    merged.savedReplies = [...merged.savedReplies, row].slice(0, 40);
    user.hostMessagingSettings = {
      autoMessages: merged.autoMessages,
      savedReplies: merged.savedReplies,
    };
    await this.usersRepo.save(user);
    return merged;
  }

  async updateSavedReply(
    userId: string,
    replyId: string,
    patch: { title?: string; text?: string },
  ) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const merged = this.mergeHostSettings(user.hostMessagingSettings);
    const idx = merged.savedReplies.findIndex((r) => r.id === replyId);
    if (idx < 0) throw new NotFoundException('Saved reply not found');
    if (patch.title != null) merged.savedReplies[idx].title = patch.title.trim();
    if (patch.text != null) merged.savedReplies[idx].text = patch.text.trim();
    user.hostMessagingSettings = {
      autoMessages: merged.autoMessages,
      savedReplies: merged.savedReplies,
    };
    await this.usersRepo.save(user);
    return merged;
  }

  async deleteSavedReply(userId: string, replyId: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const merged = this.mergeHostSettings(user.hostMessagingSettings);
    merged.savedReplies = merged.savedReplies.filter((r) => r.id !== replyId);
    user.hostMessagingSettings = {
      autoMessages: merged.autoMessages,
      savedReplies: merged.savedReplies,
    };
    await this.usersRepo.save(user);
    return merged;
  }

  /** Fire once per booking + kind (deduped). Skips past scheduled times except `booked`. */
  async trySendAutoMessage(bookingId: string, kind: AutoMessageKind): Promise<void> {
    try {
      const booking = await this.bookingsRepo.findOne({
        where: { id: bookingId },
        relations: ['guest', 'host', 'listing'],
      });
      if (!booking) return;
      if (['cancelled', 'declined'].includes(booking.status)) return;
      const already = await this.autoSendRepo.findOne({ where: { bookingId, kind } });
      if (already) return;

      const host = await this.usersRepo.findOne({ where: { id: booking.hostUserId } });
      if (!host) return;
      const settings = this.mergeHostSettings(host.hostMessagingSettings);
      const template = settings.autoMessages[kind];
      if (!template?.enabled) return;

      const now = Date.now();
      const dates = booking.bookingDates as { start?: number; end?: number };
      const startMs = Number(dates?.start);
      const endMs = Number(dates?.end);
      const tz = listingTimeZone(booking.listing || (booking.listingSnapshot as any));
      const life = (booking.lifecycle || {}) as Record<string, unknown>;
      const checkoutMs = Number(life.guestCheckedOutAt) || endMs;
      if (kind !== 'booked') {
        let due = 0;
        let windowEnd = 0;
        if (kind === 'day_before') {
          due = dayBeforePickupSendMs(startMs, tz);
          windowEnd = startMs;
        } else if (kind === 'before_return') {
          due = beforeReturnSendMs(endMs);
          windowEnd = endMs;
        } else if (kind === 'after_checkout') {
          due = afterCheckoutSendMs(checkoutMs);
          windowEnd = checkoutMs;
        }
        if (!autoMessageStillInWindow(kind, { nowMs: now, dueMs: due, endMs: windowEnd })) {
          return;
        }
      }

      let conv = await this.convRepo.findOne({ where: { bookingId } });
      if (!conv) {
        conv = await this.convRepo.save(
          this.convRepo.create({
            bookingId,
            guestUserId: booking.guestUserId,
            hostUserId: booking.hostUserId,
          }),
        );
      }

      const snap = (booking.listingSnapshot || {}) as Record<string, unknown>;
      const car =
        carLabel({
          status: booking.status,
          guestUserId: booking.guestUserId,
          hostUserId: booking.hostUserId,
          listingSnapshot: snap,
        });
      const vars: Record<string, string> = {
        guest: booking.guest?.firstName || 'there',
        car,
        address: formatAddressLine(booking.pickupAddress) || '',
        pickup_time: formatTripClockInZone(startMs, tz),
        return_time: formatTripClockInZone(endMs, tz),
        check_in_instructions:
          typeof snap.checkInInstructions === 'string' ? snap.checkInInstructions : '',
      };
      const text = fillAutoPlaceholders(template.text, vars);
      if (!text.trim()) return;

      // Re-check status right before posting — skip cancelled/declined.
      const fresh = await this.bookingsRepo.findOne({
        where: { id: bookingId },
        select: ['id', 'status'],
      });
      if (!fresh || ['cancelled', 'declined'].includes(fresh.status)) return;

      await this.autoSendRepo.save(
        this.autoSendRepo.create({ bookingId, kind, conversationId: conv.id }),
      );
      await this.postMessage(conv, {
        senderUserId: booking.hostUserId,
        type: 'text',
        text,
        metadata: { auto: true, kind },
      });
    } catch {
      /* non-fatal */
    }
  }

  async runScheduledAutoMessages(): Promise<void> {
    const now = Date.now();
    const windowMs = 2 * 24 * 60 * 60 * 1000;
    const upcomingEnd = now + windowMs;
    const recentStart = now - windowMs;
    // Only trips starting soon or ending/checking out recently — not every booking.
    const active = await this.bookingsRepo
      .createQueryBuilder('b')
      .where('b.status IN (:...statuses)', {
        statuses: [
          'confirmed',
          'checkin_pending',
          'active',
          'checkout_pending',
          'extended',
          'extension_pending',
          'extension_declined',
          'completed',
        ],
      })
      .andWhere(
        `(
          ((b.booking_dates->>'start')::bigint BETWEEN :now AND :upcomingEnd)
          OR ((b.booking_dates->>'end')::bigint BETWEEN :recentStart AND :upcomingEnd)
          OR (
            NULLIF(b.lifecycle->>'guestCheckedOutAt', '') IS NOT NULL
            AND (b.lifecycle->>'guestCheckedOutAt')::bigint BETWEEN :recentStart AND :now
          )
        )`,
        { now, upcomingEnd, recentStart },
      )
      .getMany();
    for (const b of active) {
      await this.trySendAutoMessage(b.id, 'day_before');
      await this.trySendAutoMessage(b.id, 'before_return');
      if (b.status === 'completed') {
        await this.trySendAutoMessage(b.id, 'after_checkout');
      }
    }
  }
}
