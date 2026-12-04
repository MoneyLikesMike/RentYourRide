import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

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

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}