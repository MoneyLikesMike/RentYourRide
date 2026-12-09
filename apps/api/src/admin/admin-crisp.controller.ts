import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AdminGuard } from '../common/admin.guard';
import { ReqUser } from '../common/req-user.decorator';
import { UserEntity } from '../entities/user.entity';
import { AdminAuditService } from './admin-audit.service';
import { AdminCrispService } from './admin-crisp.service';

class CrispMessageDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  template?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text!: string;
}

@ApiTags('admin/crisp')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), AdminGuard)
@Controller('admin')
export class AdminCrispController {
  constructor(
    private readonly crispAdmin: AdminCrispService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get('crisp/conversations')
  listConversations(@Query('state') state?: string) {
    const normalized = String(state || 'waiting')
      .trim()
      .toLowerCase();
    if (normalized !== 'waiting' && normalized !== 'unresolved') {
      throw new BadRequestException('state must be waiting or unresolved');
    }
    return this.crispAdmin.listConversations(normalized);
  }

  @Get('users/:id/crisp')
  memberCrisp(@Param('id', ParseUUIDPipe) id: string) {
    return this.crispAdmin.getMemberCrisp(id);
  }

  @Post('users/:id/crisp/message')
  async messageMember(
    @ReqUser() admin: UserEntity,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CrispMessageDto,
  ) {
    const text = String(body?.text || '').trim();
    if (!text) throw new BadRequestException('text is required');
    const result = await this.crispAdmin.sendMemberMessage(id, {
      template: body.template ?? null,
      text,
    });
    await this.audit.record({
      adminUserId: admin.id,
      action: 'crisp_message',
      targetType: 'user',
      targetId: id,
      after: {
        template: body.template ?? null,
        textLength: text.length,
        sessionId: result.sessionId,
      },
    });
    return result;
  }
}
