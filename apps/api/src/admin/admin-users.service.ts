import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { UserEntity } from '../entities/user.entity';
import { BookingEntity } from '../entities/booking.entity';
import { ListingEntity } from '../entities/listing.entity';
import {
  AdminLicensesPageOptionsDto,
  AdminUsersPageOptionsDto,
  PaginatedDto,
  PageMetaDto,
} from '../common/pagination.dto';
import {
  BookingPhase,
  statusesForPhase,
  toAdminProfile,
  toDashboardMember,
  toLicenseVerificationRow,
  toUserBookingRow,
  toUserListingRow,
  fullName,
} from './admin.mapper';
import { DiditService } from '../didit/didit.service';
import { findEmailDomainTypo, knownTypoDomains } from '../common/email-domain-typos';
import { isTestAccountEmail } from './admin-test-account';
import { CreditLedgerEntity } from '../entities/credit-ledger.entity';
import { PushDeviceTokenEntity } from '../entities/push-device-token.entity';
import moment from 'moment-timezone';
import { ADMIN_OVERVIEW_TZ } from './admin-overview-period';

@Injectable()
export class AdminUsersService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
    @InjectRepository(BookingEntity)
    private readonly bookings: Repository<BookingEntity>,
    @InjectRepository(ListingEntity)
    private readonly listings: Repository<ListingEntity>,
    @InjectRepository(CreditLedgerEntity)
    private readonly creditLedger: Repository<CreditLedgerEntity>,
    @InjectRepository(PushDeviceTokenEntity)
    private readonly deviceTokens: Repository<PushDeviceTokenEntity>,
    private readonly didit: DiditService,
  ) {}

  /**
   * Domains on file that the admin chip would flag: the exact typo map plus
   * near-misses, so the "Email typos" filter matches what the chip shows.
   */
  private async typoDomainsInUse(): Promise<string[]> {
    const rows: { domain: string | null }[] = await this.users
      .createQueryBuilder('user')
      .select(`DISTINCT LOWER(SPLIT_PART(user.email, '@', 2))`, 'domain')
      .where('user.email IS NOT NULL')
      .getRawMany();
    const flagged = new Set(knownTypoDomains());
    for (const { domain } of rows) {
      if (domain && findEmailDomainTypo(`x@${domain}`)) flagged.add(domain);
    }
    return [...flagged];
  }

  async listMembers(
    opts: AdminUsersPageOptionsDto,
  ): Promise<PaginatedDto<ReturnType<typeof toDashboardMember>>> {
    const qb = this.users.createQueryBuilder('user');

    if (opts.query?.trim()) {
      const q = `%${opts.query.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(user.first_name) LIKE :q', { q })
            .orWhere('LOWER(user.last_name) LIKE :q', { q })
            .orWhere('LOWER(user.email) LIKE :q', { q })
            .orWhere('user.phone LIKE :raw', { raw: `%${opts.query!.trim()}%` });
        }),
      );
    }

    if (opts.emailTypo) {
      const domains = await this.typoDomainsInUse();
      qb.andWhere(
        `LOWER(SPLIT_PART(user.email, '@', 2)) IN (:...typoDomains)`,
        { typoDomains: domains },
      );
    }

    if (opts.blocked) {
      qb.andWhere('user.is_active = false');
    }
    if (opts.deletion) {
      qb.andWhere('user.deletion_requested_at IS NOT NULL');
    }
    if (opts.verified) {
      qb.andWhere('user.license_verified = true');
    }
    if (opts.test) {
      qb.andWhere(
        `(LOWER(SPLIT_PART(user.email, '@', 2)) = 'example.com'
          OR LOWER(user.email) LIKE '%+test%'
          OR LOWER(SPLIT_PART(user.email, '@', 1)) LIKE 'qa-%')`,
      );
    }
    if (opts.host) {
      qb.andWhere(
        `EXISTS (SELECT 1 FROM listings l WHERE l.host_user_id = user.id)
         OR EXISTS (SELECT 1 FROM bookings b WHERE b.host_user_id = user.id)`,
      );
    }
    if (opts.guest) {
      qb.andWhere(`EXISTS (SELECT 1 FROM bookings b WHERE b.guest_user_id = user.id)`);
    }
    if (opts.signupFrom?.trim()) {
      const from = moment
        .tz(opts.signupFrom.trim(), 'YYYY-MM-DD', ADMIN_OVERVIEW_TZ)
        .startOf('day')
        .toDate();
      qb.andWhere('user.created_at >= :signupFrom', { signupFrom: from });
    }
    if (opts.signupTo?.trim()) {
      const to = moment
        .tz(opts.signupTo.trim(), 'YYYY-MM-DD', ADMIN_OVERVIEW_TZ)
        .endOf('day')
        .toDate();
      qb.andWhere('user.created_at <= :signupTo', { signupTo: to });
    }

    const orderField =
      opts.field === 'email'
        ? 'user.email'
        : opts.field === 'fullName'
          ? "CONCAT(user.first_name, ' ', user.last_name)"
          : 'user.created_at';

    qb.orderBy(orderField, opts.order).skip(opts.skip).take(opts.take);
    const [rows, itemCount] = await qb.getManyAndCount();
    const counts = await this.memberCounts(rows.map((r) => r.id));
    return new PaginatedDto(
      rows.map((user) =>
        toDashboardMember(user, counts.get(user.id) ?? { tripsCount: 0, ridesCount: 0 }),
      ),
      new PageMetaDto(opts, itemCount),
    );
  }

  private async memberCounts(userIds: string[]) {
    const map = new Map<string, { tripsCount: number; ridesCount: number }>();
    if (!userIds.length) return map;
    // Trips = guest + host bookings (Dana as host was showing 0).
    const guestTripRows: { userId: string; tripsCount: string }[] = await this.bookings
      .createQueryBuilder('b')
      .select('b.guest_user_id', 'userId')
      .addSelect('COUNT(*)', 'tripsCount')
      .where('b.guest_user_id IN (:...userIds)', { userIds })
      .groupBy('b.guest_user_id')
      .getRawMany();
    const hostTripRows: { userId: string; tripsCount: string }[] = await this.bookings
      .createQueryBuilder('b')
      .select('b.host_user_id', 'userId')
      .addSelect('COUNT(*)', 'tripsCount')
      .where('b.host_user_id IN (:...userIds)', { userIds })
      .groupBy('b.host_user_id')
      .getRawMany();
    const rideRows: { userId: string; ridesCount: string }[] = await this.listings
      .createQueryBuilder('l')
      .select('l.host_user_id', 'userId')
      .addSelect('COUNT(*)', 'ridesCount')
      .where('l.host_user_id IN (:...userIds)', { userIds })
      .groupBy('l.host_user_id')
      .getRawMany();
    for (const id of userIds) map.set(id, { tripsCount: 0, ridesCount: 0 });
    for (const row of [...guestTripRows, ...hostTripRows]) {
      const slot = map.get(row.userId) ?? { tripsCount: 0, ridesCount: 0 };
      slot.tripsCount += Number(row.tripsCount) || 0;
      map.set(row.userId, slot);
    }
    for (const row of rideRows) {
      const slot = map.get(row.userId) ?? { tripsCount: 0, ridesCount: 0 };
      slot.ridesCount = Number(row.ridesCount) || 0;
      map.set(row.userId, slot);
    }
    return map;
  }

  async getCredits(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const rows = await this.creditLedger.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    return {
      balance: user.creditsBalance,
      rows: rows.map((row) => ({
        id: row.id,
        amount: row.amount,
        reason: row.reason,
        bookingId: row.bookingId,
        createdAt: row.createdAt,
      })),
    };
  }

  async getDevices(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');
    const rows = await this.deviceTokens.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
    return rows.map((row) => ({
      id: row.id,
      platform: row.platform,
      appBuild: row.deviceId,
      lastSeen: row.updatedAt,
    }));
  }

  async getMemberSnapshot(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    return toAdminProfile(user);
  }

  async getMember(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    try {
      await this.didit.reconcileUserLicense(id);
    } catch {
      /* keep stored status if Didit is unreachable */
    }
    const fresh = (await this.users.findOne({ where: { id } })) ?? user;
    const [credits, devices] = await Promise.all([
      this.getCredits(id),
      this.getDevices(id),
    ]);
    return {
      ...toAdminProfile(fresh),
      isTestAccount: isTestAccountEmail(fresh.email),
      creditsBalance: fresh.creditsBalance,
      credits,
      devices,
    };
  }

  async getMemberBookings(id: string, phase: BookingPhase) {
    const statuses = statusesForPhase(phase);
    if (!statuses.length) throw new BadRequestException('Invalid phase');
    const rows = await this.bookings
      .createQueryBuilder('booking')
      .leftJoinAndSelect('booking.guest', 'guest')
      .leftJoinAndSelect('booking.host', 'host')
      .leftJoinAndSelect('booking.listing', 'listing')
      .where('booking.status IN (:...statuses)', { statuses })
      .andWhere('(booking.guest_user_id = :id OR booking.host_user_id = :id)', { id })
      .orderBy('booking.created_at', 'DESC')
      .getMany();
    return rows.map((row) => toUserBookingRow(row, id));
  }

  async getMemberListings(id: string) {
    const rows = await this.listings.find({
      where: { hostUserId: id },
      relations: ['host'],
      order: { createdAt: 'DESC' },
    });
    return rows.map(toUserListingRow);
  }

  async updateMember(id: string, patch: Partial<UserEntity>) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    if (patch.firstName != null) user.firstName = String(patch.firstName).trim();
    if (patch.lastName != null) user.lastName = String(patch.lastName).trim();
    if (patch.phone != null) user.phone = String(patch.phone).trim() || null;
    if (patch.aboutBio != null) user.aboutBio = String(patch.aboutBio);
    await this.users.save(user);
    return toAdminProfile(user);
  }

  async deleteMember(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    // Must deactivate (block) before hard-delete — matches admin product rule.
    if (user.isActive !== false) {
      throw new BadRequestException(
        'Deactivate the user before deleting. Active users cannot be deleted.',
      );
    }
    await this.users.remove(user);
    return { affected: 1 };
  }

  async blockUser(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    user.isActive = false;
    await this.users.save(user);
    return toAdminProfile(user);
  }

  async unblockUser(id: string) {
    const user = await this.users.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    user.isActive = true;
    await this.users.save(user);
    return toAdminProfile(user);
  }

  async listLicenseVerifications(opts: AdminLicensesPageOptionsDto) {
    const qb = this.users
      .createQueryBuilder('user')
      .where(
        'user.license_verified = false AND user.license_verification_status IN (:...statuses)',
        {
          statuses: ['pending_review', 'in_progress', 'submitted', 'In Progress', 'In Review'],
        },
      );

    if (opts.query?.trim()) {
      const q = `%${opts.query.trim().toLowerCase()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('LOWER(user.first_name) LIKE :q', { q })
            .orWhere('LOWER(user.last_name) LIKE :q', { q })
            .orWhere('LOWER(user.email) LIKE :q', { q });
        }),
      );
    }

    qb.orderBy("CONCAT(user.first_name, ' ', user.last_name)", opts.order)
      .skip(opts.skip)
      .take(opts.take);
    const [rows, itemCount] = await qb.getManyAndCount();
    return new PaginatedDto(
      rows.map(toLicenseVerificationRow),
      new PageMetaDto(opts, itemCount),
    );
  }
}
