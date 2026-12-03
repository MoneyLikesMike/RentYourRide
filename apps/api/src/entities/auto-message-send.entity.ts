import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** Dedupe log so each automatic message kind fires once per booking. */
@Entity('auto_message_sends')
@Index(['bookingId', 'kind'], { unique: true })
export class AutoMessageSendEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @Column({ type: 'varchar', length: 32 })
  kind: string;

  @Column({ name: 'conversation_id', type: 'uuid', nullable: true })
  conversationId: string | null;

  @CreateDateColumn({ name: 'sent_at' })
  sentAt: Date;
}
