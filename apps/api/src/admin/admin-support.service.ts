import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { BookingEntity } from '../entities/booking.entity';
import { ConversationEntity } from '../entities/conversation.entity';
import { MessageEntity } from '../entities/message.entity';
import {
  SupportCaseEntity,
  type SupportCaseStatus,
} from '../entities/support-case.entity';
import { UserEntity } from '../entities/user.entity';
import { fullName, resolveImageUrl, tripNumber } from './admin.mapper';
import { adminBootstrapDryRun } from './admin-bootstrap-dry-run';

const STATUSES = new Set<SupportCaseStatus>(['new', 'in_progress', 'handled']);

@Injectable()
export class AdminSupportService implements OnModuleInit {
  private readonly log = new Logger(AdminSupportService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(SupportCaseEntity)
    private readonly cases: Repository<SupportCaseEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(MessageEntity)
    private readonly messages: Repository<MessageEntity>,
    @InjectRepository(ConversationEntity)
    private readonly conversations: Repository<ConversationEntity>,
  ) {}

  onModuleInit() {
    if (!adminBootstrapDryRun((key) => this.config.get<string>(key))) return;
    // A4: log how many after-trip help cases would be created (no writes).
    void this.syncAfterTripHelpCases().catch((err) => {
      this.log.warn(
        `A4 dry-run after-trip help sync failed: ${err instanceof Error ? err.message : err}`,
      );
    });
  }

  async countNewCases(): Promise<number> {
    await this.syncAfterTripHelpCases().catch(() => undefined);
    return this.cases.count({ where: { status: 'new' } });
  }

  async countUnhandledReports(): Promise<number> {
    const listed = await this.listReports({ take: 500, handled: 'open' });
    return listed.meta.itemCount;
  }

  async listCases(opts: {
    status?: string;
    topic?: string;
    page?: number;
    take?: number;
  }) {
    await this.syncAfterTripHelpCases().catch(() => undefined);
    const page = Math.max(1, Number(opts.page) || 1);
    const take = Math.min(100, Math.max(1, Number(opts.take) || 25));
    const qb = this.cases
      .createQueryBuilder('c')
      .orderBy('c.createdAt', 'DESC')
      .skip((page - 1) * take)
      .take(take);
    const status = String(opts.status || '')
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
    if (status && STATUSES.has(status as SupportCaseStatus)) {
      qb.andWhere('c.status = :status', { status });
    }
    const topic = String(opts.topic || '').trim();
    if (topic) {
      qb.andWhere('LOWER(c.topic) = LOWER(:topic)', { topic });
    }
    const [rows, itemCount] = await qb.getManyAndCount();
    const userIds = [...new Set(rows.map((r) => r.userId))];
    const bookingIds = [...new Set(rows.map((r) => r.bookingId).filter(Boolean))] as string[];
    const members: UserEntity[] = userIds.length
      ? await this.users.find({ where: { id: In(userIds) } })
      : [];
    const bookings: BookingEntity[] = bookingIds.length
      ? await this.bookings.find({ where: { id: In(bookingIds) } })
      : [];
    const byUser = new Map<string, UserEntity>(members.map((u) => [u.id, u] as const));
    const byBooking = new Map<string, BookingEntity>(bookings.map((b) => [b.id, b] as const));
    const topics = await this.cases
      .createQueryBuilder('c')
      .select('DISTINCT c.topic', 'topic')
      .orderBy('topic', 'ASC')
      .getRawMany<{ topic: string }>();
    return {
      data: rows.map((row) =>
        this.toCaseRow(row, byUser.get(row.userId), row.bookingId ? byBooking.get(row.bookingId) : undefined),
      ),
      meta: {
        page,
        take,
        itemCount,
        pageCount: Math.ceil(itemCount / take) || 0,
      },
      topics: topics.map((t) => t.topic).filter(Boolean),
    };
  }

