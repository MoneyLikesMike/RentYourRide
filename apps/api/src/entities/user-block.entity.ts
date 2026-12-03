import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { UserEntity } from './user.entity';

@Entity('user_blocks')
@Index(['blockerUserId', 'blockedUserId'], { unique: true })
export class UserBlockEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'blocker_user_id', type: 'uuid' })
  blockerUserId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocker_user_id' })
  blocker: UserEntity;

  @Column({ name: 'blocked_user_id', type: 'uuid' })
  blockedUserId: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocked_user_id' })
  blocked: UserEntity;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
