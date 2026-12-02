import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/** One row per email and city. A repeat request stays the original row. */
@Entity('city_requests')
@Index(['emailKey', 'cityKey'], { unique: true })
export class CityRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 180 })
  city: string;

  @Column({ name: 'city_key', type: 'varchar', length: 180 })
  cityKey: string;

  @Column({ type: 'varchar', length: 80, default: '' })
  province: string;

  @Column({ type: 'varchar', length: 180 })
  email: string;

  @Column({ name: 'email_key', type: 'varchar', length: 180 })
  emailKey: string;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
