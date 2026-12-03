import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('credit_ledger')
export class CreditLedgerEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  /** Signed dollars: positive = earned, negative = spent. */
  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 64 })
  reason: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId: string | null;

  @Column({ name: 'friend_user_id', type: 'uuid', nullable: true })
  friendUserId: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}