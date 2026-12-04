import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BookingEntity } from './booking.entity';

/**
 * Locks one logical off-session charge per booking + item set so the same
 * after-trip (or late-cancel) keep cannot be collected twice.
 */
@Entity('booking_charge_attempts')
@Index('booking_charge_attempts_booking_key_uidx', ['bookingId', 'chargeKey'], {
  unique: true,
})
export class BookingChargeAttemptEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId: string;

  @ManyToOne(() => BookingEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking: BookingEntity;

  /** e.g. after_trip:fuel+extra_km or late_cancel:keep */
  @Column({ name: 'charge_key', type: 'varchar', length: 160 })
  chargeKey: string;

  @Column({ type: 'varchar', length: 24, default: 'pending' })
  status: 'pending' | 'charged' | 'declined' | 'support' | 'refunded';

  @Column({ name: 'payment_intent_id', type: 'varchar', length: 128, nullable: true })
  paymentIntentId: string | null;

  @Column({ name: 'stripe_charge_id', type: 'varchar', length: 128, nullable: true })
  stripeChargeId: string | null;

  @Column({ name: 'amount_cents', type: 'integer', default: 0 })
  amountCents: number;

  @Column({ name: 'attempt_count', type: 'integer', default: 0 })
  attemptCount: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