  async getCase(id: string) {
    await this.syncAfterTripHelpCases().catch(() => undefined);
    const row = await this.cases.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Support case not found');
    const [member, booking] = await Promise.all([
      this.users.findOne({ where: { id: row.userId } }),
      row.bookingId ? this.bookings.findOne({ where: { id: row.bookingId } }) : null,
    ]);
    return {
      ...this.toCaseRow(row, member || undefined, booking || undefined),
      message: row.message,
      photos: (row.photoUrls || []).map((url) => resolveImageUrl(url)).filter(Boolean),
      adminNote: row.adminNote,
      handledAt: row.handledAt?.toISOString?.() ?? null,
      handledByUserId: row.handledByUserId,
      userEmail: row.userEmail,
      crispSessionId: row.crispSessionId,
      crispInboxUrl: row.crispSessionId
        ? `https://app.crisp.chat/website/${encodeURIComponent(
            process.env.CRISP_WEBSITE_ID || '',
          )}/inbox/${encodeURIComponent(row.crispSessionId)}/`
        : null,
      replyMailto: `mailto:${encodeURIComponent(row.userEmail)}?subject=${encodeURIComponent(
        `Re: ${formatCaseLabel(row.caseNumber)} · ${row.topic}`,
      )}`,
    };
  }

  async updateCase(
    id: string,
    admin: UserEntity,
    body: { status?: string; adminNote?: string | null },
  ) {
    const row = await this.cases.findOne({ where: { id } });
    if (!row) throw new NotFoundException('Support case not found');
    const before = {
      status: row.status,
      adminNote: row.adminNote,
      handledAt: row.handledAt,
      handledByUserId: row.handledByUserId,
    };
    if (body.status != null) {
      const status = String(body.status)
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_') as SupportCaseStatus;
      if (!STATUSES.has(status)) throw new BadRequestException('Unknown status');
      row.status = status;
      if (status === 'handled') {
        row.handledAt = new Date();
        row.handledByUserId = admin.id;
      } else if (before.status === 'handled') {
        row.handledAt = null;
        row.handledByUserId = null;
      }
    }
    if (body.adminNote !== undefined) {
      row.adminNote = body.adminNote == null ? null : String(body.adminNote);
    }
    await this.cases.save(row);
    return {
      before,
      after: {
        status: row.status,
        adminNote: row.adminNote,
        handledAt: row.handledAt,
        handledByUserId: row.handledByUserId,
      },
      case: await this.getCase(id),
    };
  }

  async listReports(opts: { page?: number; take?: number; handled?: string } = {}) {
    const take = Math.min(500, Math.max(1, Number(opts.take) || 100));
    const page = Math.max(1, Number(opts.page) || 1);
    const handledFilter = String(opts.handled || '')
      .trim()
      .toLowerCase();

    const bookings = await this.bookings
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.host', 'host')
      .leftJoinAndSelect('booking.guest', 'guest')
      .where(
        `jsonb_typeof(booking.lifecycle->'reports') = 'array' AND jsonb_array_length(booking.lifecycle->'reports') > 0`,
      )
      .orderBy('booking.updatedAt', 'DESC')
      .take(400)
      .getMany();

    const flat: Array<ReturnType<AdminSupportService['toReportRow']>> = [];
    for (const booking of bookings) {
      const life = (booking.lifecycle ?? {}) as Record<string, unknown>;
      const reports = Array.isArray(life.reports) ? life.reports : [];
      for (let i = 0; i < reports.length; i += 1) {
        flat.push(this.toReportRow(booking, reports[i], i));
      }
    }
    flat.sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
    const filtered =
      handledFilter === 'open'
        ? flat.filter((r) => !r.handledAt)
        : handledFilter === 'handled'
          ? flat.filter((r) => !!r.handledAt)
          : flat;
    const slice = filtered.slice((page - 1) * take, page * take);
    return {
      data: slice,
      meta: {
        page,
        take,
        itemCount: filtered.length,
        pageCount: Math.ceil(filtered.length / take) || 0,
      },
    };
  }

  async markReportHandled(
    bookingId: string,
    reportId: string,
    admin: UserEntity,
  ) {
    const booking = await this.bookings.findOne({
      where: { id: bookingId },
      relations: ['host', 'guest'],
    });
    if (!booking) throw new NotFoundException('Trip not found');
    const life = { ...((booking.lifecycle ?? {}) as Record<string, unknown>) };
    const reports = Array.isArray(life.reports)
      ? [...(life.reports as Array<Record<string, unknown>>)]
      : [];
    const idx = reports.findIndex(
      (row, i) => String(row.id ?? i) === String(reportId) || String(i) === String(reportId),
    );
    if (idx < 0) throw new NotFoundException('Report not found');
    const before = { ...reports[idx]! };
    const next = {
      ...reports[idx]!,
      handledAt: Date.now(),
      handledBy: admin.id,
    };
    reports[idx] = next;
    life.reports = reports;
    booking.lifecycle = life;
    await this.bookings.save(booking);
    return {
      before,
      after: next,
      report: this.toReportRow(booking, next, idx),
    };
  }

