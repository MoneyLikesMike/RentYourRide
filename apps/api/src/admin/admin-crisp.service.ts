import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrispService, type CrispConversationState } from '../crisp/crisp.service';
import { UserEntity } from '../entities/user.entity';

@Injectable()
export class AdminCrispService {
  constructor(
    private readonly crisp: CrispService,
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
  ) {}

  async listConversations(state: CrispConversationState) {
    const rows = await this.crisp.listConversations(state);
    return {
      configured: this.crisp.isConfigured(),
      inboxUrl: this.crisp.inboxUrl(),
      state,
      items: rows.map((row) => ({
        sessionId: row.sessionId,
        state: row.state,
        subject: row.subject,
        nickname: row.nickname,
        email: row.email,
        segments: row.segments,
        updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
        waitingSince: row.waitingSince
          ? new Date(row.waitingSince).toISOString()
          : null,
        waitingMs: row.waitingMs,
        waitingLabel: formatWait(row.waitingMs),
        inboxUrl: row.inboxUrl,
      })),
    };
  }

  async getMemberCrisp(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Member not found');
    const summary = await this.crisp.getMemberSummary({
      userId: user.id,
      email: user.email,
    });
    return {
      configured: this.crisp.isConfigured(),
      isTestAccount: this.crisp.canCreateForMember(user.email),
      bedevSafety: this.crisp.isBedevSafetyOn(),
      ...summary,
      lastChatLabel: summary.lastChatAt
        ? new Date(summary.lastChatAt).toLocaleString('en-CA', {
            timeZone: 'America/Winnipeg',
          })
        : null,
    };
  }

  async sendMemberMessage(
    userId: string,
    body: { template?: string | null; text: string },
  ) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('Member not found');
    if (!this.crisp.isConfigured()) {
      throw new BadRequestException('Crisp is not configured');
    }
    const nickname =
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.email;
    const result = await this.crisp.sendOperatorMessage({
      userId: user.id,
      email: user.email,
      nickname,
      phone: user.phone,
      text: body.text,
      template: body.template,
    });
    if (!result) {
      throw new BadRequestException('Could not send Crisp message');
    }
    return {
      ok: true,
      sessionId: result.sessionId,
      inboxUrl: this.crisp.inboxUrl(result.sessionId),
    };
  }
}

function formatWait(ms: number | null | undefined): string | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  if (hours < 48) return rem ? `${hours} h ${rem} min` : `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}
