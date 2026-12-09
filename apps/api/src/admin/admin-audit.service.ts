import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminAuditLogEntity } from '../entities/admin-audit-log.entity';
import {
  AdminAuditPageOptionsDto,
  PaginatedDto,
  PageMetaDto,
} from '../common/pagination.dto';
import { sanitizeForAdminAudit } from './admin-sanitize';

@Injectable()
export class AdminAuditService {
  constructor(
    @InjectRepository(AdminAuditLogEntity)
    private readonly audit: Repository<AdminAuditLogEntity>,
  ) {}

  async record(input: {
    adminUserId: string;
    action: string;
    targetType: string;
    targetId?: string | null;
    before?: unknown;
    after?: unknown;
  }): Promise<void> {
    const row = this.audit.create({
      adminUserId: input.adminUserId,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      beforeJson: input.before != null ? (sanitizeForAdminAudit(input.before) as Record<string, unknown>) : null,
      afterJson: input.after != null ? (sanitizeForAdminAudit(input.after) as Record<string, unknown>) : null,
    });
    await this.audit.save(row);
  }

  async list(opts: AdminAuditPageOptionsDto) {
    const qb = this.audit.createQueryBuilder('log').orderBy('log.created_at', 'DESC');
    if (opts.targetId?.trim()) {
      qb.andWhere('log.target_id = :targetId', { targetId: opts.targetId.trim() });
    }
    const [rows, itemCount] = await qb.skip(opts.skip).take(opts.take).getManyAndCount();
    return new PaginatedDto(
      rows.map((row) => ({
        id: row.id,
        adminUserId: row.adminUserId,
        action: row.action,
        targetType: row.targetType,
        targetId: row.targetId,
        beforeJson: row.beforeJson,
        afterJson: row.afterJson,
        createdAt: row.createdAt,
      })),
      new PageMetaDto(opts, itemCount),
    );
  }
}