  /** Create a support case for after-trip help (called from bookings). */
  async createAfterTripHelpCase(input: {
    userId: string;
    userEmail: string;
    bookingId: string;
    messageId?: string | null;
    askedAt?: Date | null;
  }): Promise<SupportCaseEntity> {
    const caseNumber = await this.nextCaseNumber();
    const askedAt =
      input.askedAt instanceof Date && !Number.isNaN(input.askedAt.getTime())
        ? input.askedAt
        : new Date();
    const row = this.cases.create({
      caseNumber,
      userId: input.userId,
      userEmail: input.userEmail,
      topic: 'After-trip charges help',
      message: AFTER_TRIP_HELP_MESSAGE,
      bookingId: input.bookingId,
      kind: 'after_trip_help',
      photoUrls: null,
      status: 'new',
      adminNote: input.messageId ? `__msg:${input.messageId}` : null,
      handledAt: null,
      handledByUserId: null,
      createdAt: askedAt,
    });
    const saved = await this.cases.save(row);
    // CreateDateColumn can ignore an explicit value on insert — force ask time.
    if (Math.abs(saved.createdAt.getTime() - askedAt.getTime()) > 1000) {
      await this.cases
        .createQueryBuilder()
        .update(SupportCaseEntity)
        .set({ createdAt: askedAt })
        .where('id = :id', { id: saved.id })
        .execute();
      saved.createdAt = askedAt;
    }
    return saved;
  }

