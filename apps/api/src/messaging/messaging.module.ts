import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationEntity } from '../entities/conversation.entity';
import { MessageEntity } from '../entities/message.entity';
import { BookingEntity } from '../entities/booking.entity';
import { UserEntity } from '../entities/user.entity';
import { UserBlockEntity } from '../entities/user-block.entity';
import { AutoMessageSendEntity } from '../entities/auto-message-send.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { SupportModule } from '../support/support.module';
import { MessagingService } from './messaging.service';
import { MessagingController } from './messaging.controller';
import { MessagingSearchController } from './messaging-search.controller';
import { MessagingHostSettingsController } from './messaging-host-settings.controller';
import { AutoMessageScheduler } from './auto-message.scheduler';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ConversationEntity,
      MessageEntity,
      BookingEntity,
      UserEntity,
      UserBlockEntity,
      AutoMessageSendEntity,
    ]),
    NotificationsModule,
    SupportModule,
  ],
  providers: [MessagingService, AutoMessageScheduler],
  controllers: [
    MessagingController,
    MessagingSearchController,
    MessagingHostSettingsController,
  ],
  exports: [MessagingService],
})
export class MessagingModule {}
