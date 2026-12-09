import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type SupportCaseStatus = 'new' | 'in_progress' | 'handled';

@Entity('support_cases')
export class SupportCaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ name: 'case_number', type: 'varchar', length: 16 })
  caseNumber: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 64 })
  topic: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  /** Set when the guest writes in from a no-show to say they were there. */
  @Column({ type: 'varchar', length: 32, nullable: true })
  kind: string | null;

  @Column({ name: 'photo_urls', type: 'jsonb', nullable: true })
  photoUrls: string[] | null;

  @Column({ name: 'user_email', type: 'varchar', length: 255 })
  userEmail: string;

  @Index()
  @Column({ type: 'varchar', length: 32, default: 'new' })
  status: SupportCaseStatus;

  @Column({ name: 'handled_at', type: 'timestamptz', nullable: true })
  handledAt: Date | null;

  @Column({ name: 'handled_by_user_id', type: 'uuid', nullable: true })
  handledByUserId: string | null;

  @Column({ name: 'admin_note', type: 'text', nullable: true })
  adminNote: string | null;

  /** Crisp conversation session_id when Message us created a chat. */
  @Index()
  @Column({ name: 'crisp_session_id', type: 'varchar', length: 64, nullable: true })
  crispSessionId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