  /**
   * Turn conversation after-trip help messages into support cases so 72A8-style
   * help requests appear in Support, not only in chat.
   * Created = when the member asked (message time). Dedupe on booking + time + message.
   */
  async syncAfterTripHelpCases(): Promise<number> {
    const dryRun = adminBootstrapDryRun((key) => this.config.get<string>(key));
    const rows = await this.messages
      .createQueryBuilder('m')
      .where(`m.metadata->>'event' = :event`, { event: 'after_trip_charges_help' })
      .orderBy('m.createdAt', 'ASC')
      .take(200)
      .getMany();
    if (!rows.length) return 0;

    const existing = await this.cases.find({
      where: { kind: 'after_trip_help' },
      take: 400,
    });
    const byMsg = new Map<string, SupportCaseEntity>();
    for (const c of existing) {
      for (const id of messageIdsFromNote(c.adminNote)) {
        byMsg.set(id, c);
      }
    }

    const convIds = [...new Set(rows.map((m) => m.conversationId))];
    const convs = convIds.length
      ? await this.conversations.find({ where: { id: In(convIds) } })
      : [];
    const byConv = new Map(convs.map((c) => [c.id, c]));
    const bookingIds = [
      ...new Set(convs.map((c) => c.bookingId).filter(Boolean)),
    ] as string[];
    const bookings = bookingIds.length
      ? await this.bookings.find({ where: { id: In(bookingIds) } })
      : [];
    const byBooking = new Map(bookings.map((b) => [b.id, b]));
    const guestIds = [...new Set(bookings.map((b) => b.guestUserId))];
    const guests = guestIds.length
      ? await this.users.find({ where: { id: In(guestIds) } })
      : [];
    const byGuest = new Map(guests.map((u) => [u.id, u]));

    // Fix Created on already-imported cases to the member's ask time.
    const toSave: SupportCaseEntity[] = [];
    for (const msg of rows) {
      const linked = byMsg.get(msg.id);
      if (!linked) continue;
      const askedAt = msg.createdAt instanceof Date ? msg.createdAt : new Date(msg.createdAt);
      if (
        Number.isNaN(askedAt.getTime()) ||
        Math.abs(linked.createdAt.getTime() - askedAt.getTime()) < 1000
      ) {
        continue;
      }
      linked.createdAt = askedAt;
      toSave.push(linked);
    }
    if (toSave.length && !dryRun) await this.cases.save(toSave);

    const dedupeKeys = new Set<string>();
    for (const c of existing) {
      dedupeKeys.add(
        afterTripDedupeKey(c.bookingId, c.createdAt, c.message || AFTER_TRIP_HELP_MESSAGE),
      );
    }

    let inserted = 0;
    for (const msg of rows) {
      if (byMsg.has(msg.id)) continue;
      const conv = byConv.get(msg.conversationId);
      const bookingId = conv?.bookingId || null;
      if (!bookingId) continue;
      const booking = byBooking.get(bookingId);
      if (!booking) continue;
      const askedAt = msg.createdAt instanceof Date ? msg.createdAt : new Date(msg.createdAt);
      const key = afterTripDedupeKey(bookingId, askedAt, AFTER_TRIP_HELP_MESSAGE);
      if (dedupeKeys.has(key)) {
        // Same booking + time + message → one case; attach this msg id for tracking.
        const keeper = existing.find(
          (c) =>
            afterTripDedupeKey(c.bookingId, c.createdAt, c.message || AFTER_TRIP_HELP_MESSAGE) ===
            key,
        );
        if (keeper) {
          const note = String(keeper.adminNote || '');
          if (!note.includes(msg.id)) {
            keeper.adminNote = note
              ? `${note}\n__msg:${msg.id}`
              : `__msg:${msg.id}`;
            if (!dryRun) await this.cases.save(keeper);
          }
          byMsg.set(msg.id, keeper);
        }
        continue;
      }
      if (dryRun) {
        dedupeKeys.add(key);
        byMsg.set(msg.id, { id: 'dry-run' } as SupportCaseEntity);
        inserted += 1;
        continue;
      }
      const guest = byGuest.get(booking.guestUserId);
      const created = await this.createAfterTripHelpCase({
        userId: booking.guestUserId,
        userEmail: guest?.email || 'unknown@rentyourride.ca',
        bookingId,
        messageId: msg.id,
        askedAt,
      });
      existing.push(created);
      byMsg.set(msg.id, created);
      dedupeKeys.add(key);
      inserted += 1;
    }

    if (dryRun) {
      this.log.log(
        `A4 dry-run: after-trip help → support case would create ${inserted} case(s) (no writes)`,
      );
      return inserted;
    }

    // Collapse duplicate cases left from earlier imports (same booking + time + message).
    await this.collapseDuplicateAfterTripCases(existing);
    return inserted;
  }

  private async collapseDuplicateAfterTripCases(rows: SupportCaseEntity[]) {
    const groups = new Map<string, SupportCaseEntity[]>();
    for (const row of rows) {
      if (row.kind !== 'after_trip_help') continue;
      const key = afterTripDedupeKey(
        row.bookingId,
        row.createdAt,
        row.message || AFTER_TRIP_HELP_MESSAGE,
      );
      const list = groups.get(key) || [];
      list.push(row);
      groups.set(key, list);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const [keeper, ...dupes] = list;
      const msgIds = new Set(messageIdsFromNote(keeper!.adminNote));
      for (const dupe of dupes) {
        for (const id of messageIdsFromNote(dupe.adminNote)) msgIds.add(id);
        await this.cases.delete({ id: dupe.id });
      }
      const note = [...msgIds].map((id) => `__msg:${id}`).join('\n');
      if (note && keeper!.adminNote !== note) {
        keeper!.adminNote = note;
        await this.cases.save(keeper!);
      }
    }
  }

  private toCaseRow(
    row: SupportCaseEntity,
    member?: UserEntity,
    booking?: BookingEntity,
  ) {
    return {
      id: row.id,
      caseNumber: row.caseNumber,
      caseLabel: formatCaseLabel(row.caseNumber),
      topic: row.topic,
      kind: row.kind,
      status: row.status,
      statusLabel: statusLabel(row.status),
      memberId: row.userId,
      memberName: member ? fullName(member) : row.userEmail,
      bookingId: row.bookingId,
      tripNumber: row.bookingId ? tripNumber(row.bookingId) : null,
      crispSessionId: row.crispSessionId || null,
      createdAt:
        row.createdAt instanceof Date
          ? row.createdAt.toISOString()
          : String(row.createdAt || ''),
      listingTitle: booking
        ? String((booking.listingSnapshot as { title?: string } | null)?.title || '') ||
          null
        : null,
    };
  }

