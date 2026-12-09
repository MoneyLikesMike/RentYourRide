import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdminGuard } from '../common/admin.guard';
import { ConversationEntity } from '../entities/conversation.entity';
import { MessageEntity } from '../entities/message.entity';
import { fullName } from './admin.mapper';

@ApiTags('admin/conversations')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin/conversations')
export class AdminConversationsController {
  constructor(
    @InjectRepository(ConversationEntity)
    private readonly conversations: Repository<ConversationEntity>,
    @InjectRepository(MessageEntity)
    private readonly messages: Repository<MessageEntity>,
  ) {}

  @Get(':id/messages')
  async listMessages(@Param('id', ParseUUIDPipe) id: string) {
    const conversation = await this.conversations.findOne({ where: { id } });
    if (!conversation) throw new NotFoundException('Conversation not found');
    const rows = await this.messages.find({
      where: { conversationId: id },
      relations: ['sender'],
      order: { createdAt: 'ASC' },
    });
    return rows.map((m) => ({
      id: m.id,
      conversationId: m.conversationId,
      type: m.type,
      text: m.text,
      createdAt: m.createdAt,
      senderUserId: m.senderUserId,
      senderFullName: fullName(m.sender),
      metadata: m.metadata ? stripMessageMetadata(m.metadata) : null,
    }));
  }
}

function stripMessageMetadata(meta: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(meta)) {
    if (/token|password|otp|secret|bank|sin/i.test(key)) continue;
    out[key] = value;
  }
  return out;
}