  private toReportRow(
    booking: BookingEntity,
    raw: unknown,
    index: number,
  ) {
    const row = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const issues = Array.isArray(row.issues)
      ? row.issues.map((i) => String(i))
      : row.issue
        ? [String(row.issue)]
        : [];
    const photoRaw = Array.isArray(row.photoUris)
      ? row.photoUris
      : Array.isArray(row.photos)
        ? row.photos
        : [];
    const photos = photoRaw
      .map((p) => resolveReportPhotoUrl(p))
      .filter((p): p is string => !!p);
    const reporterId = typeof row.userId === 'string' ? row.userId : null;
    const reporterRole =
      reporterId && reporterId === booking.hostUserId
        ? 'host'
        : reporterId && reporterId === booking.guestUserId
          ? 'guest'
          : typeof row.reportedBy === 'string'
            ? row.reportedBy
            : typeof row.role === 'string'
              ? row.role
              : null;
    const createdMs =
      typeof row.createdAt === 'number'
        ? row.createdAt
        : typeof row.reportedAt === 'number'
          ? row.reportedAt
          : null;
    const handledAt =
      typeof row.handledAt === 'number'
        ? new Date(row.handledAt).toISOString()
        : typeof row.handledAt === 'string'
          ? row.handledAt
          : null;
    return {
      id: String(row.id ?? index),
      bookingId: booking.id,
      tripNumber: tripNumber(booking.id),
      reporterRole,
      reporterId,
      reporterName:
        reporterRole === 'host'
          ? fullName(booking.host)
          : reporterRole === 'guest'
            ? fullName(booking.guest)
            : null,
      issues,
      note: typeof row.note === 'string' ? row.note : '',
      photos,
      createdAt: createdMs ? new Date(createdMs).toISOString() : null,
      handledAt,
      handledBy: typeof row.handledBy === 'string' ? row.handledBy : null,
    };
  }

  private async nextCaseNumber(): Promise<string> {
    for (let i = 0; i < 8; i += 1) {
      const n = String(Math.floor(1000 + Math.random() * 9000));
      const clash = await this.cases.exist({ where: { caseNumber: n } });
      if (!clash) return n;
    }
    return Date.now().toString().slice(-4);
  }
}

const AFTER_TRIP_HELP_MESSAGE = 'The guest asked for help with the after-trip charges.';

/** Case #5392 — never RYR-5392 (that reads like a trip #). */
export function formatCaseLabel(caseNumber: string | null | undefined): string {
  const raw = String(caseNumber || '').trim();
  const digits = raw.replace(/^RYR-/i, '').trim() || raw;
  return digits ? `Case #${digits}` : 'Case';
}

function messageIdsFromNote(note: string | null | undefined): string[] {
  const text = String(note || '');
  const ids: string[] = [];
  const re = /__msg:([0-9a-f-]{36})/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    ids.push(match[1]!);
  }
  return ids;
}

/** Same booking + ask time (to the minute) + message = one case. */
function afterTripDedupeKey(
  bookingId: string | null | undefined,
  createdAt: Date | string | null | undefined,
  message: string,
): string {
  const when =
    createdAt instanceof Date
      ? createdAt
      : createdAt
        ? new Date(createdAt)
        : new Date(0);
  const minute = Number.isNaN(when.getTime())
    ? '0'
    : new Date(Math.floor(when.getTime() / 60_000) * 60_000).toISOString();
  return `${bookingId || ''}|${minute}|${String(message || '').trim()}`;
}

function resolveReportPhotoUrl(raw: unknown): string | null {
  if (typeof raw === 'string') {
    const url = resolveImageUrl(raw);
    return url || null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const uri =
    (typeof row.uri === 'string' && row.uri) ||
    (typeof row.url === 'string' && row.url) ||
    (typeof row.photo === 'string' && row.photo) ||
    (typeof row.imageUrl === 'string' && row.imageUrl) ||
    '';
  const url = resolveImageUrl(uri);
  return url || null;
}

function statusLabel(status: SupportCaseStatus): string {
  if (status === 'in_progress') return 'In progress';
  if (status === 'handled') return 'Handled';
  return 'New';
}
